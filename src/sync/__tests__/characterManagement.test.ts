import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ArcanaVaultDB,
  VAULT_CAMPAIGN_ID,
  activateBloodHunterCrimsonRite,
  adjustCharacterHp,
  cloneCharacterToCampaign,
  createCampaign,
  createCharacter,
  moveCharacterToCampaign,
  performCharacterRest,
} from '../../db/database.ts';
import {
  BACKGROUNDS_2024_COMPENDIUM,
  CLASSES_COMPENDIUM,
  SPECIES_COMPENDIUM,
  calculateInitialMaxHp,
  getHemocraftDie,
} from '../../data/compendium2024.ts';
import {
  exportStandaloneCharacter,
  importPortableBundle,
  parseAndValidateBundle,
} from '../jsonSyncEngine.ts';

let counter = 0;

function makeDb(): ArcanaVaultDB {
  counter += 1;
  return new ArcanaVaultDB(`ArcanaVaultCharTest_${counter}_${Date.now()}`);
}

describe('Creación y gestión multi-campaña de personajes (CampaignHelper)', () => {
  let dbA: ArcanaVaultDB;
  let dbB: ArcanaVaultDB;

  beforeEach(() => {
    dbA = makeDb();
    dbB = makeDb();
  });

  afterEach(async () => {
    await dbA.delete();
    await dbB.delete();
  });

  it('crea un Warforged (2024) Blood Hunter con +1 CA, tipo constructo y activa Crimson Rite descontando PG', async () => {
    const warforged = SPECIES_COMPENDIUM.find((s) => s.id === 'warforged-2024');
    const bloodHunter = CLASSES_COMPENDIUM.find((c) => c.id === 'blood-hunter');
    const farmer = BACKGROUNDS_2024_COMPENDIUM.find((b) => b.id === 'farmer');

    expect(warforged).toBeDefined();
    expect(bloodHunter).toBeDefined();
    expect(farmer).toBeDefined();
    if (!warforged || !bloodHunter || !farmer) return;

    const maxHp = calculateInitialMaxHp({
      hitDie: bloodHunter.hitDie,
      level: 5,
      conScore: 14,
      speciesHpPerLevel: warforged.hpPerLevelBonus,
      featHpPerLevel: farmer.hpPerLevelBonus, // Dote Duro (+2 PG/nivel)
    });
    // Nivel 1: 10 + 2 = 12; niveles 2-5: 4 * (6 + 2) = 32; bono Duro: 5 * 2 = 10 -> 54
    expect(maxHp).toBe(54);
    expect(getHemocraftDie(5)).toBe('1d6');

    const created = await createCharacter(dbA, {
      campaignId: VAULT_CAMPAIGN_ID,
      name: 'Bastión-7',
      playerName: 'Sergio',
      species: warforged.name,
      className: bloodHunter.name,
      subclass: 'Order of the Ghostslayer',
      background: farmer.name,
      originFeat: farmer.originFeat,
      creatureType: warforged.creatureType,
      size: 'Medium',
      classSource: bloodHunter.source,
      spellcastingAbility: 'int',
      level: 5,
      armorClass: 14 + warforged.acBonus, // +1 Integrated Protection
      speed: warforged.speed,
      maxHp,
      hitDice: '5d10',
      abilities: { str: 10, dex: 16, con: 14, int: 14, wis: 12, cha: 8 },
      savingThrowProficiencies: ['dex', 'int'],
      skillProficiencies: { arcana: 'proficient', perception: 'proficient' },
      spellSlots: [],
      features: [],
      inventory: [],
      currency: { cp: 0, sp: 0, ep: 0, gp: 150, pp: 0 },
    });

    expect(created.creatureType).toBe('construct');
    expect(created.armorClass).toBe(15);
    expect(created.proficiencyBonus).toBe(3);

    const { character: afterRite, roll } = await activateBloodHunterCrimsonRite(
      dbA,
      created.id,
      'Rite of the Flame',
    );
    expect(roll.expression).toBe('1d6');
    expect(roll.total).toBeGreaterThanOrEqual(1);
    expect(roll.total).toBeLessThanOrEqual(6);
    expect(afterRite.activeCrimsonRite).toBe('Rite of the Flame');
    expect(afterRite.hitPoints.current).toBe(54 - roll.total);

    const afterRest = await performCharacterRest(dbA, created.id, 'long');
    expect(afterRest?.hitPoints.current).toBe(54);
    expect(afterRest?.activeCrimsonRite).toBeUndefined();
  });

  it('permite clonar, mover y mantener fichas independientes entre múltiples campañas', async () => {
    const camp1 = await createCampaign(dbA, {
      title: 'Campaña Eberron',
      setting: 'Eberron',
      systemEdition: '5e-2024',
      role: 'player',
      inGameDate: 'Día 1',
      synopsis: 'Aventura en Sharn',
    });
    const camp2 = await createCampaign(dbA, {
      title: 'Campaña Barovia',
      setting: 'Ravenloft',
      systemEdition: '5e-2024',
      role: 'player',
      inGameDate: 'Día 1',
      synopsis: 'Nieblas de Ravenloft',
    });

    const original = await createCharacter(dbA, {
      campaignId: VAULT_CAMPAIGN_ID,
      name: 'Kaelen',
      species: 'Humano',
      className: 'Illrigger',
      classSource: 'third_party',
      level: 3,
      armorClass: 16,
      speed: 30,
      maxHp: 28,
      hitDice: '3d10',
      abilities: { str: 16, dex: 10, con: 14, int: 8, wis: 12, cha: 14 },
      savingThrowProficiencies: ['con', 'cha'],
      skillProficiencies: { intimidation: 'proficient' },
      spellSlots: [],
      features: [],
      inventory: [],
      currency: { cp: 0, sp: 0, ep: 0, gp: 50, pp: 0 },
    });

    const moved = await moveCharacterToCampaign(dbA, original.id, camp1.id);
    expect(moved?.campaignId).toBe(camp1.id);

    const cloned = await cloneCharacterToCampaign(dbA, original.id, camp2.id);
    expect(cloned.id).not.toBe(original.id);
    expect(cloned.campaignId).toBe(camp2.id);

    await adjustCharacterHp(dbA, cloned.id, -10, 'current');
    const camp1Char = await dbA.characters.get(original.id);
    const camp2Char = await dbA.characters.get(cloned.id);

    expect(camp1Char?.hitPoints.current).toBe(28);
    expect(camp2Char?.hitPoints.current).toBe(18);
  });

  it('exporta e importa fichas standalone_character conservando metadatos 2024 sin sobrescribir copias', async () => {
    const hero = await createCharacter(dbA, {
      campaignId: VAULT_CAMPAIGN_ID,
      name: 'Nox',
      species: 'Warforged (Forjado · 2024)',
      className: 'Blood Hunter',
      background: 'Criminal',
      alignment: 'Caótico Neutral (CN)',
      originFeat: 'Alerta',
      creatureType: 'construct',
      size: 'Small',
      languages: ['Común', 'Infracomún'],
      toolProficiencies: ['Herramientas de ladrón'],
      classSource: 'partnered_blood_hunter',
      spellcastingAbility: 'wis',
      level: 4,
      armorClass: 16,
      speed: 30,
      maxHp: 38,
      hitDice: '4d10',
      abilities: { str: 10, dex: 16, con: 14, int: 10, wis: 15, cha: 8 },
      savingThrowProficiencies: ['dex', 'int'],
      skillProficiencies: { stealth: 'expertise', perception: 'proficient' },
      spellSlots: [],
      features: [],
      inventory: [],
      currency: { cp: 0, sp: 0, ep: 0, gp: 85, pp: 0 },
    });

    const exported = await exportStandaloneCharacter(dbA, hero.id);
    const parsed = parseAndValidateBundle(JSON.stringify(exported));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const result = await importPortableBundle(dbB, parsed.bundle, {
      targetCampaignId: 'camp_destino_test',
    });
    expect(result.bundleType).toBe('standalone_character');
    const imported = await dbB.characters.get(result.preservedLocalCharacterIds[0]);
    expect(imported?.name).toBe('Nox');
    expect(imported?.originFeat).toBe('Alerta');
    expect(imported?.creatureType).toBe('construct');
    expect(imported?.size).toBe('Small');
    expect(imported?.classSource).toBe('partnered_blood_hunter');
    expect(imported?.languages).toEqual(['Común', 'Infracomún']);
    expect(imported?.campaignId).toBe('camp_destino_test');
    expect(imported?.isLocalPlayerCharacter).toBe(true);
  });
});
