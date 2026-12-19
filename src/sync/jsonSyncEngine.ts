import {
  type CampaignDoc,
  type CharacterDoc,
  CURRENT_SCHEMA_VERSION,
  type DmFullBackupBundle,
  type EncounterDoc,
  type LoreDoc,
  type PlayerCharacterReturnBundle,
  type PlayerNoteDoc,
  type PlayerSyncBundle,
  PlayerSyncBundleSchema,
  type PortableJsonBundle,
  PortableJsonBundleSchema,
  type PublicCampaignPayload,
  type PublicCharacterPayload,
  type PublicEncounterPayload,
  type PublicLorePayload,
  type PublicSessionPayload,
  type SessionDoc,
  type StandaloneCharacterBundle,
} from '../domain/schemas.ts';
import {
  getCombatantOccupiedCells,
  getTerrainOccupiedCells,
  isEntityHiddenByFog,
} from '../domain/tacticalGrid.ts';
import { type ArcanaVaultDB, VAULT_CAMPAIGN_ID, createId, nowIso } from '../db/database.ts';

export class JsonSyncError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'JsonSyncError';
  }
}

export type ValidationResult =
  | { ok: true; bundle: PortableJsonBundle }
  | { ok: false; error: string; issues: string[] };

export function parseAndValidateBundle(rawText: string): ValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    return {
      ok: false,
      error: 'El contenido no es un JSON válido. Revisa comas, llaves o comillas.',
      issues: [err instanceof Error ? err.message : 'Error de sintaxis JSON'],
    };
  }

  if (typeof parsed === 'object' && parsed !== null && 'schemaVersion' in parsed) {
    const version = (parsed as { schemaVersion: unknown }).schemaVersion;
    if (version !== CURRENT_SCHEMA_VERSION) {
      return {
        ok: false,
        error: `Versión de esquema no compatible (${String(version)}). Esta versión soporta schemaVersion: ${CURRENT_SCHEMA_VERSION}.`,
        issues: [`Se esperaba schemaVersion === ${CURRENT_SCHEMA_VERSION}`],
      };
    }
  }

  const result = PortableJsonBundleSchema.safeParse(parsed);
  if (!result.success) {
    const issues = result.error.issues.slice(0, 8).map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join('.') : 'raíz';
      return `${path}: ${issue.message}`;
    });
    return {
      ok: false,
      error: 'El archivo JSON no cumple el esquema oficial de Grimorio Local.',
      issues,
    };
  }

  return { ok: true, bundle: result.data };
}

/* ==========================================================================
 * Helpers puros de sanitización DM -> Jugador (cero campos secretos)
 * ========================================================================== */

function toPublicCampaign(campaign: CampaignDoc): PublicCampaignPayload {
  return {
    id: campaign.id,
    title: campaign.title,
    setting: campaign.setting,
    systemEdition: campaign.systemEdition,
    ...(campaign.dmName !== undefined ? { dmName: campaign.dmName } : {}),
    inGameDate: campaign.inGameDate,
    synopsis: campaign.synopsis,
    sharedNotes: campaign.sharedNotes,
    timeline: campaign.timeline
      .filter((ev) => ev.visibility === 'public')
      .map((ev) => ({
        id: ev.id,
        inGameDate: ev.inGameDate,
        title: ev.title,
        description: ev.description,
        visibility: 'public' as const,
      })),
    quests: campaign.quests
      .filter((q) => q.visibility === 'public')
      .map((q) => ({
        id: q.id,
        title: q.title,
        status: q.status,
        summary: q.summary,
        ...(q.reward !== undefined ? { reward: q.reward } : {}),
        visibility: 'public' as const,
      })),
    partyCurrency: structuredClone(campaign.partyCurrency),
    partyInventory: campaign.partyInventory
      .filter((item) => item.visibility === 'public')
      .map((item) => ({
        id: item.id,
        name: item.name,
        quantity: item.quantity,
        ...(item.weight !== undefined ? { weight: item.weight } : {}),
        isMagical: item.isMagical,
        ...(item.rarity !== undefined ? { rarity: item.rarity } : {}),
        ...(item.attuned !== undefined ? { attuned: item.attuned } : {}),
        description: item.description,
        visibility: 'public' as const,
      })),
    syncRevision: campaign.syncRevision,
    createdAt: campaign.createdAt,
    updatedAt: campaign.updatedAt,
  };
}

