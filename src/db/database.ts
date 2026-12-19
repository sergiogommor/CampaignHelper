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
  type Condition,
  type CreatureType,
  type Currency,
  type DiceRollDoc,
  type EncounterDoc,
  type InventoryItem,
  type LoreCategory,
  type LoreDoc,
  type PlayerNoteDoc,
  type ProficiencyLevel,
  type QuestDoc,
  type QuestStatus,
  type SessionDoc,
  type SkillKey,
  type SpellSlot,
  type SystemEdition,
  type TimelineEvent,
  type Visibility,
  proficiencyBonusForLevel,
  slugify,
} from '../domain/schemas.ts';
import { getHemocraftDieSides } from '../data/compendium2024.ts';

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

export async function deleteCampaignCascade(
  targetDb: ArcanaVaultDB,
  campaignId: string,
): Promise<void> {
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

  const updated: CharacterDoc = {
    ...character,
    hitPoints: nextHp,
    spellSlots: nextSlots,
    activeCrimsonRite: undefined,
    heroicInspiration:
      restType === 'long' && isHuman ? true : character.heroicInspiration,
    updatedAt: nowIso(),
  };
  await targetDb.characters.put(updated);
  return updated;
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
