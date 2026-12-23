import Dexie, { type Table } from 'dexie';
import {
  type AbilityKey,
  type AbilityScores,
  type CampaignDoc,
  type CampaignRole,
  type CharacterArmor,
  type CharacterDoc,
  type CharacterFeature,
  type CharacterKind,
  type CharacterSize,
  type CharacterWeapon,
  type ClassSource,
  type CombatLogEntry,
  type Condition,
  type CreatureType,
  type Currency,
  type DiceRollDoc,
  type EncounterCombatant,
  type EncounterDoc,
  type EncounterWave,
  type InitiativeRollMode,
  type InventoryItem,
  type LoreCategory,
  type LoreDoc,
  type MapTheme,
  type PlayerNoteDoc,
  type ProficiencyLevel,
  type QuestDoc,
  type QuestStatus,
  type SessionDoc,
  type SkillKey,
  type SnapshotDoc,
  type SpellSlot,
  type SystemEdition,
  type TimelineEvent,
  type Visibility,
  CONDITION_LABELS,
  CURRENT_SCHEMA_VERSION,
  GRID_CELLS_BY_SIZE,
  abilityModifier,
  proficiencyBonusForLevel,
  slugify,
} from '../domain/schemas.ts';
import {
  cellKey,
  concentrationSaveDc,
  findNearestFreeCell,
  getCombatantOccupiedCells,
  getTerrainOccupiedCells,
} from '../domain/tacticalGrid.ts';
import { buildDefaultSpellSlots, findClassForCharacter, getHemocraftDieSides } from '../data/compendium2024.ts';

/**
 * ID reservado para personajes guardados en la Bóveda Personal del jugador
 * sin asignar todavía a una campaña concreta.
 */
export const VAULT_CAMPAIGN_ID = 'vault_unassigned' as const;

export class ArcanaVaultDB extends Dexie {
  campaigns!: Table<CampaignDoc, string>;
  sessions!: Table<SessionDoc, string>;
  lore!: Table<LoreDoc, string>;
  characters!: Table<CharacterDoc, string>;
  playerNotes!: Table<PlayerNoteDoc, string>;
  encounters!: Table<EncounterDoc, string>;
  diceLogs!: Table<DiceRollDoc, string>;
  snapshots!: Table<SnapshotDoc, string>;

  constructor(databaseName = 'ArcanaVaultDB') {
    super(databaseName);

    this.version(1).stores({
      campaigns: 'id, role, systemEdition, updatedAt',
      sessions: 'id, campaignId, sessionNumber, visibility, updatedAt',
      lore: 'id, campaignId, category, visibility, *tags, updatedAt',
      characters: 'id, campaignId, kind, isLocalPlayerCharacter, visibility, updatedAt',
      playerNotes: 'id, campaignId, linkedEntityId, *tags, pinned, updatedAt',
      encounters: 'id, campaignId, status, visibility, updatedAt',
      diceLogs: 'id, campaignId, createdAt',
    });

    this.version(2).stores({
      snapshots: 'id, campaignId, createdAt',
    });
  }
}

export const db = new ArcanaVaultDB();