function toPublicSession(session: SessionDoc): PublicSessionPayload {
  return {
    id: session.id,
    campaignId: session.campaignId,
    sessionNumber: session.sessionNumber,
    title: session.title,
    ...(session.playedAt !== undefined ? { playedAt: session.playedAt } : {}),
    summary: session.summary,
    highlights: [...session.highlights],
    lootAwarded: [...session.lootAwarded],
    ...(session.xpOrMilestone !== undefined ? { xpOrMilestone: session.xpOrMilestone } : {}),
    visibility: 'public' as const,
    updatedAt: session.updatedAt,
  };
}

function toPublicLore(entry: LoreDoc): PublicLorePayload {
  return {
    id: entry.id,
    campaignId: entry.campaignId,
    category: entry.category,
    title: entry.title,
    slug: entry.slug,
    summary: entry.summary,
    blocks: entry.blocks
      .filter((b) => b.visibility === 'public')
      .map((b) => ({
        id: b.id,
        ...(b.heading !== undefined ? { heading: b.heading } : {}),
        markdown: b.markdown,
        visibility: 'public' as const,
      })),
    tags: [...entry.tags],
    linkedEntityIds: [...entry.linkedEntityIds],
    visibility: 'public' as const,
    updatedAt: entry.updatedAt,
  };
}

function toPublicCharacter(character: CharacterDoc): PublicCharacterPayload {
  return {
    id: character.id,
    campaignId: character.campaignId,
    kind: character.kind,
    name: character.name,
    ...(character.title !== undefined ? { title: character.title } : {}),
    ...(character.playerName !== undefined ? { playerName: character.playerName } : {}),
    species: character.species,
    className: character.className,
    ...(character.subclass !== undefined ? { subclass: character.subclass } : {}),
    ...(character.background !== undefined ? { background: character.background } : {}),
    ...(character.alignment !== undefined ? { alignment: character.alignment } : {}),
    ...(character.originFeat !== undefined ? { originFeat: character.originFeat } : {}),
    ...(character.creatureType !== undefined ? { creatureType: character.creatureType } : {}),
    ...(character.size !== undefined ? { size: character.size } : {}),
    ...(character.languages !== undefined ? { languages: [...character.languages] } : {}),
    ...(character.toolProficiencies !== undefined
      ? { toolProficiencies: [...character.toolProficiencies] }
      : {}),
    ...(character.classSource !== undefined ? { classSource: character.classSource } : {}),
    ...(character.spellcastingAbility !== undefined
      ? { spellcastingAbility: character.spellcastingAbility }
      : {}),
    ...(character.activeCrimsonRite !== undefined
      ? { activeCrimsonRite: character.activeCrimsonRite }
      : {}),
    ...(character.tokenColor !== undefined ? { tokenColor: character.tokenColor } : {}),
    ...(character.tokenIcon !== undefined ? { tokenIcon: character.tokenIcon } : {}),
    level: character.level,
    proficiencyBonus: character.proficiencyBonus,
    armorClass: character.armorClass,
    speed: character.speed,
    heroicInspiration: character.heroicInspiration,
    hitPoints: structuredClone(character.hitPoints),
    abilities: structuredClone(character.abilities),
    savingThrowProficiencies: [...character.savingThrowProficiencies],
    skillProficiencies: structuredClone(character.skillProficiencies),
    spellSlots: structuredClone(character.spellSlots),
    features: structuredClone(character.features),
    ...(character.weapons !== undefined ? { weapons: structuredClone(character.weapons) } : {}),
    ...(character.armors !== undefined ? { armors: structuredClone(character.armors) } : {}),
    inventory: character.inventory
      .filter((item) => item.visibility === 'public')
      .map((item) => ({
        id: item.id,
        name: item.name,
        quantity: item.quantity,
        ...(item.weight !== undefined ? { weight: item.weight } : {}),
        isMagical: item.isMagical,
        ...(item.rarity !== undefined ? { rarity: item.rarity } : {}),
        ...(item.attuned !== undefined ? { attuned: item.attuned } : {}),
        description: item.description,
        visibility: 'public' as const,
      })),
    currency: structuredClone(character.currency),
    conditions: [...character.conditions],
    visibility: 'public' as const,
    updatedAt: character.updatedAt,
  };
}

