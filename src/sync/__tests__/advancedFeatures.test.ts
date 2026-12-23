import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ArcanaVaultDB,
  advanceEncounterTurn,
  applyCombatantHpDelta,
  castCharacterSpell,
  createCampaignSnapshot,
  createEncounter,
  deleteCampaignCascade,
  exportCombatLogToSession,
  levelUpCharacter,
  listCampaignSnapshots,
  performCharacterRest,
  updateCharacter,
  updateEncounter,
} from '../../db/database.ts';
import { DEMO_CAMPAIGN_ID, seedDemoCampaign } from '../../data/demoCampaign.ts';
import { buildDefaultClassResources } from '../../data/spells2024.ts';
import {
  computeAoeCells,
  computePartyLineOfSightCells,
  traceMovementPath,
  cellKey,
} from '../../domain/tacticalGrid.ts';
import {
  exportGranularBundle,
  exportPlayerSyncBundle,
  importPortableBundle,
  parseAndValidateBundle,
  restoreCampaignSnapshot,
} from '../jsonSyncEngine.ts';

let counter = 0;
function makeDb(label: string): ArcanaVaultDB {
  counter += 1;
  return new ArcanaVaultDB(`ArcanaVaultAdvTest_${label}_${counter}_${Date.now()}`);
}

describe('Funcionalidades Avanzadas (AoE, LoS, Rutas, Conjuros, Recursos, DM Toolkit, Snapshots)', () => {
  let dmDb: ArcanaVaultDB;
  let playerDb: ArcanaVaultDB;

  beforeEach(() => {
    dmDb = makeDb('dm');
    playerDb = makeDb('player');
  });

  afterEach(async () => {
    await dmDb.delete();
    await playerDb.delete();
  });

  it('calcula plantillas AoE, línea de visión bloqueada por muros y ataques de oportunidad', () => {
    const sphere = computeAoeCells({
      shape: 'sphere',
      origin: { x: 5, y: 5 },
      target: { x: 5, y: 5 },
      sizeFt: 10,
      cellSizeFt: 5,
      cols: 12,
      rows: 12,
    });
    expect(sphere.length).toBeGreaterThanOrEqual(13);

    const cube = computeAoeCells({
      shape: 'cube',
      origin: { x: 2, y: 2 },
      target: { x: 4, y: 4 },
      sizeFt: 15,
      cellSizeFt: 5,
      cols: 12,
      rows: 12,
    });
    expect(cube).toHaveLength(9);

    const cone = computeAoeCells({
      shape: 'cone',
      origin: { x: 1, y: 5 },
      target: { x: 6, y: 5 },
      sizeFt: 15,
      cellSizeFt: 5,
      cols: 12,
      rows: 12,
    });
    expect(cone.some((p) => p.x === 3 && p.y === 4)).toBe(true);

    const line = computeAoeCells({
      shape: 'line',
      origin: { x: 0, y: 0 },
      target: { x: 5, y: 0 },
      sizeFt: 25,
      cellSizeFt: 5,
      cols: 12,
      rows: 12,
    });
    expect(line).toHaveLength(5);

    // Muro sólido en x=3 debe revelar la pared pero ocultar x=4 y x=5
    const wall = new Set([cellKey(3, 2)]);
    const los = computePartyLineOfSightCells({
      pcs: [{ gridX: 1, gridY: 2, size: 'Medium' }],
      radiusCells: 6,
      cols: 10,
      rows: 6,
      blockingSet: wall,
    });
    expect(los.has(cellKey(2, 2))).toBe(true);
    expect(los.has(cellKey(3, 2))).toBe(true);
    expect(los.has(cellKey(4, 2))).toBe(false);

    // Ataque de oportunidad al abandonar casilla adyacente a un enemigo
    const trace = traceMovementPath({
      mover: { id: 'pc1', kind: 'pc', gridX: 2, gridY: 2, size: 'Medium' },
      to: { x: 6, y: 2 },
      allCombatants: [
        {
          id: 'm1',
          name: 'Orco feroz',
          kind: 'monster',
          initiative: 10,
          hpCurrent: 15,
          hpMax: 15,
          hpTemp: 0,
          armorClass: 13,
          conditions: [],
          isConcentrating: false,
          visibility: 'public',
          size: 'Medium',
          speedFt: 30,
          initiativeMod: 1,
          initiativeRollMode: 'normal',
          gridX: 2,
          gridY: 3,
          cover: 'none',
          attacks: [],
        },
      ],
      cols: 10,
      rows: 10,
      cellSizeFt: 5,
      difficultSet: new Set(),
      blockingSet: new Set(),
    });
    expect(trace.blocked).toBe(false);
    expect(trace.opportunityAttackers).toEqual(['Orco feroz']);
  });

  it('descuenta duraciones de estados, registra el combate y lo exporta al Diario de Sesiones', async () => {
    await seedDemoCampaign(dmDb);
    const enc = await createEncounter(dmDb, {
      campaignId: DEMO_CAMPAIGN_ID,
      name: 'Prueba Estados Temporales',
    });
    await updateEncounter(dmDb, enc.id, {
      status: 'active',
      round: 1,
      turnIndex: 0,
      combatants: [
        {
          id: 'a',
          name: 'Aventurero',
          kind: 'pc',
          initiative: 15,
          hpCurrent: 20,
          hpMax: 20,
          hpTemp: 0,
          armorClass: 15,
          conditions: [],
          isConcentrating: false,
          visibility: 'public',
          size: 'Medium',
          speedFt: 30,
          initiativeMod: 2,
          initiativeRollMode: 'normal',
          cover: 'none',
          attacks: [],
        },
        {
          id: 'b',
          name: 'Goblin Aturdido',
          kind: 'monster',
          initiative: 10,
          hpCurrent: 10,
          hpMax: 10,
          hpTemp: 0,
          armorClass: 13,
          conditions: ['stunned'],
          conditionDurations: { stunned: 1 },
          isConcentrating: false,
          visibility: 'public',
          size: 'Small',
          speedFt: 30,
          initiativeMod: 1,
          initiativeRollMode: 'normal',
          cover: 'none',
          attacks: [],
        },
      ],
    });

    await applyCombatantHpDelta(dmDb, enc.id, 'b', 4, 'damage');
    const afterTurn = await advanceEncounterTurn(dmDb, enc.id, 1);
    const gob = afterTurn?.combatants.find((c) => c.id === 'b');
    expect(gob?.conditions).toEqual([]);
    expect(afterTurn?.combatLog?.some((e) => e.kind === 'condition')).toBe(true);

    const exportedSession = await exportCombatLogToSession(dmDb, enc.id);
    expect(exportedSession).toBeDefined();
    expect(exportedSession?.highlights.length).toBeGreaterThan(0);
  });

  it('gestiona subida de nivel, recursos de clase en descanso y lanzamiento de conjuros', async () => {
    await seedDemoCampaign(dmDb);
    const lyra = await dmDb.characters.get('char_lyra');
    expect(lyra).toBeDefined();

    await updateCharacter(dmDb, 'char_lyra', {
      classResources: buildDefaultClassResources('Guerrero', 3),
      knownSpells: [
        {
          id: 'sp_hex_test',
          name: 'Bendición',
          level: 1,
          school: 'enchantment',
          castingTime: '1 acción',
          range: '9 m',
          duration: 'Concentración, 1 min',
          concentration: true,
          ritual: false,
          prepared: true,
          summary: 'Suma 1d4.',
        },
      ],
    });

    // Gastar 1 recurso short_rest y lanzar conjuro Nv.1 con concentración
    const current = await dmDb.characters.get('char_lyra');
    await updateCharacter(dmDb, 'char_lyra', {
      classResources: (current?.classResources ?? []).map((r) => ({ ...r, current: 0 })),
    });
    const castRes = await castCharacterSpell(dmDb, 'char_lyra', 'sp_hex_test', 1);
    expect(castRes?.character.conditions).toContain('concentrating');
    expect(castRes?.character.spellSlots.find((s) => s.level === 1)?.used).toBe(2);

    const rested = await performCharacterRest(dmDb, 'char_lyra', 'short');
    expect(rested?.classResources?.[0]?.current).toBe(rested?.classResources?.[0]?.max);

    const leveled = await levelUpCharacter(dmDb, 'char_lyra', {
      hpGain: 6,
      asi: { int: 1 },
      featName: 'Mente Aguda',
      refreshSpellSlots: true,
    });
    expect(leveled?.level).toBe(4);
    expect(leveled?.abilities.int).toBe(18);
    expect(leveled?.hitPoints.max).toBe(26);
    expect(leveled?.features.some((f) => f.name === 'Mente Aguda')).toBe(true);
  });

  it('filtra pines Solo DM del mapa del mundo, soporta exportación granular y restaura snapshots tras borrado', async () => {
    await seedDemoCampaign(dmDb);
    await dmDb.campaigns.update(DEMO_CAMPAIGN_ID, {
      worldMap: {
        pins: [
          {
            id: 'pin_pub',
            xPct: 30,
            yPct: 40,
            title: 'Phandalin',
            category: 'location',
            visibility: 'public',
          },
          {
            id: 'pin_dm',
            xPct: 70,
            yPct: 20,
            title: 'Guarida Secreta',
            category: 'location',
            visibility: 'dm_only',
          },
        ],
      },
      worldMaps: [
        {
          id: 'map_region',
          title: 'Costa de la Espada',
          description: 'Mapa regional',
          visibility: 'public',
          pins: [
            {
              id: 'pin_reg_pub',
              xPct: 45,
              yPct: 55,
              title: 'Neverwinter',
              category: 'location',
              color: '#10b981',
              visibility: 'public',
            },
            {
              id: 'pin_reg_dm',
              xPct: 80,
              yPct: 15,
              title: 'Bóveda Oculta',
              category: 'location',
              visibility: 'dm_only',
            },
          ],
        },
        {
          id: 'map_dm_secret',
          title: 'Mazmorra Secreta DM',
          visibility: 'dm_only',
          pins: [],
        },
      ],
    });
    await dmDb.lore.update('lore_sildar', { attitude: 'allied', factionAffinity: 4 });

    const { bundle } = await exportPlayerSyncBundle(dmDb, DEMO_CAMPAIGN_ID);
    const val = parseAndValidateBundle(JSON.stringify(bundle));
    expect(val.ok).toBe(true);
    expect(bundle.campaign.worldMap?.pins).toHaveLength(1);
    expect(bundle.campaign.worldMap?.pins[0]?.title).toBe('Phandalin');
    expect(bundle.campaign.worldMaps).toHaveLength(1);
    expect(bundle.campaign.worldMaps?.[0]?.title).toBe('Costa de la Espada');
    expect(bundle.campaign.worldMaps?.[0]?.pins).toHaveLength(1);
    expect(bundle.campaign.worldMaps?.[0]?.pins[0]?.title).toBe('Neverwinter');
    expect(bundle.campaign.worldMaps?.[0]?.pins[0]?.color).toBe('#10b981');
    expect(bundle.lore.find((l) => l.id === 'lore_sildar')?.attitude).toBe('allied');

    // Exportación granular de Prefab
    const prefab = await exportGranularBundle(dmDb, {
      entityType: 'map_prefab',
      entityId: 'enc_puente_piedra',
    });
    expect(parseAndValidateBundle(JSON.stringify(prefab)).ok).toBe(true);
    await importPortableBundle(playerDb, prefab, { targetCampaignId: DEMO_CAMPAIGN_ID });
    expect((await playerDb.encounters.toArray()).length).toBe(1);

    // Snapshot automático sobrevive a deleteCampaignCascade y permite restaurar
    await createCampaignSnapshot(dmDb, DEMO_CAMPAIGN_ID, 'Respaldo manual');
    await deleteCampaignCascade(dmDb, DEMO_CAMPAIGN_ID);
    expect(await dmDb.campaigns.get(DEMO_CAMPAIGN_ID)).toBeUndefined();

    const snaps = await listCampaignSnapshots(dmDb, DEMO_CAMPAIGN_ID);
    expect(snaps.length).toBeGreaterThanOrEqual(2);
    await restoreCampaignSnapshot(dmDb, snaps[0].id);
    expect((await dmDb.campaigns.get(DEMO_CAMPAIGN_ID))?.title).toContain('Phandalin');
  });
});
