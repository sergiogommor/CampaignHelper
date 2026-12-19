import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ArcanaVaultDB,
  applyCombatantHpDelta,
  createEncounter,
  deployEncounterWave,
  importPartyToEncounter,
  rollCombatDice,
  startEncounterCombat,
  updateEncounter,
} from '../../db/database.ts';
import { DEMO_CAMPAIGN_ID, seedDemoCampaign } from '../../data/demoCampaign.ts';
import {
  DMG_2024_XP_BUDGET_BY_LEVEL,
  MONSTERS_2024_COMPENDIUM,
  evaluateEncounterDifficulty2024,
} from '../../data/monsters2024.ts';
import {
  calculateMoveCost,
  cellKey,
  concentrationSaveDc,
  getTerrainOccupiedCells,
  isBloodied,
  isEntityHiddenByFog,
} from '../../domain/tacticalGrid.ts';
import {
  exportPlayerSyncBundle,
  importPortableBundle,
  parseAndValidateBundle,
} from '../jsonSyncEngine.ts';

let testCounter = 0;

function makeTestDb(label: string): ArcanaVaultDB {
  testCounter += 1;
  return new ArcanaVaultDB(`ArcanaVaultCombatTest_${label}_${testCounter}_${Date.now()}`);
}

describe('Geometría táctica y reglas de combate D&D 2024', () => {
  it('calcula correctamente las casillas de las 5 formas de terreno', () => {
    const single = getTerrainOccupiedCells(
      { shape: 'single', x: 3, y: 4, width: 1, height: 1, radius: 1, length: 1, direction: 'east' },
      12,
      10,
    );
    expect(single).toEqual([{ x: 3, y: 4 }]);

    const rect = getTerrainOccupiedCells(
      { shape: 'rect', x: 2, y: 2, width: 3, height: 2, radius: 1, length: 1, direction: 'east' },
      12,
      10,
    );
    expect(rect).toHaveLength(6);
    expect(rect.some((p) => p.x === 4 && p.y === 3)).toBe(true);

    const circle = getTerrainOccupiedCells(
      { shape: 'circle', x: 5, y: 5, width: 1, height: 1, radius: 1, length: 1, direction: 'east' },
      12,
      10,
    );
    expect(circle).toHaveLength(5);

    const line = getTerrainOccupiedCells(
      {
        shape: 'line',
        x: 7,
        y: 0,
        width: 1,
        height: 1,
        radius: 1,
        endX: 7,
        endY: 5,
        length: 6,
        direction: 'south',
      },
      12,
      10,
    );
    expect(line).toHaveLength(6);
    expect(line.every((p) => p.x === 7)).toBe(true);

    const cone = getTerrainOccupiedCells(
      { shape: 'cone', x: 2, y: 5, width: 1, height: 1, radius: 1, length: 4, direction: 'east' },
      12,
      10,
    );
    expect(cone.some((p) => p.x === 2 && p.y === 5)).toBe(true);
    expect(cone.some((p) => p.x === 5 && p.y === 4)).toBe(true);
    expect(cone.some((p) => p.x === 5 && p.y === 6)).toBe(true);
    expect(cone.every((p) => p.x >= 2 && p.x <= 5)).toBe(true);
  });

  it('calcula coste de terreno difícil ×2 y bloquea obstáculos sólidos', () => {
    const difficultSet = new Set([cellKey(2, 0), cellKey(3, 0)]);
    const blockingSet = new Set([cellKey(5, 0)]);

    const throughDifficult = calculateMoveCost({
      from: { x: 0, y: 0 },
      to: { x: 4, y: 0 },
      footprint: 1,
      cols: 10,
      rows: 10,
      cellSizeFt: 5,
      difficultSet,
      blockingSet,
    });
    expect(throughDifficult.blocked).toBe(false);
    expect(throughDifficult.entersDifficult).toBe(true);
    expect(throughDifficult.distanceFt).toBe(20);
    expect(throughDifficult.moveCostFt).toBe(30);

    const intoWall = calculateMoveCost({
      from: { x: 0, y: 0 },
      to: { x: 5, y: 0 },
      footprint: 1,
      cols: 10,
      rows: 10,
      cellSizeFt: 5,
      difficultSet,
      blockingSet,
    });
    expect(intoWall.blocked).toBe(true);
  });

  it('evalúa correctamente niebla, Maltrecho (Bloodied), Concentración y presupuesto de PX DMG 2024', () => {
    const fogSet = new Set([cellKey(10, 5), cellKey(11, 5)]);
    expect(isEntityHiddenByFog([{ x: 10, y: 5 }], true, fogSet)).toBe(true);
    expect(isEntityHiddenByFog([{ x: 10, y: 5 }, { x: 12, y: 5 }], true, fogSet)).toBe(false);
    expect(isEntityHiddenByFog([{ x: 10, y: 5 }], false, fogSet)).toBe(false);

    expect(isBloodied(10, 20)).toBe(true);
    expect(isBloodied(11, 20)).toBe(false);
    expect(isBloodied(0, 20)).toBe(false);

    expect(concentrationSaveDc(8)).toBe(10);
    expect(concentrationSaveDc(26)).toBe(13);
    expect(concentrationSaveDc(90)).toBe(30);

    expect(MONSTERS_2024_COMPENDIUM.length).toBeGreaterThanOrEqual(40);
    expect(DMG_2024_XP_BUDGET_BY_LEVEL[3]).toEqual({ low: 150, moderate: 225, high: 400 });

    const moderate = evaluateEncounterDifficulty2024([3, 3, 3, 3], 1000);
    expect(moderate.label).toBe('Moderada');
    const mortal = evaluateEncounterDifficulty2024([3, 3, 3, 3], 2500);
    expect(mortal.label).toBe('Mortal');
  });
});