function toPublicEncounter(
  encounter: EncounterDoc,
  publicEncounterIds: ReadonlySet<string>,
): PublicEncounterPayload {
  const fogSet = new Set(encounter.fogCells);

  const visibleTerrain = encounter.terrain
    .filter((item) => {
      if (item.visibility !== 'public') return false;
      const cells = getTerrainOccupiedCells(item, encounter.gridCols, encounter.gridRows);
      return !isEntityHiddenByFog(cells, encounter.fogEnabled, fogSet);
    })
    .map((item) => {
      const canEnter = Boolean(
        item.hasInterior && item.linkedEncounterId && publicEncounterIds.has(item.linkedEncounterId),
      );
      return {
        id: item.id,
        name: item.name,
        kind: item.kind,
        shape: item.shape,
        x: item.x,
        y: item.y,
        width: item.width,
        height: item.height,
        radius: item.radius,
        ...(item.endX !== undefined ? { endX: item.endX } : {}),
        ...(item.endY !== undefined ? { endY: item.endY } : {}),
        length: item.length,
        direction: item.direction,
        description: item.description,
        cover: item.cover,
        blocksMovement: item.blocksMovement,
        isDifficultTerrain: item.isDifficultTerrain,
        colorTone: item.colorTone,
        ...(item.customColor !== undefined ? { customColor: item.customColor } : {}),
        texture: item.texture ?? 'solid',
        ...(item.icon !== undefined ? { icon: item.icon } : {}),
        hasInterior: canEnter,
        ...(canEnter && item.linkedEncounterId ? { linkedEncounterId: item.linkedEncounterId } : {}),
        visibility: 'public' as const,
      };
    });

  const visibleCombatants = encounter.combatants
    .filter((c) => {
      if (c.visibility !== 'public') return false;
      const cells = getCombatantOccupiedCells(c);
      return !isEntityHiddenByFog(cells, encounter.fogEnabled, fogSet);
    })
    .map((c) => ({
      id: c.id,
      name: c.name,
      kind: c.kind,
      initiative: c.initiative,
      hpCurrent: c.hpCurrent,
      hpMax: c.hpMax,
      hpTemp: c.hpTemp,
      armorClass: c.armorClass,
      conditions: [...c.conditions],
      isConcentrating: c.isConcentrating,
      visibility: 'public' as const,
      ...(c.sourceCharacterId !== undefined ? { sourceCharacterId: c.sourceCharacterId } : {}),
      ...(c.monsterTemplateId !== undefined ? { monsterTemplateId: c.monsterTemplateId } : {}),
      ...(c.creatureTypeLabel !== undefined ? { creatureTypeLabel: c.creatureTypeLabel } : {}),
      size: c.size,
      speedFt: c.speedFt,
      initiativeMod: c.initiativeMod,
      initiativeRollMode: c.initiativeRollMode,
      ...(c.challengeRating !== undefined ? { challengeRating: c.challengeRating } : {}),
      ...(c.xpValue !== undefined ? { xpValue: c.xpValue } : {}),
      ...(c.gridX !== undefined ? { gridX: c.gridX } : {}),
      ...(c.gridY !== undefined ? { gridY: c.gridY } : {}),
      cover: c.cover,
      attacks: c.attacks.map((a) => ({
        id: a.id,
        name: a.name,
        attackBonus: a.attackBonus,
        reachOrRange: a.reachOrRange,
        damageDice: a.damageDice,
        damageModifier: a.damageModifier,
        damageType: a.damageType,
        ...(a.extraDamageDice !== undefined ? { extraDamageDice: a.extraDamageDice } : {}),
        ...(a.extraDamageType !== undefined ? { extraDamageType: a.extraDamageType } : {}),
        ...(a.notes !== undefined ? { notes: a.notes } : {}),
      })),
      ...(c.deathSaves !== undefined
        ? {
            deathSaves: {
              successes: c.deathSaves.successes,
              failures: c.deathSaves.failures,
            },
          }
        : {}),
      ...(c.waveId !== undefined ? { waveId: c.waveId } : {}),
      ...(c.tokenColor !== undefined ? { tokenColor: c.tokenColor } : {}),
      ...(c.tokenIcon !== undefined ? { tokenIcon: c.tokenIcon } : {}),
    }));

  return {
    id: encounter.id,
    campaignId: encounter.campaignId,
    name: encounter.name,
    summary: encounter.summary,
    round: encounter.round,
    turnIndex: Math.min(encounter.turnIndex, Math.max(0, visibleCombatants.length - 1)),
    status: encounter.status,
    gridCols: encounter.gridCols,
    gridRows: encounter.gridRows,
    cellSizeFt: encounter.cellSizeFt,
    mapTheme: encounter.mapTheme,
    fogEnabled: encounter.fogEnabled,
    fogCells: [...encounter.fogCells],
    terrain: visibleTerrain,
    combatants: visibleCombatants,
    ...(encounter.parentEncounterId && publicEncounterIds.has(encounter.parentEncounterId)
      ? { parentEncounterId: encounter.parentEncounterId }
      : {}),
    ...(encounter.parentTerrainId !== undefined
      ? { parentTerrainId: encounter.parentTerrainId }
      : {}),
    isInterior: encounter.isInterior ?? false,
    visibility: 'public' as const,
    updatedAt: encounter.updatedAt,
  };
}