export function createId(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${randomPart}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export interface CreateCampaignInput {
  title: string;
  setting: string;
  systemEdition: SystemEdition;
  role: CampaignRole;
  dmName?: string;
  inGameDate: string;
  synopsis: string;
}

export async function createCampaign(
  targetDb: ArcanaVaultDB,
  input: CreateCampaignInput,
): Promise<CampaignDoc> {
  const timestamp = nowIso();
  const doc: CampaignDoc = {
    id: createId('camp'),
    title: input.title.trim(),
    setting: input.setting.trim() || 'Escenario propio',
    systemEdition: input.systemEdition,
    role: input.role,
    dmName: input.dmName?.trim() || undefined,
    inGameDate: input.inGameDate.trim() || 'Día 1',
    synopsis: input.synopsis.trim(),
    sharedNotes: '',
    timeline: [],
    quests: [],
    partyCurrency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
    partyInventory: [],
    dmPrivateNotes: input.role === 'dm' ? '' : undefined,
    syncRevision: 1,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  await targetDb.campaigns.put(doc);
  return doc;
}

export async function createCampaignSnapshot(
  targetDb: ArcanaVaultDB,
  campaignId: string,
  reason: string,
): Promise<SnapshotDoc | undefined> {
  const campaign = await targetDb.campaigns.get(campaignId);
  if (!campaign) return undefined;

  const [sessions, lore, characters, playerNotes, encounters, diceLogs] = await Promise.all([
    targetDb.sessions.where('campaignId').equals(campaignId).toArray(),
    targetDb.lore.where('campaignId').equals(campaignId).toArray(),
    targetDb.characters.where('campaignId').equals(campaignId).toArray(),
    targetDb.playerNotes.where('campaignId').equals(campaignId).toArray(),
    targetDb.encounters.where('campaignId').equals(campaignId).toArray(),
    targetDb.diceLogs.where('campaignId').equals(campaignId).toArray(),
  ]);

  const timestamp = nowIso();
  const payload = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    bundleType: 'dm_full_backup' as const,
    exportedAt: timestamp,
    appName: 'arcana-vault' as const,
    campaign,
    sessions,
    lore,
    characters,
    playerNotes,
    encounters,
    diceLogs,
  };

  const doc: SnapshotDoc = {
    id: createId('snap'),
    campaignId: campaign.id,
    campaignTitle: campaign.title,
    reason,
    createdAt: timestamp,
    payloadJson: JSON.stringify(payload),
  };

  await targetDb.snapshots.put(doc);

  // Conservar solo los últimos 8 snapshots por campaña
  const allForCampaign = await targetDb.snapshots
    .where('campaignId')
    .equals(campaignId)
    .toArray();
  const sorted = allForCampaign.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (sorted.length > 8) {
    await targetDb.snapshots.bulkDelete(sorted.slice(8).map((s) => s.id));
  }

  return doc;
}

export async function listCampaignSnapshots(
  targetDb: ArcanaVaultDB,
  campaignId?: string,
): Promise<SnapshotDoc[]> {
  const items = campaignId
    ? await targetDb.snapshots.where('campaignId').equals(campaignId).toArray()
    : await targetDb.snapshots.toArray();
  return items.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function deleteCampaignSnapshot(
  targetDb: ArcanaVaultDB,
  snapshotId: string,
): Promise<void> {
  await targetDb.snapshots.delete(snapshotId);
}

export async function deleteCampaignCascade(
  targetDb: ArcanaVaultDB,
  campaignId: string,
): Promise<void> {
  // Guardar snapshot automático antes de eliminar para permitir recuperación local
  await createCampaignSnapshot(targetDb, campaignId, 'Antes de eliminar campaña');

  await targetDb.transaction(
    'rw',
    [
      targetDb.campaigns,
      targetDb.sessions,
      targetDb.lore,
      targetDb.characters,
      targetDb.playerNotes,
      targetDb.encounters,
      targetDb.diceLogs,
    ],
    async () => {
      await targetDb.campaigns.delete(campaignId);
      await targetDb.sessions.where('campaignId').equals(campaignId).delete();
      await targetDb.lore.where('campaignId').equals(campaignId).delete();
      await targetDb.characters.where('campaignId').equals(campaignId).delete();
      await targetDb.playerNotes.where('campaignId').equals(campaignId).delete();
      await targetDb.encounters.where('campaignId').equals(campaignId).delete();
      await targetDb.diceLogs.where('campaignId').equals(campaignId).delete();
    },
  );
}

export async function updateCampaignNotes(
  targetDb: ArcanaVaultDB,
  campaignId: string,
  patch: { sharedNotes?: string; dmPrivateNotes?: string; inGameDate?: string; synopsis?: string },
): Promise<void> {
  const existing = await targetDb.campaigns.get(campaignId);
  if (!existing) return;
  await targetDb.campaigns.put({
    ...existing,
    ...patch,
    updatedAt: nowIso(),
    syncRevision: existing.syncRevision + 1,
  });
}

export async function toggleQuestVisibility(
  targetDb: ArcanaVaultDB,
  campaignId: string,
  questId: string,
): Promise<void> {
  const campaign = await targetDb.campaigns.get(campaignId);
  if (!campaign) return;
  const quests: QuestDoc[] = campaign.quests.map((q) =>
    q.id === questId
      ? { ...q, visibility: q.visibility === 'public' ? 'dm_only' : 'public' }
      : q,
  );
  await targetDb.campaigns.put({
    ...campaign,
    quests,
    updatedAt: nowIso(),
    syncRevision: campaign.syncRevision + 1,
  });
}

export async function updateQuestStatus(
  targetDb: ArcanaVaultDB,
  campaignId: string,
  questId: string,
  status: QuestStatus,
): Promise<void> {
  const campaign = await targetDb.campaigns.get(campaignId);
  if (!campaign) return;
  const quests: QuestDoc[] = campaign.quests.map((q) =>
    q.id === questId ? { ...q, status } : q,
  );
  await targetDb.campaigns.put({
    ...campaign,
    quests,
    updatedAt: nowIso(),
    syncRevision: campaign.syncRevision + 1,
  });
}

export async function addQuest(
  targetDb: ArcanaVaultDB,
  campaignId: string,
  input: {
    title: string;
    summary: string;
    reward?: string;
    visibility: Visibility;
    dmNotes?: string;
  },
): Promise<void> {
  const campaign = await targetDb.campaigns.get(campaignId);
  if (!campaign) return;
  const quest: QuestDoc = {
    id: createId('quest'),
    title: input.title.trim(),
    status: 'active',
    summary: input.summary.trim(),
    reward: input.reward?.trim() || undefined,
    visibility: input.visibility,
    dmNotes: input.visibility === 'dm_only' ? input.dmNotes?.trim() || undefined : input.dmNotes?.trim() || undefined,
  };
  await targetDb.campaigns.put({
    ...campaign,
    quests: [...campaign.quests, quest],
    updatedAt: nowIso(),
    syncRevision: campaign.syncRevision + 1,
  });
}

export async function toggleTimelineVisibility(
  targetDb: ArcanaVaultDB,
  campaignId: string,
  eventId: string,
): Promise<void> {
  const campaign = await targetDb.campaigns.get(campaignId);
  if (!campaign) return;
  const timeline: TimelineEvent[] = campaign.timeline.map((ev) =>
    ev.id === eventId
      ? { ...ev, visibility: ev.visibility === 'public' ? 'dm_only' : 'public' }
      : ev,
  );
  await targetDb.campaigns.put({
    ...campaign,
    timeline,
    updatedAt: nowIso(),
    syncRevision: campaign.syncRevision + 1,
  });
}

export async function addTimelineEvent(
  targetDb: ArcanaVaultDB,
  campaignId: string,
  input: { inGameDate: string; title: string; description: string; visibility: Visibility },
): Promise<void> {
  const campaign = await targetDb.campaigns.get(campaignId);
  if (!campaign) return;
  const event: TimelineEvent = {
    id: createId('tl'),
    inGameDate: input.inGameDate.trim(),
    title: input.title.trim(),
    description: input.description.trim(),
    visibility: input.visibility,
  };
  await targetDb.campaigns.put({
    ...campaign,
    timeline: [...campaign.timeline, event],
    updatedAt: nowIso(),
    syncRevision: campaign.syncRevision + 1,
  });
}

export async function togglePartyItemVisibility(
  targetDb: ArcanaVaultDB,
  campaignId: string,
  itemId: string,
): Promise<void> {
  const campaign = await targetDb.campaigns.get(campaignId);
  if (!campaign) return;
  const partyInventory: InventoryItem[] = campaign.partyInventory.map((item) =>
    item.id === itemId
      ? { ...item, visibility: item.visibility === 'public' ? 'dm_only' : 'public' }
      : item,
  );
  await targetDb.campaigns.put({
    ...campaign,
    partyInventory,
    updatedAt: nowIso(),
    syncRevision: campaign.syncRevision + 1,
  });
}

export async function createSession(
  targetDb: ArcanaVaultDB,
  input: {
    campaignId: string;
    sessionNumber: number;
    title: string;
    summary: string;
    highlights: string[];
    lootAwarded: string[];
    xpOrMilestone?: string;
    visibility: Visibility;
    dmNotes?: string;
    playedAt?: string;
  },
): Promise<SessionDoc> {
  const timestamp = nowIso();
  const doc: SessionDoc = {
    id: createId('sess'),
    campaignId: input.campaignId,
    sessionNumber: input.sessionNumber,
    title: input.title.trim(),
    playedAt: input.playedAt?.trim() || undefined,
    summary: input.summary.trim(),
    highlights: input.highlights.map((h) => h.trim()).filter(Boolean),
    lootAwarded: input.lootAwarded.map((l) => l.trim()).filter(Boolean),
    xpOrMilestone: input.xpOrMilestone?.trim() || undefined,
    visibility: input.visibility,
    dmNotes: input.dmNotes?.trim() || undefined,
    updatedAt: timestamp,
  };
  await targetDb.sessions.put(doc);
  const campaign = await targetDb.campaigns.get(input.campaignId);
  if (campaign) {
    await targetDb.campaigns.update(input.campaignId, {
      updatedAt: timestamp,
      syncRevision: campaign.syncRevision + 1,
    });
  }
  return doc;
}

export async function toggleSessionVisibility(
  targetDb: ArcanaVaultDB,
  sessionId: string,
): Promise<void> {
  const session = await targetDb.sessions.get(sessionId);
  if (!session) return;
  const nextVisibility: Visibility = session.visibility === 'public' ? 'dm_only' : 'public';
  await targetDb.sessions.update(sessionId, {
    visibility: nextVisibility,
    updatedAt: nowIso(),
  });
}

export async function createLoreEntry(
  targetDb: ArcanaVaultDB,
  input: {
    campaignId: string;
    category: LoreCategory;
    title: string;
    summary: string;
    body: string;
    tags: string[];
    visibility: Visibility;
    dmSecretBlock?: string;
  },
): Promise<LoreDoc> {
  const timestamp = nowIso();
  const blocks: LoreDoc['blocks'] = [
    {
      id: createId('blk'),
      heading: 'Descripción',
      markdown: input.body.trim(),
      visibility: 'public',
    },
  ];
  if (input.dmSecretBlock?.trim()) {
    blocks.push({
      id: createId('blk'),
      heading: 'Secretos del DM',
      markdown: input.dmSecretBlock.trim(),
      visibility: 'dm_only',
    });
  }
  const doc: LoreDoc = {
    id: createId('lore'),
    campaignId: input.campaignId,
    category: input.category,
    title: input.title.trim(),
    slug: slugify(input.title),
    summary: input.summary.trim(),
    blocks,
    tags: input.tags.map((t) => t.trim().toLowerCase()).filter(Boolean),
    linkedEntityIds: [],
    visibility: input.visibility,
    updatedAt: timestamp,
  };
  await targetDb.lore.put(doc);
  return doc;
}

export async function toggleLoreVisibility(
  targetDb: ArcanaVaultDB,
  loreId: string,
): Promise<void> {
  const entry = await targetDb.lore.get(loreId);
  if (!entry) return;
  await targetDb.lore.update(loreId, {
    visibility: entry.visibility === 'public' ? 'dm_only' : 'public',
    updatedAt: nowIso(),
  });
}

export async function toggleLoreBlockVisibility(
  targetDb: ArcanaVaultDB,
  loreId: string,
  blockId: string,
): Promise<void> {
  const entry = await targetDb.lore.get(loreId);
  if (!entry) return;
  const blocks = entry.blocks.map((block) =>
    block.id === blockId
      ? { ...block, visibility: block.visibility === 'public' ? ('dm_only' as const) : ('public' as const) }
      : block,
  );
  await targetDb.lore.update(loreId, {
    blocks,
    updatedAt: nowIso(),
  });
}

export async function adjustCharacterHp(
  targetDb: ArcanaVaultDB,
  characterId: string,
  delta: number,
  field: 'current' | 'temp' = 'current',
): Promise<void> {
  const character = await targetDb.characters.get(characterId);
  if (!character) return;
  const nextHp =
    field === 'current'
      ? Math.max(0, Math.min(character.hitPoints.max, character.hitPoints.current + delta))
      : Math.max(0, character.hitPoints.temp + delta);
  await targetDb.characters.update(characterId, {
    hitPoints: {
      ...character.hitPoints,
      [field]: nextHp,
    },
    updatedAt: nowIso(),
  });
}

export async function toggleLocalPlayerCharacter(
  targetDb: ArcanaVaultDB,
  characterId: string,
): Promise<void> {
  const character = await targetDb.characters.get(characterId);
  if (!character) return;
  await targetDb.characters.update(characterId, {
    isLocalPlayerCharacter: !character.isLocalPlayerCharacter,
    updatedAt: nowIso(),
  });
}

export interface CreateCharacterInput {
  campaignId: string;
  kind?: CharacterKind;
  name: string;
  title?: string;
  playerName?: string;
  species: string;
  className: string;
  subclass?: string;
  background?: string;
  alignment?: string;
  originFeat?: string;
  creatureType?: CreatureType;
  size?: CharacterSize;
  languages?: string[];
  toolProficiencies?: string[];
  classSource?: ClassSource;
  spellcastingAbility?: AbilityKey;
  level: number;
  armorClass: number;
  speed: number;
  maxHp: number;
  hitDice: string;
  abilities: AbilityScores;
  savingThrowProficiencies: AbilityKey[];
  skillProficiencies: Partial<Record<SkillKey, ProficiencyLevel>>;
  spellSlots: SpellSlot[];
  features: CharacterFeature[];
  weapons?: CharacterWeapon[];
  armors?: CharacterArmor[];
  inventory: InventoryItem[];
  currency: Currency;
  conditions?: Condition[];
  heroicInspiration?: boolean;
  isLocalPlayerCharacter?: boolean;
  visibility?: Visibility;
  dmNotes?: string;
}

export async function createCharacter(
  targetDb: ArcanaVaultDB,
  input: CreateCharacterInput,
): Promise<CharacterDoc> {
  const timestamp = nowIso();
  const level = Math.max(1, Math.min(20, Math.floor(input.level)));
  const maxHp = Math.max(1, Math.floor(input.maxHp));
  const doc: CharacterDoc = {
    id: createId('char'),
    campaignId: input.campaignId || VAULT_CAMPAIGN_ID,
    kind: input.kind ?? 'pc',
    name: input.name.trim(),
    title: input.title?.trim() || undefined,
    playerName: input.playerName?.trim() || undefined,
    species: input.species.trim(),
    className: input.className.trim(),
    subclass: input.subclass?.trim() || undefined,
    background: input.background?.trim() || undefined,
    alignment: input.alignment?.trim() || undefined,
    originFeat: input.originFeat?.trim() || undefined,
    creatureType: input.creatureType,
    size: input.size,
    languages: input.languages?.map((l) => l.trim()).filter(Boolean),
    toolProficiencies: input.toolProficiencies?.map((t) => t.trim()).filter(Boolean),
    classSource: input.classSource,
    spellcastingAbility: input.spellcastingAbility,
    level,
    proficiencyBonus: proficiencyBonusForLevel(level),
    armorClass: Math.max(1, Math.min(40, Math.floor(input.armorClass))),
    speed: Math.max(0, Math.min(200, Math.floor(input.speed))),
    heroicInspiration: input.heroicInspiration ?? false,
    hitPoints: {
      current: maxHp,
      max: maxHp,
      temp: 0,
      hitDice: input.hitDice.trim() || `${level}d8`,
    },
    abilities: structuredClone(input.abilities),
    savingThrowProficiencies: [...input.savingThrowProficiencies],
    skillProficiencies: structuredClone(input.skillProficiencies),
    spellSlots: structuredClone(input.spellSlots),
    features: structuredClone(input.features),
    weapons: input.weapons ? structuredClone(input.weapons) : [],
    armors: input.armors ? structuredClone(input.armors) : [],
    inventory: structuredClone(input.inventory),
    currency: structuredClone(input.currency),
    conditions: [...(input.conditions ?? [])],
    isLocalPlayerCharacter: input.isLocalPlayerCharacter ?? true,
    visibility: input.visibility ?? 'public',
    dmNotes: input.dmNotes?.trim() || undefined,
    updatedAt: timestamp,
  };
  await targetDb.characters.put(doc);
  return doc;
}

export async function updateCharacter(
  targetDb: ArcanaVaultDB,
  characterId: string,
  patch: Partial<Omit<CharacterDoc, 'id' | 'updatedAt'>>,
): Promise<CharacterDoc | undefined> {
  const existing = await targetDb.characters.get(characterId);
  if (!existing) return undefined;
  const nextLevel = patch.level ?? existing.level;
  const updated: CharacterDoc = {
    ...existing,
    ...patch,
    level: nextLevel,
    proficiencyBonus:
      patch.proficiencyBonus ??
      (patch.level !== undefined
        ? proficiencyBonusForLevel(nextLevel)
        : existing.proficiencyBonus),
    updatedAt: nowIso(),
  };
  await targetDb.characters.put(updated);
  return updated;
}

export async function deleteCharacter(
  targetDb: ArcanaVaultDB,
  characterId: string,
): Promise<void> {
  await targetDb.characters.delete(characterId);
}

export async function cloneCharacterToCampaign(
  targetDb: ArcanaVaultDB,
  characterId: string,
  targetCampaignId: string,
): Promise<CharacterDoc> {
  const source = await targetDb.characters.get(characterId);
  if (!source) {
    throw new Error(`No se encontró el personaje ${characterId} para clonar.`);
  }
  const cloned: CharacterDoc = {
    ...structuredClone(source),
    id: createId('char'),
    campaignId: targetCampaignId || VAULT_CAMPAIGN_ID,
    isLocalPlayerCharacter: true,
    visibility: 'public',
    dmNotes: undefined,
    updatedAt: nowIso(),
  };
  await targetDb.characters.put(cloned);
  return cloned;
}

export async function moveCharacterToCampaign(
  targetDb: ArcanaVaultDB,
  characterId: string,
  targetCampaignId: string,
): Promise<CharacterDoc | undefined> {
  const source = await targetDb.characters.get(characterId);
  if (!source) return undefined;
  const updated: CharacterDoc = {
    ...source,
    campaignId: targetCampaignId || VAULT_CAMPAIGN_ID,
    updatedAt: nowIso(),
  };
  await targetDb.characters.put(updated);
  return updated;
}

export async function performCharacterRest(
  targetDb: ArcanaVaultDB,
  characterId: string,
  restType: 'short' | 'long',
): Promise<CharacterDoc | undefined> {
  const character = await targetDb.characters.get(characterId);
  if (!character) return undefined;

  const isWarlock = character.className.toLowerCase().includes('brujo') ||
    character.className.toLowerCase().includes('warlock');
  const isHuman = character.species.toLowerCase().includes('humano') ||
    character.species.toLowerCase().includes('human');

  const nextSlots =
    restType === 'long' || isWarlock
      ? character.spellSlots.map((slot) => ({ ...slot, used: 0 }))
      : character.spellSlots;

  const nextHp =
    restType === 'long'
      ? {
          ...character.hitPoints,
          current: character.hitPoints.max,
          temp: 0,
        }
      : character.hitPoints;

  const nextResources = character.classResources?.map((res) =>
    res.rechargeOn === 'short_rest' || restType === 'long'
      ? { ...res, current: res.max }
      : res,
  );

  const updated: CharacterDoc = {
    ...character,
    hitPoints: nextHp,
    spellSlots: nextSlots,
    ...(nextResources !== undefined ? { classResources: nextResources } : {}),
    activeCrimsonRite: undefined,
    heroicInspiration:
      restType === 'long' && isHuman ? true : character.heroicInspiration,
    updatedAt: nowIso(),
  };
  await targetDb.characters.put(updated);
  return updated;
}

export async function levelUpCharacter(
  targetDb: ArcanaVaultDB,
  characterId: string,
  input: {
    hpGain: number;
    asi?: Partial<AbilityScores>;
    featName?: string;
    featDescription?: string;
    refreshSpellSlots?: boolean;
  },
): Promise<CharacterDoc | undefined> {
  const character = await targetDb.characters.get(characterId);
  if (!character) return undefined;

  const nextLevel = Math.min(20, character.level + 1);
  if (nextLevel === character.level) return character;

  const nextAbilities: AbilityScores = { ...character.abilities };
  if (input.asi) {
    for (const key of ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const) {
      const bonus = input.asi[key];
      if (bonus && bonus > 0) {
        nextAbilities[key] = Math.min(20, nextAbilities[key] + bonus);
      }
    }
  }

  const gain = Math.max(1, Math.floor(input.hpGain));
  const hitDieMatch = character.hitPoints.hitDice.match(/d(\d+)/i);
  const hitDieSides = hitDieMatch ? Number(hitDieMatch[1]) : 8;

  const nextFeatures = input.featName?.trim()
    ? [
        ...character.features,
        {
          id: createId('feat'),
          name: input.featName.trim(),
          source: `Dote / Rasgo (Nv. ${nextLevel})`,
          description: input.featDescription?.trim() || 'Obtenido al subir de nivel.',
        },
      ]
    : character.features;

  const matchedClass = findClassForCharacter(character.className);
  const nextSlots =
    input.refreshSpellSlots && matchedClass
      ? buildDefaultSpellSlots(matchedClass.casterProgression, nextLevel)
      : character.spellSlots;

  const updated: CharacterDoc = {
    ...character,
    level: nextLevel,
    proficiencyBonus: proficiencyBonusForLevel(nextLevel),
    abilities: nextAbilities,
    hitPoints: {
      ...character.hitPoints,
      max: character.hitPoints.max + gain,
      current: character.hitPoints.current + gain,
      hitDice: `${nextLevel}d${hitDieSides}`,
    },
    spellSlots: nextSlots,
    features: nextFeatures,
    updatedAt: nowIso(),
  };

  await targetDb.characters.put(updated);
  return updated;
}

export async function castCharacterSpell(
  targetDb: ArcanaVaultDB,
  characterId: string,
  spellId: string,
  slotLevel: number,
): Promise<{ character: CharacterDoc; roll: DiceRollDoc | null } | undefined> {
  const character = await targetDb.characters.get(characterId);
  if (!character) return undefined;
  const spell = character.knownSpells?.find((s) => s.id === spellId);
  if (!spell) return undefined;

  let nextSlots = character.spellSlots;
  if (slotLevel > 0) {
    const slot = character.spellSlots.find((s) => s.level === slotLevel);
    if (!slot || slot.used >= slot.max) {
      throw new Error(`No quedan espacios de conjuro de nivel ${slotLevel}.`);
    }
    nextSlots = character.spellSlots.map((s) =>
      s.level === slotLevel ? { ...s, used: Math.min(s.max, s.used + 1) } : s,
    );
  }

  const nextConditions: Condition[] = spell.concentration
    ? Array.from(new Set([...character.conditions, 'concentrating']))
    : character.conditions;

  const updated: CharacterDoc = {
    ...character,
    spellSlots: nextSlots,
    conditions: nextConditions,
    updatedAt: nowIso(),
  };
  await targetDb.characters.put(updated);

  let roll: DiceRollDoc | null = null;
  if (spell.damageDice?.trim()) {
    roll = await rollCombatDice(targetDb, {
      campaignId: character.campaignId,
      label: `${character.name} · ${spell.name}${slotLevel > 0 ? ` (Nv.${slotLevel})` : ''}${spell.damageType ? ` (${spell.damageType})` : ''}`,
      expression: spell.damageDice.trim(),
    });
  }

  return { character: updated, roll };
}

export async function activateBloodHunterCrimsonRite(
  targetDb: ArcanaVaultDB,
  characterId: string,
  riteName: string,
): Promise<{ character: CharacterDoc; roll: DiceRollDoc }> {
  const character = await targetDb.characters.get(characterId);
  if (!character) {
    throw new Error(`No se encontró el personaje ${characterId}.`);
  }
  const sides = getHemocraftDieSides(character.level);
  const rolled = Math.floor(Math.random() * sides) + 1;
  const nextCurrentHp = Math.max(0, character.hitPoints.current - rolled);
  const timestamp = nowIso();

  const updated: CharacterDoc = {
    ...character,
    hitPoints: {
      ...character.hitPoints,
      current: nextCurrentHp,
    },
    activeCrimsonRite: riteName,
    updatedAt: timestamp,
  };
  const rollDoc: DiceRollDoc = {
    id: createId('roll'),
    campaignId: character.campaignId,
    label: `${character.name} · Crimson Rite (${riteName})`,
    expression: `1d${sides}`,
    mode: 'normal',
    rolls: [rolled],
    modifier: 0,
    total: rolled,
    isSecretDmRoll: false,
    createdAt: timestamp,
  };

  await targetDb.transaction(
    'rw',
    [targetDb.characters, targetDb.diceLogs],
    async () => {
      await targetDb.characters.put(updated);
      await targetDb.diceLogs.put(rollDoc);
    },
  );
  return { character: updated, roll: rollDoc };
}

export async function rollCharacterCheck(
  targetDb: ArcanaVaultDB,
  params: {
    campaignId: string;
    characterName: string;
    label: string;
    modifier: number;
    mode: 'normal' | 'advantage' | 'disadvantage';
    isSecretDmRoll?: boolean;
  },
): Promise<DiceRollDoc> {
  const d20 = () => Math.floor(Math.random() * 20) + 1;
  const rolls: number[] =
    params.mode === 'normal' ? [d20()] : [d20(), d20()];
  const chosen =
    params.mode === 'advantage'
      ? Math.max(...rolls)
      : params.mode === 'disadvantage'
        ? Math.min(...rolls)
        : rolls[0];
  const rollDoc: DiceRollDoc = {
    id: createId('roll'),
    campaignId: params.campaignId,
    label: `${params.characterName} · ${params.label}`,
    expression:
      params.modifier === 0
        ? '1d20'
        : params.modifier > 0
          ? `1d20+${params.modifier}`
          : `1d20${params.modifier}`,
    mode: params.mode,
    rolls,
    modifier: params.modifier,
    total: chosen + params.modifier,
    isSecretDmRoll: params.isSecretDmRoll ?? false,
    createdAt: nowIso(),
  };
  await targetDb.diceLogs.put(rollDoc);
  return rollDoc;
}

export async function rollWeaponDamage(
  targetDb: ArcanaVaultDB,
  params: {
    campaignId: string;
    characterName: string;
    weaponName: string;
    damageDice: string;
    damageModifier: number;
    damageType: string;
    extraDieSides?: number;
    extraDamageLabel?: string;
  },
): Promise<DiceRollDoc> {
  const match = params.damageDice.trim().toLowerCase().match(/^(\d+)(?:d(\d+))?$/);
  const rolls: number[] = [];
  let diceTotal = 0;

  if (match) {
    const first = Number(match[1]);
    const sidesText = match[2];
    if (sidesText) {
      const count = Math.max(1, Math.min(20, first));
      const sides = Math.max(2, Math.min(100, Number(sidesText)));
      for (let i = 0; i < count; i += 1) {
        const val = Math.floor(Math.random() * sides) + 1;
        rolls.push(val);
        diceTotal += val;
      }
    } else {
      rolls.push(first);
      diceTotal = first;
    }
  } else {
    const val = Math.floor(Math.random() * 4) + 1;
    rolls.push(val);
    diceTotal = val;
  }

  let expr = params.damageDice.trim();
  if (params.extraDieSides && params.extraDieSides >= 2) {
    const extraVal = Math.floor(Math.random() * params.extraDieSides) + 1;
    rolls.push(extraVal);
    diceTotal += extraVal;
    expr = `${expr}+1d${params.extraDieSides}`;
  }

  if (params.damageModifier !== 0) {
    expr =
      params.damageModifier > 0
        ? `${expr}+${params.damageModifier}`
        : `${expr}${params.damageModifier}`;
  }

  const labelExtra = params.extraDamageLabel ? ` + ${params.extraDamageLabel}` : '';
  const rollDoc: DiceRollDoc = {
    id: createId('roll'),
    campaignId: params.campaignId,
    label: `${params.characterName} · Daño ${params.weaponName} (${params.damageType}${labelExtra})`,
    expression: expr,
    mode: 'normal',
    rolls,
    modifier: params.damageModifier,
    total: Math.max(0, diceTotal + params.damageModifier),
    isSecretDmRoll: false,
    createdAt: nowIso(),
  };
  await targetDb.diceLogs.put(rollDoc);
  return rollDoc;
}

export async function createPlayerNote(
  targetDb: ArcanaVaultDB,
  input: {
    campaignId: string;
    title: string;
    content: string;
    tags: string[];
    linkedEntityId?: string;
    pinned?: boolean;
  },
): Promise<PlayerNoteDoc> {
  const timestamp = nowIso();
  const doc: PlayerNoteDoc = {
    id: createId('note'),
    campaignId: input.campaignId,
    title: input.title.trim(),
    content: input.content.trim(),
    tags: input.tags.map((t) => t.trim().toLowerCase()).filter(Boolean),
    linkedEntityId: input.linkedEntityId || undefined,
    pinned: input.pinned ?? false,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  await targetDb.playerNotes.put(doc);
  return doc;
}

export async function togglePlayerNotePinned(
  targetDb: ArcanaVaultDB,
  noteId: string,
): Promise<void> {
  const note = await targetDb.playerNotes.get(noteId);
  if (!note) return;
  await targetDb.playerNotes.update(noteId, {
    pinned: !note.pinned,
    updatedAt: nowIso(),
  });
}

export async function deletePlayerNote(
  targetDb: ArcanaVaultDB,
  noteId: string,
): Promise<void> {
  await targetDb.playerNotes.delete(noteId);
}

/* ==========================================================================
 * Operaciones NoSQL de Combate Táctico, Oleadas, Niebla e Iniciativa (2024)
 * ========================================================================== */

export type InitiativeStrategy = 'grouped' | 'individual' | 'fixed';

function rollD20WithMode(mode: InitiativeRollMode): { rolls: number[]; chosen: number } {
  const d20 = () => Math.floor(Math.random() * 20) + 1;
  if (mode === 'normal') {
    const r = d20();
    return { rolls: [r], chosen: r };
  }
  const r1 = d20();
  const r2 = d20();
  return {
    rolls: [r1, r2],
    chosen: mode === 'advantage' ? Math.max(r1, r2) : Math.min(r1, r2),
  };
}

function effectiveInitMode(c: EncounterCombatant): InitiativeRollMode {
  const hasInvisible = c.conditions.includes('invisible');
  if (c.initiativeRollMode === 'disadvantage' && hasInvisible) return 'normal';
  if (hasInvisible) return 'advantage';
  return c.initiativeRollMode;
}

function computeSingleInitiative(
  combatant: EncounterCombatant,
  strategy: InitiativeStrategy,
): number {
  const mode = effectiveInitMode(combatant);
  if (strategy === 'fixed') {
    const bonus = mode === 'advantage' ? 5 : mode === 'disadvantage' ? -5 : 0;
    return 10 + combatant.initiativeMod + bonus;
  }
  return rollD20WithMode(mode).chosen + combatant.initiativeMod;
}

function buildBlockedAndOccupiedSet(
  encounter: EncounterDoc,
  ignoreIds?: ReadonlySet<string>,
): Set<string> {
  const occupied = new Set<string>();
  for (const item of encounter.terrain) {
    if (!item.blocksMovement) continue;
    for (const p of getTerrainOccupiedCells(item, encounter.gridCols, encounter.gridRows)) {
      occupied.add(cellKey(p.x, p.y));
    }
  }
  for (const c of encounter.combatants) {
    if (ignoreIds?.has(c.id)) continue;
    for (const p of getCombatantOccupiedCells(c)) {
      occupied.add(cellKey(p.x, p.y));
    }
  }
  return occupied;
}

export async function createEncounter(
  targetDb: ArcanaVaultDB,
  input: {
    campaignId: string;
    name: string;
    summary?: string;
    gridCols?: number;
    gridRows?: number;
    cellSizeFt?: number;
    mapTheme?: MapTheme;
    fogEnabled?: boolean;
    parentEncounterId?: string;
    parentTerrainId?: string;
    isInterior?: boolean;
    visibility?: Visibility;
    dmNotes?: string;
  },
): Promise<EncounterDoc> {
  const timestamp = nowIso();
  const doc: EncounterDoc = {
    id: createId('enc'),
    campaignId: input.campaignId,
    name: input.name.trim(),
    summary: input.summary?.trim() ?? '',
    round: 1,
    turnIndex: 0,
    status: 'draft',
    gridCols: Math.max(6, Math.min(40, Math.floor(input.gridCols ?? 16))),
    gridRows: Math.max(6, Math.min(30, Math.floor(input.gridRows ?? 12))),
    cellSizeFt: Math.max(5, Math.min(30, Math.floor(input.cellSizeFt ?? 5))),
    mapTheme: input.mapTheme ?? 'dungeon',
    fogEnabled: input.fogEnabled ?? false,
    fogCells: [],
    terrain: [],
    waves: [],
    combatants: [],
    parentEncounterId: input.parentEncounterId,
    parentTerrainId: input.parentTerrainId,
    isInterior: input.isInterior ?? false,
    visibility: input.visibility ?? 'public',
    dmNotes: input.dmNotes?.trim() || undefined,
    updatedAt: timestamp,
  };
  await targetDb.encounters.put(doc);
  return doc;
}

export async function createInteriorEncounter(
  targetDb: ArcanaVaultDB,
  params: {
    parentEncounterId: string;
    terrainId: string;
    name?: string;
    gridCols?: number;
    gridRows?: number;
    mapTheme?: MapTheme;
  },
): Promise<{ parent: EncounterDoc; interior: EncounterDoc } | undefined> {
  const parent = await targetDb.encounters.get(params.parentEncounterId);
  if (!parent) return undefined;
  const terrainItem = parent.terrain.find((t) => t.id === params.terrainId);
  if (!terrainItem) return undefined;

  const interiorName =
    params.name?.trim() ||
    (terrainItem.name.trim() ? `Interior: ${terrainItem.name.trim()}` : 'Interior de edificio');

  const interior = await createEncounter(targetDb, {
    campaignId: parent.campaignId,
    name: interiorName,
    summary: `Cuadrícula interior vinculada a "${terrainItem.name.trim() || 'edificio'}" en "${parent.name}".`,
    gridCols: params.gridCols ?? 10,
    gridRows: params.gridRows ?? 8,
    cellSizeFt: parent.cellSizeFt,
    mapTheme: params.mapTheme ?? 'tavern',
    fogEnabled: parent.fogEnabled,
    parentEncounterId: parent.id,
    parentTerrainId: terrainItem.id,
    isInterior: true,
    visibility: parent.visibility,
  });

  const updatedParent = await updateEncounter(targetDb, parent.id, {
    terrain: parent.terrain.map((t) =>
      t.id === terrainItem.id
        ? { ...t, hasInterior: true, linkedEncounterId: interior.id }
        : t,
    ),
  });
  if (!updatedParent) return undefined;
  return { parent: updatedParent, interior };
}

export async function updateEncounter(
  targetDb: ArcanaVaultDB,
  encounterId: string,
  patch: Partial<Omit<EncounterDoc, 'id' | 'campaignId' | 'updatedAt'>>,
): Promise<EncounterDoc | undefined> {
  const existing = await targetDb.encounters.get(encounterId);
  if (!existing) return undefined;
  const updated: EncounterDoc = {
    ...existing,
    ...patch,
    updatedAt: nowIso(),
  };
  await targetDb.encounters.put(updated);
  return updated;
}

export async function duplicateEncounter(
  targetDb: ArcanaVaultDB,
  encounterId: string,
): Promise<EncounterDoc> {
  const source = await targetDb.encounters.get(encounterId);
  if (!source) {
    throw new Error(`No se encontró el combate ${encounterId}.`);
  }
  const copy: EncounterDoc = {
    ...structuredClone(source),
    id: createId('enc'),
    name: `${source.name} (Copia)`,
    round: 1,
    turnIndex: 0,
    status: 'draft',
    waves: source.waves.map((w) => ({
      ...structuredClone(w),
      id: createId('wave'),
      deployed: false,
      deployedAtRound: undefined,
    })),
    combatants: source.combatants.map((c) => ({
      ...structuredClone(c),
      id: createId('cmb'),
      hpCurrent: c.hpMax,
      hpTemp: 0,
    })),
    updatedAt: nowIso(),
  };
  await targetDb.encounters.put(copy);
  return copy;
}

export async function deleteEncounter(
  targetDb: ArcanaVaultDB,
  encounterId: string,
): Promise<void> {
  const target = await targetDb.encounters.get(encounterId);
  if (target) {
    const children = await targetDb.encounters
      .where('campaignId')
      .equals(target.campaignId)
      .filter((e) => e.parentEncounterId === encounterId)
      .toArray();
    for (const child of children) {
      await deleteEncounter(targetDb, child.id);
    }
  }
  await targetDb.encounters.delete(encounterId);
}

export async function importPartyToEncounter(
  targetDb: ArcanaVaultDB,
  encounterId: string,
): Promise<EncounterDoc | undefined> {
  const encounter = await targetDb.encounters.get(encounterId);
  if (!encounter) return undefined;

  const chars = await targetDb.characters
    .where('campaignId')
    .equals(encounter.campaignId)
    .filter((c) => c.kind === 'pc' || c.kind === 'companion')
    .toArray();

  const existingBySource = new Set(
    encounter.combatants.map((c) => c.sourceCharacterId).filter((id): id is string => Boolean(id)),
  );
  const occupied = buildBlockedAndOccupiedSet(encounter);
  const additions: EncounterCombatant[] = [];

  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    if (existingBySource.has(ch.id)) continue;
    const pos = findNearestFreeCell({
      preferredX: 1,
      preferredY: Math.min(encounter.gridRows - 1, 1 + i * 2),
      footprint: 1,
      cols: encounter.gridCols,
      rows: encounter.gridRows,
      blockedOrOccupied: occupied,
    });
    occupied.add(cellKey(pos.x, pos.y));
    additions.push({
      id: createId('cmb'),
      sourceCharacterId: ch.id,
      name: ch.name,
      kind: ch.kind === 'pc' ? 'pc' : 'ally',
      initiative: 0,
      hpCurrent: ch.hitPoints.current,
      hpMax: ch.hitPoints.max,
      hpTemp: ch.hitPoints.temp,
      armorClass: ch.armorClass,
      conditions: [...ch.conditions],
      isConcentrating: ch.conditions.includes('concentrating'),
      visibility: ch.visibility,
      creatureTypeLabel: `${ch.species} · ${ch.className} Nv.${ch.level}`,
      size: ch.size ?? 'Medium',
      speedFt: ch.speed,
      initiativeMod: abilityModifier(ch.abilities.dex),
      initiativeRollMode: 'normal',
      gridX: pos.x,
      gridY: pos.y,
      cover: 'none',
      tokenColor: ch.tokenColor,
      tokenIcon: ch.kind === 'pc' ? ch.tokenIcon : undefined,
      avatarDataUrl: ch.avatarDataUrl,
      attacks: (ch.weapons ?? []).map((w) => {
        const mod = abilityModifier(ch.abilities[w.abilityUsed]);
        return {
          id: createId('atk'),
          name: w.name,
          attackBonus: mod + (w.isProficient ? ch.proficiencyBonus : 0) + w.attackBonusExtra,
          reachOrRange: w.category.endsWith('ranged') ? 'A distancia' : '1,5 m',
          damageDice: w.damageDice,
          damageModifier: mod,
          damageType: w.damageType,
        };
      }),
    });
  }

  return await updateEncounter(targetDb, encounterId, {
    combatants: [...encounter.combatants, ...additions],
  });
}

export async function syncEncounterPcsToCharacters(
  targetDb: ArcanaVaultDB,
  encounterId: string,
): Promise<number> {
  const encounter = await targetDb.encounters.get(encounterId);
  if (!encounter) return 0;
  let updatedCount = 0;

  await targetDb.transaction('rw', [targetDb.characters], async () => {
    for (const c of encounter.combatants) {
      if (!c.sourceCharacterId) continue;
      const ch = await targetDb.characters.get(c.sourceCharacterId);
      if (!ch) continue;
      const nextConditions = c.isConcentrating
        ? Array.from(new Set([...c.conditions, 'concentrating' as const]))
        : c.conditions.filter((cond) => cond !== 'concentrating');
      await targetDb.characters.update(ch.id, {
        hitPoints: {
          ...ch.hitPoints,
          current: Math.max(0, Math.min(ch.hitPoints.max, c.hpCurrent)),
          temp: Math.max(0, c.hpTemp),
        },
        conditions: nextConditions,
        updatedAt: nowIso(),
      });
      updatedCount += 1;
    }
  });
  return updatedCount;
}

export function appendCombatLog(
  existing: readonly CombatLogEntry[] | undefined,
  round: number,
  kind: CombatLogEntry['kind'],
  text: string,
): CombatLogEntry[] {
  const entry: CombatLogEntry = {
    id: createId('log'),
    round: Math.max(1, round),
    timestamp: nowIso(),
    kind,
    text,
  };
  const next = [...(existing ?? []), entry];
  return next.length > 80 ? next.slice(next.length - 80) : next;
}

export async function exportCombatLogToSession(
  targetDb: ArcanaVaultDB,
  encounterId: string,
): Promise<SessionDoc | undefined> {
  const encounter = await targetDb.encounters.get(encounterId);
  if (!encounter) return undefined;

  const sessions = await targetDb.sessions
    .where('campaignId')
    .equals(encounter.campaignId)
    .toArray();
  const nextNum =
    sessions.length > 0
      ? Math.max(...sessions.map((s) => s.sessionNumber)) + 1
      : 1;

  const logs = encounter.combatLog ?? [];
  const highlights =
    logs.length > 0
      ? logs.slice(-20).map((entry) => `[R${entry.round}] ${entry.text}`)
      : [`Combate completado en ronda ${encounter.round}.`];

  return await createSession(targetDb, {
    campaignId: encounter.campaignId,
    sessionNumber: nextNum,
    title: `Registro: ${encounter.name}`,
    summary: `Resumen automático del combate "${encounter.name}" (Ronda final: ${encounter.round}, ${encounter.combatants.length} combatientes).`,
    highlights,
    lootAwarded: [],
    visibility: 'dm_only',
  });
}

export async function createEncounterFloor(
  targetDb: ArcanaVaultDB,
  encounterId: string,
  floorLabel: string,
): Promise<EncounterDoc | undefined> {
  const source = await targetDb.encounters.get(encounterId);
  if (!source) return undefined;
  const label = floorLabel.trim() || 'Planta adicional';
  const rootParentId = source.parentEncounterId ?? source.id;

  return await createEncounter(targetDb, {
    campaignId: source.campaignId,
    name: `${source.name.split(' · ')[0]} · ${label}`,
    summary: `Planta vinculada: ${label}.`,
    gridCols: source.gridCols,
    gridRows: source.gridRows,
    cellSizeFt: source.cellSizeFt,
    mapTheme: source.mapTheme,
    fogEnabled: source.fogEnabled,
    parentEncounterId: rootParentId,
    parentTerrainId: source.parentTerrainId,
    isInterior: true,
    visibility: source.visibility,
  }).then(async (doc) => {
    const withFloor: EncounterDoc = { ...doc, floorLabel: label };
    await targetDb.encounters.put(withFloor);
    return withFloor;
  });
}

export async function startEncounterCombat(
  targetDb: ArcanaVaultDB,
  encounterId: string,
  strategy: InitiativeStrategy = 'grouped',
): Promise<EncounterDoc | undefined> {
  const encounter = await targetDb.encounters.get(encounterId);
  if (!encounter) return undefined;

  const groupRollCache = new Map<string, number>();
  const rolled: EncounterCombatant[] = encounter.combatants.map((c) => {
    let init: number;
    if (strategy === 'grouped' && c.kind === 'monster') {
      const groupKey = `${c.monsterTemplateId ?? c.name}:${c.initiativeRollMode}`;
      const cached = groupRollCache.get(groupKey);
      if (cached !== undefined) {
        init = cached;
      } else {
        init = computeSingleInitiative(c, 'grouped');
        groupRollCache.set(groupKey, init);
      }
    } else {
      init = computeSingleInitiative(c, strategy);
    }
    return { ...c, initiative: init };
  });

  const sorted = rolled.toSorted((a, b) => {
    if (b.initiative !== a.initiative) return b.initiative - a.initiative;
    if (b.initiativeMod !== a.initiativeMod) return b.initiativeMod - a.initiativeMod;
    return a.name.localeCompare(b.name);
  });

  const first = sorted[0];
  const combatLog = appendCombatLog(
    encounter.combatLog,
    1,
    'turn',
    `Combate iniciado (${strategy}). Primero en actuar: ${first ? first.name : '—'}.`,
  );

  return await updateEncounter(targetDb, encounterId, {
    combatants: sorted,
    status: 'active',
    round: 1,
    turnIndex: 0,
    combatLog,
  });
}

export async function advanceEncounterTurn(
  targetDb: ArcanaVaultDB,
  encounterId: string,
  step: 1 | -1,
): Promise<EncounterDoc | undefined> {
  const encounter = await targetDb.encounters.get(encounterId);
  if (!encounter || encounter.combatants.length === 0) return encounter;

  const total = encounter.combatants.length;
  let nextIndex = encounter.turnIndex + step;
  let nextRound = encounter.round;

  if (nextIndex >= total) {
    nextIndex = 0;
    nextRound += 1;
  } else if (nextIndex < 0) {
    if (nextRound > 1) {
      nextRound -= 1;
      nextIndex = total - 1;
    } else {
      nextIndex = 0;
    }
  }

  let nextCombatants = encounter.combatants;
  let nextLog = appendCombatLog(
    encounter.combatLog,
    nextRound,
    'turn',
    `Turno de ${encounter.combatants[nextIndex].name}.`,
  );

  // Al avanzar hacia delante, descontar duraciones automáticas de estados del combatiente que inicia turno
  if (step === 1) {
    const active = encounter.combatants[nextIndex];
    if (active.conditionDurations && Object.keys(active.conditionDurations).length > 0) {
      const updatedDurations: Partial<Record<Condition, number>> = {};
      const expired: Condition[] = [];

      for (const [condKey, rawTurns] of Object.entries(active.conditionDurations)) {
        const cond = condKey as Condition;
        if (typeof rawTurns !== 'number') continue;
        const left = rawTurns - 1;
        if (left <= 0) {
          expired.push(cond);
        } else {
          updatedDurations[cond] = left;
        }
      }

      const nextConditions = active.conditions.filter((cond) => !expired.includes(cond));
      nextCombatants = encounter.combatants.map((c, idx) =>
        idx === nextIndex
          ? {
              ...c,
              conditions: nextConditions,
              conditionDurations:
                Object.keys(updatedDurations).length > 0 ? updatedDurations : undefined,
              isConcentrating: expired.includes('concentrating') ? false : c.isConcentrating,
            }
          : c,
      );

      for (const cond of expired) {
        nextLog = appendCombatLog(
          nextLog,
          nextRound,
          'condition',
          `Expiró ${CONDITION_LABELS[cond]} en ${active.name}.`,
        );
      }
    }
  }

  return await updateEncounter(targetDb, encounterId, {
    combatants: nextCombatants,
    turnIndex: nextIndex,
    round: nextRound,
    status: 'active',
    combatLog: nextLog,
  });
}

export async function deployEncounterWave(
  targetDb: ArcanaVaultDB,
  encounterId: string,
  waveId: string,
  strategy: InitiativeStrategy = 'grouped',
): Promise<{ encounter: EncounterDoc; spawnedCount: number } | undefined> {
  const encounter = await targetDb.encounters.get(encounterId);
  if (!encounter) return undefined;
  const wave = encounter.waves.find((w) => w.id === waveId);
  if (!wave) return undefined;

  const activeCombatantId = encounter.combatants[encounter.turnIndex]?.id;
  const occupied = buildBlockedAndOccupiedSet(encounter);
  const newCombatants: EncounterCombatant[] = [];
  const groupRollCache = new Map<string, number>();

  for (const m of wave.monsters) {
    const qty = Math.max(1, m.quantity);
    const footprint = GRID_CELLS_BY_SIZE[m.size];
    for (let i = 0; i < qty; i += 1) {
      const preferredX = m.spawnX ?? Math.max(1, encounter.gridCols - footprint - 1);
      const preferredY = m.spawnY ?? Math.min(encounter.gridRows - footprint, 1 + i);
      const pos = findNearestFreeCell({
        preferredX,
        preferredY,
        footprint,
        cols: encounter.gridCols,
        rows: encounter.gridRows,
        blockedOrOccupied: occupied,
      });
      for (let dy = 0; dy < footprint; dy += 1) {
        for (let dx = 0; dx < footprint; dx += 1) {
          occupied.add(cellKey(pos.x + dx, pos.y + dy));
        }
      }

      const displayName = qty > 1 ? `${m.name} #${i + 1}` : m.name;
      const draft: EncounterCombatant = {
        id: createId('cmb'),
        name: displayName,
        kind: 'monster',
        initiative: 0,
        hpCurrent: m.hpMax,
        hpMax: m.hpMax,
        hpTemp: 0,
        armorClass: m.armorClass,
        conditions: [],
        isConcentrating: false,
        visibility: m.visibility,
        monsterTemplateId: m.monsterTemplateId,
        creatureTypeLabel: m.creatureTypeLabel,
        size: m.size,
        speedFt: m.speedFt,
        initiativeMod: m.initiativeMod,
        initiativeRollMode: 'normal',
        challengeRating: m.challengeRating,
        xpValue: m.xpValue,
        gridX: pos.x,
        gridY: pos.y,
        cover: 'none',
        attacks: structuredClone(m.attacks),
        waveId: wave.id,
        tokenColor: m.tokenColor,
      };

      if (encounter.status === 'active') {
        if (strategy === 'grouped') {
          const gk = m.monsterTemplateId ?? m.name;
          const cached = groupRollCache.get(gk);
          if (cached !== undefined) {
            draft.initiative = cached;
          } else {
            draft.initiative = computeSingleInitiative(draft, 'grouped');
            groupRollCache.set(gk, draft.initiative);
          }
        } else {
          draft.initiative = computeSingleInitiative(draft, strategy);
        }
      }

      newCombatants.push(draft);
    }
  }

  const combined = [...encounter.combatants, ...newCombatants];
  const nextCombatants =
    encounter.status === 'active'
      ? combined.toSorted((a, b) => {
          if (b.initiative !== a.initiative) return b.initiative - a.initiative;
          if (b.initiativeMod !== a.initiativeMod) return b.initiativeMod - a.initiativeMod;
          return a.name.localeCompare(b.name);
        })
      : combined;

  const nextTurnIndex = activeCombatantId
    ? Math.max(
        0,
        nextCombatants.findIndex((c) => c.id === activeCombatantId),
      )
    : encounter.turnIndex;

  const nextWaves: EncounterWave[] = encounter.waves.map((w) =>
    w.id === wave.id
      ? { ...w, deployed: true, deployedAtRound: encounter.round }
      : w,
  );

  const combatLog = appendCombatLog(
    encounter.combatLog,
    encounter.round,
    'wave',
    `Oleada "${wave.name}" desplegada (${newCombatants.length} enemigo(s)).`,
  );

  const updated = await updateEncounter(targetDb, encounterId, {
    combatants: nextCombatants,
    waves: nextWaves,
    turnIndex: nextTurnIndex,
    combatLog,
  });

  if (!updated) return undefined;
  return { encounter: updated, spawnedCount: newCombatants.length };
}

export async function applyCombatantHpDelta(
  targetDb: ArcanaVaultDB,
  encounterId: string,
  combatantId: string,
  amount: number,
  mode: 'damage' | 'heal' | 'temp',
): Promise<{ encounter: EncounterDoc; concentrationDc: number | null } | undefined> {
  const encounter = await targetDb.encounters.get(encounterId);
  if (!encounter) return undefined;
  const amt = Math.max(0, Math.floor(amount));
  let concentrationDc: number | null = null;
  let targetName = '';

  const nextCombatants = encounter.combatants.map((c) => {
    if (c.id !== combatantId) return c;
    targetName = c.name;
    if (mode === 'temp') {
      return { ...c, hpTemp: Math.max(c.hpTemp, amt) };
    }
    if (mode === 'heal') {
      const nextHp = Math.min(c.hpMax, c.hpCurrent + amt);
      return {
        ...c,
        hpCurrent: nextHp,
        deathSaves: nextHp > 0 ? undefined : c.deathSaves,
      };
    }
    // damage: primero absorbe hpTemp, luego hpCurrent
    const absorbed = Math.min(c.hpTemp, amt);
    const remaining = amt - absorbed;
    const nextHp = Math.max(0, c.hpCurrent - remaining);
    if (amt > 0 && c.isConcentrating) {
      concentrationDc = concentrationSaveDc(amt);
    }
    return {
      ...c,
      hpTemp: c.hpTemp - absorbed,
      hpCurrent: nextHp,
      deathSaves:
        nextHp === 0 && c.kind === 'pc'
          ? (c.deathSaves ?? { successes: 0, failures: 0 })
          : c.deathSaves,
    };
  });

  let combatLog = encounter.combatLog;
  if (targetName) {
    const label =
      mode === 'damage'
        ? `${targetName} recibe ${amt} de daño.`
        : mode === 'heal'
          ? `${targetName} recupera ${amt} PG.`
          : `${targetName} obtiene ${amt} PG temporales.`;
    combatLog = appendCombatLog(combatLog, encounter.round, 'hp', label);
    if (concentrationDc !== null) {
      combatLog = appendCombatLog(
        combatLog,
        encounter.round,
        'concentration',
        `Concentración en ${targetName}: salv. CON CD ${concentrationDc}.`,
      );
    }
  }

  const updated = await updateEncounter(targetDb, encounterId, {
    combatants: nextCombatants,
    combatLog,
  });
  if (!updated) return undefined;
  return { encounter: updated, concentrationDc };
}

export async function rollCombatDice(
  targetDb: ArcanaVaultDB,
  params: {
    campaignId: string;
    label: string;
    expression: string;
    mode?: InitiativeRollMode;
    isSecretDmRoll?: boolean;
    doubleDice?: boolean;
  },
): Promise<DiceRollDoc> {
  const cleanExpr = params.expression.replace(/\s+/g, '').toLowerCase() || '1d20';
  const mode: InitiativeRollMode = params.mode ?? 'normal';
  const rolls: number[] = [];
  let modifier = 0;
  let total = 0;

  // Caso ventaja/desventaja en 1d20+X
  const singleD20Match = cleanExpr.match(/^1d20([+-]\d+)?$/);
  if (singleD20Match && mode !== 'normal') {
    const mod = singleD20Match[1] ? Number(singleD20Match[1]) : 0;
    const { rolls: d20s, chosen } = rollD20WithMode(mode);
    rolls.push(...d20s);
    modifier = mod;
    total = chosen + mod;
  } else {
    const termRegex = /([+-]?)(\d+d\d+|\d+)/g;
    let match: RegExpExecArray | null = termRegex.exec(cleanExpr);
    while (match !== null) {
      const sign = match[1] === '-' ? -1 : 1;
      const token = match[2];
      if (token.includes('d')) {
        const [cntStr, sidesStr] = token.split('d');
        const baseCount = Math.max(1, Math.min(30, Number(cntStr)));
        const count = params.doubleDice ? baseCount * 2 : baseCount;
        const sides = Math.max(2, Math.min(100, Number(sidesStr)));
        for (let i = 0; i < count; i += 1) {
          const val = Math.floor(Math.random() * sides) + 1;
          rolls.push(sign * val);
          total += sign * val;
        }
      } else {
        const num = sign * Number(token);
        modifier += num;
        total += num;
      }
      match = termRegex.exec(cleanExpr);
    }
    if (rolls.length === 0 && modifier === 0) {
      const fallback = Math.floor(Math.random() * 20) + 1;
      rolls.push(fallback);
      total = fallback;
    }
  }

  const rollDoc: DiceRollDoc = {
    id: createId('roll'),
    campaignId: params.campaignId,
    label: params.label,
    expression: params.doubleDice ? `${cleanExpr} (CRÍTICO)` : cleanExpr,
    mode,
    rolls,
    modifier,
    total,
    isSecretDmRoll: params.isSecretDmRoll ?? false,
    createdAt: nowIso(),
  };
  await targetDb.diceLogs.put(rollDoc);
  return rollDoc;
}