describe('Persistencia IndexedDB, oleadas y privacidad JSON de Combate', () => {
  let dmDb: ArcanaVaultDB;
  let playerDb: ArcanaVaultDB;

  beforeEach(() => {
    dmDb = makeTestDb('dm');
    playerDb = makeTestDb('player');
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await dmDb.delete();
    await playerDb.delete();
  });

  it('gestiona múltiples combates, iniciativa con ventaja/desventaja, oleadas sin perder el turno y daño/concentración', async () => {
    await seedDemoCampaign(dmDb);
    const enc = await createEncounter(dmDb, {
      campaignId: DEMO_CAMPAIGN_ID,
      name: 'Paso del Barranco',
      gridCols: 14,
      gridRows: 10,
      mapTheme: 'forest',
      fogEnabled: true,
    });

    const withParty = await importPartyToEncounter(dmDb, enc.id);
    expect(withParty?.combatants.length).toBe(2); // Thrain y Lyra (Iarno es npc_sheet)

    // Añadir un goblin sorprendido (desventaja) y una wave con 2 lobos
    const withSetup = await updateEncounter(dmDb, enc.id, {
      combatants: (withParty?.combatants ?? [])
        .map((c) =>
          c.name.includes('Lyra')
            ? { ...c, conditions: ['invisible' as const], initiativeRollMode: 'advantage' as const }
            : c,
        )
        .concat([
        {
          id: 'cmb_surprise_gob',
          name: 'Goblin centinela',
          kind: 'monster',
          initiative: 0,
          hpCurrent: 7,
          hpMax: 7,
          hpTemp: 0,
          armorClass: 15,
          conditions: [],
          isConcentrating: false,
          visibility: 'public',
          creatureTypeLabel: 'Humanoide',
          size: 'Small',
          speedFt: 30,
          initiativeMod: 2,
          initiativeRollMode: 'disadvantage',
          gridX: 10,
          gridY: 4,
          cover: 'none',
          attacks: [],
        },
      ]),
      waves: [
        {
          id: 'wave_test_1',
          name: 'Refuerzos de la cañada',
          order: 2,
          triggerNote: 'Al escuchar el cuerno',
          deployed: false,
          monsters: [
            {
              id: 'wm_test_lobo',
              name: 'Lobo',
              creatureTypeLabel: 'Bestia',
              size: 'Medium',
              hpMax: 11,
              armorClass: 13,
              speedFt: 40,
              initiativeMod: 2,
              challengeRating: '1/4',
              xpValue: 50,
              quantity: 2,
              spawnX: 12,
              spawnY: 3,
              visibility: 'public',
              attacks: [],
            },
          ],
        },
      ],
    });
    expect(withSetup?.waves).toHaveLength(1);

    // Determinismo de Math.random para verificar advantage/disadvantage
    vi.spyOn(Math, 'random').mockReturnValueOnce(0.1).mockReturnValueOnce(0.9);
    const started = await startEncounterCombat(dmDb, enc.id, 'individual');
    expect(started?.status).toBe('active');
    expect(started?.round).toBe(1);
    expect(started?.turnIndex).toBe(0);

    const activeBeforeWave = started?.combatants[started.turnIndex];
    expect(activeBeforeWave).toBeDefined();

    // Desplegar oleada en mitad del combate y comprobar que conserva el turno activo
    const deployed = await deployEncounterWave(dmDb, enc.id, 'wave_test_1', 'grouped');
    expect(deployed?.spawnedCount).toBe(2);
    expect(deployed?.encounter.combatants).toHaveLength(5);
    expect(deployed?.encounter.waves[0]?.deployed).toBe(true);
    expect(deployed?.encounter.waves[0]?.deployedAtRound).toBe(1);
    const activeAfterWave = deployed?.encounter.combatants[deployed.encounter.turnIndex];
    expect(activeAfterWave?.id).toBe(activeBeforeWave?.id);

    // Aplicar daño a Lyra (concentrando) y Thrain (con PG temporales)
    const lyra = deployed?.encounter.combatants.find((c) => c.name.includes('Lyra'));
    const thrain = deployed?.encounter.combatants.find((c) => c.name.includes('Thrain'));
    expect(lyra).toBeDefined();
    expect(thrain).toBeDefined();

    const lyraHit = await applyCombatantHpDelta(dmDb, enc.id, lyra!.id, 24, 'damage');
    expect(lyraHit?.concentrationDc).toBe(12);

    const thrainHit = await applyCombatantHpDelta(dmDb, enc.id, thrain!.id, 6, 'damage');
    const thrainAfter = thrainHit?.encounter.combatants.find((c) => c.id === thrain!.id);
    // Thrain empieza con 26 PG y 4 PG temp -> 6 de daño absorbe 4 temp y resta 2 a PG actuales
    expect(thrainAfter?.hpTemp).toBe(0);
    expect(thrainAfter?.hpCurrent).toBe(24);

    // Tirada secreta del DM registrada en diceLogs
    const secretRoll = await rollCombatDice(dmDb, {
      campaignId: DEMO_CAMPAIGN_ID,
      label: 'Percepción oculta',
      expression: '1d20+4',
      mode: 'advantage',
      isSecretDmRoll: true,
    });
    expect(secretRoll.isSecretDmRoll).toBe(true);
    expect(secretRoll.rolls).toHaveLength(2);
    expect(secretRoll.modifier).toBe(4);
  });

  it('filtra combates Solo DM, oleadas, dmNotes y entidades ocultas bajo la niebla al exportar player_sync', async () => {
    await seedDemoCampaign(dmDb);

    const { bundle, stats } = await exportPlayerSyncBundle(dmDb, DEMO_CAMPAIGN_ID);
    const serialized = JSON.stringify(bundle);

    // El encuentro dm_only (enc_trono_cragmaw) no se incluye
    expect(bundle.encounters).toHaveLength(1);
    expect(bundle.encounters?.[0]?.id).toBe('enc_puente_piedra');
    expect(stats.strippedDmNotesFields).toBeGreaterThanOrEqual(7);
    expect(serialized).not.toContain('enc_trono_cragmaw');
    expect(serialized).not.toContain('Sala del Trono Cragmaw');

    // Oleadas futuras y notas secretas del DM jamás llegan al jugador
    expect(serialized).not.toContain('Oleada 2');
    expect(serialized).not.toContain('wave_refuerzos_1');
    expect(serialized).not.toContain('silbato de hueso');
    expect(serialized).not.toContain('trampa de trueno');

    // El Jefe goblin (12,5) y el círculo rúnico (12,5 r=1 => todas en niebla) quedan ocultos por niebla
    const publicEnc = bundle.encounters?.[0];
    expect(publicEnc?.combatants.some((c) => c.id === 'cmb_jefe_gob')).toBe(false);
    expect(publicEnc?.terrain.some((t) => t.id === 'ter_runa')).toBe(false);
    // El Goblin #1 (9,3) y el puente/pilares/río sí están fuera de la niebla
    expect(publicEnc?.combatants.some((c) => c.id === 'cmb_gob_1')).toBe(true);
    expect(publicEnc?.terrain.some((t) => t.id === 'ter_puente')).toBe(true);

    // Valida estrictamente con PlayerSyncBundleSchema.strict() y se importa en BD de jugador
    const validation = parseAndValidateBundle(serialized);
    expect(validation.ok).toBe(true);
    if (!validation.ok) return;

    await importPortableBundle(playerDb, validation.bundle);
    const importedEncs = await playerDb.encounters.toArray();
    expect(importedEncs).toHaveLength(1);
    expect(importedEncs[0]?.id).toBe('enc_puente_piedra');
    expect(importedEncs[0]?.waves).toEqual([]);
  });
});