/* ==========================================================================
 * Exportadores JSON
 * ========================================================================== */

export interface PlayerSyncExportStats {
  includedSessions: number;
  excludedSessions: number;
  includedLore: number;
  excludedLore: number;
  excludedLoreBlocks: number;
  excludedQuests: number;
  excludedTimelineEvents: number;
  excludedPartyItems: number;
  includedCharacters: number;
  excludedCharacters: number;
  strippedDmNotesFields: number;
}

export async function exportDmFullBackup(
  sourceDb: ArcanaVaultDB,
  campaignId: string,
): Promise<DmFullBackupBundle> {
  const campaign = await sourceDb.campaigns.get(campaignId);
  if (!campaign) {
    throw new JsonSyncError(`No se encontró la campaña ${campaignId}.`);
  }
  const [sessions, lore, characters, playerNotes, encounters, diceLogs] =
    await Promise.all([
      sourceDb.sessions.where('campaignId').equals(campaignId).toArray(),
      sourceDb.lore.where('campaignId').equals(campaignId).toArray(),
      sourceDb.characters.where('campaignId').equals(campaignId).toArray(),
      sourceDb.playerNotes.where('campaignId').equals(campaignId).toArray(),
      sourceDb.encounters.where('campaignId').equals(campaignId).toArray(),
      sourceDb.diceLogs.where('campaignId').equals(campaignId).toArray(),
    ]);

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    bundleType: 'dm_full_backup',
    exportedAt: nowIso(),
    appName: 'arcana-vault',
    campaign,
    sessions,
    lore,
    characters,
    playerNotes,
    encounters,
    diceLogs,
  };
}

export async function exportPlayerSyncBundle(
  sourceDb: ArcanaVaultDB,
  campaignId: string,
): Promise<{ bundle: PlayerSyncBundle; stats: PlayerSyncExportStats }> {
  const campaign = await sourceDb.campaigns.get(campaignId);
  if (!campaign) {
    throw new JsonSyncError(`No se encontró la campaña ${campaignId}.`);
  }

  const [sessions, lore, characters, encounters] = await Promise.all([
    sourceDb.sessions.where('campaignId').equals(campaignId).toArray(),
    sourceDb.lore.where('campaignId').equals(campaignId).toArray(),
    sourceDb.characters.where('campaignId').equals(campaignId).toArray(),
    sourceDb.encounters.where('campaignId').equals(campaignId).toArray(),
  ]);

  const publicSessions = sessions.filter((s) => s.visibility === 'public');
  const publicLore = lore.filter((l) => l.visibility === 'public');
  const publicCharacters = characters.filter((c) => c.visibility === 'public');
  const publicEncounters = encounters.filter((e) => e.visibility === 'public');

  const excludedLoreBlocks = publicLore.reduce(
    (sum, entry) => sum + entry.blocks.filter((b) => b.visibility === 'dm_only').length,
    0,
  );
  const strippedDmNotesFields =
    (campaign.dmPrivateNotes ? 1 : 0) +
    publicSessions.filter((s) => Boolean(s.dmNotes)).length +
    publicLore.filter((l) => Boolean(l.dmNotes)).length +
    publicCharacters.filter((c) => Boolean(c.dmNotes)).length +
    publicEncounters.filter((e) => Boolean(e.dmNotes)).length +
    publicEncounters.reduce(
      (sum, e) =>
        sum +
        e.terrain.filter((t) => Boolean(t.dmNotes)).length +
        e.combatants.filter((c) => Boolean(c.dmNotes)).length,
      0,
    );

  const publicEncounterIds = new Set(publicEncounters.map((e) => e.id));

  const rawBundle: PlayerSyncBundle = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    bundleType: 'player_sync',
    exportedAt: nowIso(),
    appName: 'arcana-vault',
    syncRevision: campaign.syncRevision,
    campaign: toPublicCampaign(campaign),
    sessions: publicSessions.map(toPublicSession),
    lore: publicLore.map(toPublicLore),
    characters: publicCharacters.map(toPublicCharacter),
    encounters: publicEncounters.map((enc) => toPublicEncounter(enc, publicEncounterIds)),
  };

  // Validación estricta final: garantiza estructuralmente cero campos privados del DM
  const validated = PlayerSyncBundleSchema.parse(rawBundle);

  return {
    bundle: validated,
    stats: {
      includedSessions: validated.sessions.length,
      excludedSessions: sessions.length - publicSessions.length,
      includedLore: validated.lore.length,
      excludedLore: lore.length - publicLore.length,
      excludedLoreBlocks,
      excludedQuests: campaign.quests.filter((q) => q.visibility === 'dm_only').length,
      excludedTimelineEvents: campaign.timeline.filter((ev) => ev.visibility === 'dm_only').length,
      excludedPartyItems: campaign.partyInventory.filter((i) => i.visibility === 'dm_only').length,
      includedCharacters: validated.characters.length,
      excludedCharacters: characters.length - publicCharacters.length,
      strippedDmNotesFields,
    },
  };
}

export async function exportPlayerCharacterReturn(
  sourceDb: ArcanaVaultDB,
  campaignId: string,
  characterId: string,
  noteIds: string[],
): Promise<PlayerCharacterReturnBundle> {
  const campaign = await sourceDb.campaigns.get(campaignId);
  if (!campaign) {
    throw new JsonSyncError(`No se encontró la campaña ${campaignId}.`);
  }
  const character = await sourceDb.characters.get(characterId);
  if (!character || character.campaignId !== campaignId) {
    throw new JsonSyncError(`No se encontró el personaje seleccionado en esta campaña.`);
  }
  const allNotes = await sourceDb.playerNotes.where('campaignId').equals(campaignId).toArray();
  const noteIdSet = new Set(noteIds);
  const sharedNotes = allNotes.filter((n) => noteIdSet.has(n.id));

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    bundleType: 'player_character_return',
    exportedAt: nowIso(),
    appName: 'arcana-vault',
    campaignId: campaign.id,
    campaignTitle: campaign.title,
    ...(character.playerName !== undefined ? { playerName: character.playerName } : {}),
    character: toPublicCharacter(character),
    sharedNotes,
  };
}

export async function exportStandaloneCharacter(
  sourceDb: ArcanaVaultDB,
  characterId: string,
): Promise<StandaloneCharacterBundle> {
  const character = await sourceDb.characters.get(characterId);
  if (!character) {
    throw new JsonSyncError(`No se encontró el personaje ${characterId}.`);
  }
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    bundleType: 'standalone_character',
    exportedAt: nowIso(),
    appName: 'arcana-vault',
    character: toPublicCharacter(character),
  };
}

/* ==========================================================================
 * Vista Previa y Merge Transaccional sin Pérdida de Datos
 * ========================================================================== */

export interface ImportPreview {
  bundleType: PortableJsonBundle['bundleType'];
  campaignId: string;
  campaignTitle: string;
  isNewCampaign: boolean;
  existingRole: CampaignDoc['role'] | null;
  preservedPlayerNotesCount: number;
  preservedLocalCharacters: string[];
  incomingSessionsCount: number;
  incomingLoreCount: number;
  incomingCharactersCount: number;
  summaryMessage: string;
}

export async function previewBundleImport(
  targetDb: ArcanaVaultDB,
  bundle: PortableJsonBundle,
): Promise<ImportPreview> {
  if (bundle.bundleType === 'dm_full_backup') {
    const existing = await targetDb.campaigns.get(bundle.campaign.id);
    const notes = existing
      ? await targetDb.playerNotes.where('campaignId').equals(bundle.campaign.id).count()
      : 0;
    return {
      bundleType: bundle.bundleType,
      campaignId: bundle.campaign.id,
      campaignTitle: bundle.campaign.title,
      isNewCampaign: !existing,
      existingRole: existing?.role ?? null,
      preservedPlayerNotesCount: notes,
      preservedLocalCharacters: [],
      incomingSessionsCount: bundle.sessions.length,
      incomingLoreCount: bundle.lore.length,
      incomingCharactersCount: bundle.characters.length,
      summaryMessage: existing
        ? 'Restaurará el respaldo completo del DM sobre esta campaña.'
        : 'Creará una nueva campaña completa en modo DM.',
    };
  }

  if (bundle.bundleType === 'player_sync') {
    const existing = await targetDb.campaigns.get(bundle.campaign.id);
    const notesCount = existing
      ? await targetDb.playerNotes.where('campaignId').equals(bundle.campaign.id).count()
      : 0;
    const localChars = existing
      ? await targetDb.characters
          .where('campaignId')
          .equals(bundle.campaign.id)
          .filter((c) => c.isLocalPlayerCharacter)
          .toArray()
      : [];
    return {
      bundleType: bundle.bundleType,
      campaignId: bundle.campaign.id,
      campaignTitle: bundle.campaign.title,
      isNewCampaign: !existing,
      existingRole: existing?.role ?? null,
      preservedPlayerNotesCount: notesCount,
      preservedLocalCharacters: localChars.map((c) => c.name),
      incomingSessionsCount: bundle.sessions.length,
      incomingLoreCount: bundle.lore.length,
      incomingCharactersCount: bundle.characters.length,
      summaryMessage: existing
        ? 'Fusionará sesiones, lore y misiones públicas conservando intactas tus notas locales y tus personajes locales.'
        : 'Importará la campaña en modo Jugador lista para tomar notas personales y jugar offline.',
    };
  }

  if (bundle.bundleType === 'standalone_character') {
    const existingChar = await targetDb.characters.get(bundle.character.id);
    const displayName = bundle.character.title
      ? `${bundle.character.name}, ${bundle.character.title}`
      : bundle.character.name;
    return {
      bundleType: bundle.bundleType,
      campaignId: existingChar?.campaignId ?? VAULT_CAMPAIGN_ID,
      campaignTitle: `${displayName} (${bundle.character.className} Nv. ${bundle.character.level})`,
      isNewCampaign: false,
      existingRole: 'player',
      preservedPlayerNotesCount: 0,
      preservedLocalCharacters: [bundle.character.name],
      incomingSessionsCount: 0,
      incomingLoreCount: 0,
      incomingCharactersCount: 1,
      summaryMessage:
        'Importará esta ficha de personaje portátil en la campaña seleccionada o en tu Bóveda Personal sin afectar notas ni otras fichas.',
    };
  }

  const existing = await targetDb.campaigns.get(bundle.campaignId);
  return {
    bundleType: bundle.bundleType,
    campaignId: bundle.campaignId,
    campaignTitle: existing?.title ?? bundle.campaignTitle,
    isNewCampaign: !existing,
    existingRole: existing?.role ?? null,
    preservedPlayerNotesCount: 0,
    preservedLocalCharacters: [bundle.character.name],
    incomingSessionsCount: 0,
    incomingLoreCount: 0,
    incomingCharactersCount: 1,
    summaryMessage: existing
      ? `Actualizará la ficha de ${bundle.character.name} conservando intactas las notas secretas del DM e importando ${bundle.sharedNotes.length} nota(s) compartida(s).`
      : `No existe la campaña "${bundle.campaignTitle}" en este navegador. Impórtala primero para recibir el retorno de personaje.`,
  };
}

export interface ImportResult {
  campaignId: string;
  campaignTitle: string;
  bundleType: PortableJsonBundle['bundleType'];
  preservedPlayerNotes: number;
  preservedLocalCharacterIds: string[];
  updatedSessions: number;
  updatedLore: number;
  updatedCharacters: number;
}

export interface ImportOptions {
  targetCampaignId?: string;
}

export async function importPortableBundle(
  targetDb: ArcanaVaultDB,
  bundle: PortableJsonBundle,
  options?: ImportOptions,
): Promise<ImportResult> {
  if (bundle.bundleType === 'dm_full_backup') {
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
        const id = bundle.campaign.id;
        await targetDb.sessions.where('campaignId').equals(id).delete();
        await targetDb.lore.where('campaignId').equals(id).delete();
        await targetDb.characters.where('campaignId').equals(id).delete();
        await targetDb.playerNotes.where('campaignId').equals(id).delete();
        await targetDb.encounters.where('campaignId').equals(id).delete();
        await targetDb.diceLogs.where('campaignId').equals(id).delete();

        await targetDb.campaigns.put({ ...bundle.campaign, role: 'dm' });
        if (bundle.sessions.length > 0) await targetDb.sessions.bulkPut(bundle.sessions);
        if (bundle.lore.length > 0) await targetDb.lore.bulkPut(bundle.lore);
        if (bundle.characters.length > 0) await targetDb.characters.bulkPut(bundle.characters);
        if (bundle.playerNotes.length > 0) await targetDb.playerNotes.bulkPut(bundle.playerNotes);
        if (bundle.encounters.length > 0) await targetDb.encounters.bulkPut(bundle.encounters);
        if (bundle.diceLogs.length > 0) await targetDb.diceLogs.bulkPut(bundle.diceLogs);
      },
    );

    return {
      campaignId: bundle.campaign.id,
      campaignTitle: bundle.campaign.title,
      bundleType: bundle.bundleType,
      preservedPlayerNotes: bundle.playerNotes.length,
      preservedLocalCharacterIds: [],
      updatedSessions: bundle.sessions.length,
      updatedLore: bundle.lore.length,
      updatedCharacters: bundle.characters.length,
    };
  }

  if (bundle.bundleType === 'player_sync') {
    return await targetDb.transaction(
      'rw',
      [
        targetDb.campaigns,
        targetDb.sessions,
        targetDb.lore,
        targetDb.characters,
        targetDb.playerNotes,
        targetDb.encounters,
      ],
      async () => {
        const campaignId = bundle.campaign.id;
        const preservedNotesCount = await targetDb.playerNotes
          .where('campaignId')
          .equals(campaignId)
          .count();

        const existingCharacters = await targetDb.characters
          .where('campaignId')
          .equals(campaignId)
          .toArray();
        const localCharacterIds = new Set(
          existingCharacters.filter((c) => c.isLocalPlayerCharacter).map((c) => c.id),
        );

        const nextCampaign: CampaignDoc = {
          id: bundle.campaign.id,
          title: bundle.campaign.title,
          setting: bundle.campaign.setting,
          systemEdition: bundle.campaign.systemEdition,
          role: 'player',
          dmName: bundle.campaign.dmName,
          inGameDate: bundle.campaign.inGameDate,
          synopsis: bundle.campaign.synopsis,
          sharedNotes: bundle.campaign.sharedNotes,
          timeline: bundle.campaign.timeline,
          quests: bundle.campaign.quests,
          partyCurrency: bundle.campaign.partyCurrency,
          partyInventory: bundle.campaign.partyInventory,
          syncRevision: bundle.syncRevision,
          createdAt: bundle.campaign.createdAt,
          updatedAt: bundle.campaign.updatedAt,
        };
        await targetDb.campaigns.put(nextCampaign);

        // Sincronizar sesiones y lore públicos (reemplaza solo colecciones gestionadas por el DM)
        await targetDb.sessions.where('campaignId').equals(campaignId).delete();
        if (bundle.sessions.length > 0) {
          await targetDb.sessions.bulkPut(bundle.sessions);
        }

        await targetDb.lore.where('campaignId').equals(campaignId).delete();
        if (bundle.lore.length > 0) {
          await targetDb.lore.bulkPut(bundle.lore);
        }

        if (bundle.encounters !== undefined) {
          await targetDb.encounters.where('campaignId').equals(campaignId).delete();
          if (bundle.encounters.length > 0) {
            const publicEncounters: EncounterDoc[] = bundle.encounters.map((enc) => ({
              ...enc,
              isInterior: enc.isInterior ?? false,
              waves: [],
            }));
            await targetDb.encounters.bulkPut(publicEncounters);
          }
        }

        // Merge inteligente de personajes: jamás sobrescribir personajes locales del jugador
        const incomingIds = new Set(bundle.characters.map((c) => c.id));
        const charactersToDelete = existingCharacters
          .filter((c) => !c.isLocalPlayerCharacter && !incomingIds.has(c.id))
          .map((c) => c.id);
        if (charactersToDelete.length > 0) {
          await targetDb.characters.bulkDelete(charactersToDelete);
        }

        let updatedCharacters = 0;
        for (const incoming of bundle.characters) {
          if (localCharacterIds.has(incoming.id)) {
            continue;
          }
          const characterDoc: CharacterDoc = {
            ...incoming,
            isLocalPlayerCharacter: false,
          };
          await targetDb.characters.put(characterDoc);
          updatedCharacters += 1;
        }

        return {
          campaignId,
          campaignTitle: nextCampaign.title,
          bundleType: bundle.bundleType,
          preservedPlayerNotes: preservedNotesCount,
          preservedLocalCharacterIds: [...localCharacterIds],
          updatedSessions: bundle.sessions.length,
          updatedLore: bundle.lore.length,
          updatedCharacters,
        };
      },
    );
  }

  if (bundle.bundleType === 'standalone_character') {
    const destinationCampaignId = options?.targetCampaignId || VAULT_CAMPAIGN_ID;
    const existing = await targetDb.characters.get(bundle.character.id);
    const shouldMintNewId = existing !== undefined && existing.campaignId !== destinationCampaignId;
    const charDoc: CharacterDoc = {
      ...bundle.character,
      id: shouldMintNewId ? createId('char') : bundle.character.id,
      campaignId: destinationCampaignId,
      isLocalPlayerCharacter: true,
      visibility: 'public',
      updatedAt: nowIso(),
    };
    await targetDb.characters.put(charDoc);
    return {
      campaignId: destinationCampaignId,
      campaignTitle: charDoc.name,
      bundleType: bundle.bundleType,
      preservedPlayerNotes: 0,
      preservedLocalCharacterIds: [charDoc.id],
      updatedSessions: 0,
      updatedLore: 0,
      updatedCharacters: 1,
    };
  }

  // player_character_return -> DM importa cambios del personaje + notas compartidas
  return await targetDb.transaction(
    'rw',
    [targetDb.campaigns, targetDb.characters, targetDb.playerNotes],
    async () => {
      const existingCampaign = await targetDb.campaigns.get(bundle.campaignId);
      if (!existingCampaign) {
        throw new JsonSyncError(
          `No se encontró la campaña "${bundle.campaignTitle}" (${bundle.campaignId}) en este navegador.`,
        );
      }

      const existingCharacter = await targetDb.characters.get(bundle.character.id);
      const mergedCharacter: CharacterDoc = {
        ...bundle.character,
        isLocalPlayerCharacter: existingCharacter?.isLocalPlayerCharacter ?? false,
        visibility: existingCharacter?.visibility ?? 'public',
        dmNotes: existingCharacter?.dmNotes,
      };
      await targetDb.characters.put(mergedCharacter);

      const mergedNotes: PlayerNoteDoc[] = bundle.sharedNotes.map((note) => ({
        ...note,
        campaignId: bundle.campaignId,
      }));
      if (mergedNotes.length > 0) {
        await targetDb.playerNotes.bulkPut(mergedNotes);
      }

      return {
        campaignId: existingCampaign.id,
        campaignTitle: existingCampaign.title,
        bundleType: bundle.bundleType,
        preservedPlayerNotes: mergedNotes.length,
        preservedLocalCharacterIds: [mergedCharacter.id],
        updatedSessions: 0,
        updatedLore: 0,
        updatedCharacters: 1,
      };
    },
  );
}

export function downloadJsonFile(filename: string, data: PortableJsonBundle): void {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildExportFilename(
  campaignTitle: string,
  bundleType: PortableJsonBundle['bundleType'],
  extra?: string,
): string {
  const safeBase = campaignTitle
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'campana';
  const suffix =
    bundleType === 'dm_full_backup'
      ? 'respaldo-dm'
      : bundleType === 'player_sync'
        ? 'para-jugadores'
        : bundleType === 'standalone_character'
          ? `ficha-${extra ?? 'pj'}`
          : `pj-${extra ?? 'retorno'}`;
  const datePart = new Date().toISOString().slice(0, 10);
  return `${safeBase}-${suffix}-${datePart}.json`;
}
