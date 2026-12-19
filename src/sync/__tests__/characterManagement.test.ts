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
  ARMORS_COMPENDIUM,
  BACKGROUNDS_2024_COMPENDIUM,
  CLASSES_COMPENDIUM,
  SPECIES_COMPENDIUM,
  WEAPONS_COMPENDIUM,
  buildDefaultSpellSlots,
  calculateInitialMaxHp,
  computeRecommendedArmorClass,
  createCharacterArmorFromTemplate,
  createCharacterWeaponFromTemplate,
  findClassForCharacter,
  findSpeciesForCharacter,
  getEligibleArmorsForCharacter,
  getEligibleWeaponsForCharacter,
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

  it('crea un Warforged Blood Hunter con +1 CA, solo tamaño Mediano y activa Crimson Rite descontando PG', async () => {
    const warforged = SPECIES_COMPENDIUM.find((s) => s.id === 'warforged');
    const bloodHunter = CLASSES_COMPENDIUM.find((c) => c.id === 'blood-hunter');
    const farmer = BACKGROUNDS_2024_COMPENDIUM.find((b) => b.id === 'farmer');

    expect(warforged).toBeDefined();
    expect(bloodHunter).toBeDefined();
    expect(farmer).toBeDefined();
    if (!warforged || !bloodHunter || !farmer) return;

    expect(warforged.allowedSizes).toEqual(['Medium']);
    expect(SPECIES_COMPENDIUM.filter((s) => s.name.toLowerCase().includes('warforged')).every(
      (s) => !s.allowedSizes.includes('Small'),
    )).toBe(true);
    expect(SPECIES_COMPENDIUM.length).toBeGreaterThanOrEqual(35);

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

  it('exporta e importa fichas standalone_character conservando título, armas, armaduras y metadatos 2024', async () => {
    const longsword = WEAPONS_COMPENDIUM.find((w) => w.id === 'longsword');
    const chainShirt = ARMORS_COMPENDIUM.find((a) => a.id === 'chain-shirt');
    expect(longsword).toBeDefined();
    expect(chainShirt).toBeDefined();
    if (!longsword || !chainShirt) return;

    const abilities = { str: 10, dex: 16, con: 14, int: 10, wis: 15, cha: 8 };
    const hero = await createCharacter(dbA, {
      campaignId: VAULT_CAMPAIGN_ID,
      name: 'Nox',
      title: 'Príncipe de Cyre',
      species: 'Warforged (Forjado)',
      className: 'Blood Hunter',
      background: 'Criminal',
      alignment: 'Caótico Neutral (CN)',
      originFeat: 'Alerta',
      creatureType: 'construct',
      size: 'Medium',
      languages: ['Común', 'Infracomún'],
      toolProficiencies: ['Herramientas de ladrón'],
      classSource: 'partnered_blood_hunter',
      spellcastingAbility: 'wis',
      level: 4,
      armorClass: 16,
      speed: 30,
      maxHp: 38,
      hitDice: '4d10',
      abilities,
      savingThrowProficiencies: ['dex', 'int'],
      skillProficiencies: { stealth: 'expertise', perception: 'proficient' },
      spellSlots: [],
      features: [],
      weapons: [createCharacterWeaponFromTemplate('wpn_1', longsword, abilities, true)],
      armors: [createCharacterArmorFromTemplate('arm_1', chainShirt, true, true)],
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
    expect(imported?.title).toBe('Príncipe de Cyre');
    expect(imported?.originFeat).toBe('Alerta');
    expect(imported?.creatureType).toBe('construct');
    expect(imported?.size).toBe('Medium');
    expect(imported?.classSource).toBe('partnered_blood_hunter');
    expect(imported?.languages).toEqual(['Común', 'Infracomún']);
    expect(imported?.weapons).toHaveLength(1);
    expect(imported?.weapons?.[0].name).toBe('Espada larga');
    expect(imported?.armors).toHaveLength(1);
    expect(imported?.armors?.[0].name).toBe('Camisa de malla');
    expect(imported?.campaignId).toBe('camp_destino_test');
    expect(imported?.isLocalPlayerCharacter).toBe(true);
  });

  it('filtra armas y armaduras por raza, clase, FUE/DES y capacidad de carga, y calcula CA automática', () => {
    const wizardWeapons = getEligibleWeaponsForCharacter({
      className: 'Mago',
      speciesText: 'Humano',
      size: 'Medium',
      abilities: { str: 8, dex: 12, con: 13, int: 15, wis: 14, cha: 10 },
      currentWeightLb: 0,
      maxCarryLb: 120,
    });
    expect(wizardWeapons.every((w) => w.weapon.category.startsWith('simple_'))).toBe(true);
    expect(wizardWeapons.some((w) => w.weapon.id === 'greatsword')).toBe(false);

    const wizardArmors = getEligibleArmorsForCharacter({
      className: 'Mago',
      speciesText: 'Humano',
      size: 'Medium',
      abilities: { str: 8, dex: 12, con: 13, int: 15, wis: 14, cha: 10 },
      currentWeightLb: 0,
      maxCarryLb: 120,
    });
    expect(wizardArmors).toHaveLength(0);
    expect(WEAPONS_COMPENDIUM.length).toBeGreaterThanOrEqual(40);
    expect(ARMORS_COMPENDIUM.length).toBeGreaterThanOrEqual(13);

    const weakFighterWeapons = getEligibleWeaponsForCharacter({
      className: 'Guerrero',
      speciesText: 'Humano',
      size: 'Medium',
      abilities: { str: 10, dex: 14, con: 12, int: 10, wis: 10, cha: 10 },
      currentWeightLb: 0,
      maxCarryLb: 150,
    });
    expect(weakFighterWeapons.some((w) => w.weapon.id === 'greatsword')).toBe(false);

    const weakFighterArmors = getEligibleArmorsForCharacter({
      className: 'Guerrero',
      speciesText: 'Humano',
      size: 'Medium',
      abilities: { str: 10, dex: 14, con: 12, int: 10, wis: 10, cha: 10 },
      currentWeightLb: 0,
      maxCarryLb: 150,
    });
    expect(weakFighterArmors.some((a) => a.armor.id === 'plate')).toBe(false);

    const strongFighterArmors = getEligibleArmorsForCharacter({
      className: 'Guerrero',
      speciesText: 'Humano',
      size: 'Medium',
      abilities: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 10 },
      currentWeightLb: 0,
      maxCarryLb: 240,
    });
    expect(strongFighterArmors.some((a) => a.armor.id === 'plate')).toBe(true);

    // Tortuga: no usa armaduras corporales pero sí Escudo; CA natural 17 / 19 con escudo
    const tortleArmors = getEligibleArmorsForCharacter({
      className: 'Guerrero',
      speciesText: 'Tortuga (Tortle)',
      size: 'Medium',
      abilities: { str: 16, dex: 10, con: 14, int: 10, wis: 12, cha: 8 },
      currentWeightLb: 0,
      maxCarryLb: 240,
    });
    expect(tortleArmors.map((a) => a.armor.id)).toEqual(['shield']);

    const shieldTpl = ARMORS_COMPENDIUM.find((a) => a.id === 'shield');
    const chainShirtTpl = ARMORS_COMPENDIUM.find((a) => a.id === 'chain-shirt');
    expect(shieldTpl).toBeDefined();
    expect(chainShirtTpl).toBeDefined();
    if (!shieldTpl || !chainShirtTpl) return;

    expect(
      computeRecommendedArmorClass({
        abilities: { str: 10, dex: 10, con: 12, int: 10, wis: 12, cha: 10 },
        className: 'Guerrero',
        speciesText: 'Tortuga (Tortle)',
        armors: [],
      }),
    ).toBe(17);
    expect(
      computeRecommendedArmorClass({
        abilities: { str: 10, dex: 10, con: 12, int: 10, wis: 12, cha: 10 },
        className: 'Guerrero',
        speciesText: 'Tortuga (Tortle)',
        armors: [createCharacterArmorFromTemplate('sh', shieldTpl, true, true)],
      }),
    ).toBe(19);

    // Warforged con Camisa de malla (DES +2) y Escudo: 13 + 2 + 2 + 1 = 18
    expect(
      computeRecommendedArmorClass({
        abilities: { str: 14, dex: 14, con: 14, int: 10, wis: 12, cha: 10 },
        className: 'Guerrero',
        speciesText: 'Warforged (Forjado)',
        armors: [
          createCharacterArmorFromTemplate('cs', chainShirtTpl, true, true),
          createCharacterArmorFromTemplate('sh', shieldTpl, true, true),
        ],
      }),
    ).toBe(18);
  });

  it('incluye todas las 29 especies y 39 clases solicitadas de CampaignHelper con tipos, orígenes y reglas 2024', () => {
    const requiredSpeciesIds = [
      // Oficiales básicas (2024) — 10
      'aasimar', 'dragonborn', 'elf', 'dwarf', 'gnome',
      'goliath', 'human', 'halfling', 'orc', 'tiefling',
      // Suplementos actualizados (2024) — 12
      'warforged', 'changeling', 'kalashtar', 'shifter', 'khoravar',
      'dhampir', 'hexblood', 'reborn', 'faerie', 'boggart',
      'flamekin', 'rimekin',
      // Otras clásicas y de terceros — 7
      'tabaxi', 'hill-dwarf', 'kobold', 'leonin', 'half-orc',
      'geppetin', 'near-human',
    ];
    for (const id of requiredSpeciesIds) {
      expect(SPECIES_COMPENDIUM.some((s) => s.id === id), `Falta especie: ${id}`).toBe(true);
    }

    const kalashtar = SPECIES_COMPENDIUM.find((s) => s.id === 'kalashtar');
    expect(kalashtar?.creatureType).toBe('aberration');
    const warforged = SPECIES_COMPENDIUM.find((s) => s.id === 'warforged');
    expect(warforged?.allowedSizes).toEqual(['Medium']);

    const requiredClassIds = [
      // Oficiales básicas (2024) — 12
      'barbarian', 'bard', 'warlock', 'cleric', 'druid', 'ranger',
      'fighter', 'sorcerer', 'wizard', 'monk', 'paladin', 'rogue',
      // Expansión y pruebas (2024) — 2
      'artificer', 'psion',
      // Destacadas — 4
      'blood-hunter', 'illrigger', 'pugilist', 'gunslinger',
      // Otras de terceros — 21
      'accursed', 'alchemist', 'bender', 'craftsman', 'dancer',
      'elementalist', 'investigator', 'kindred', 'lingering-soul', 'magus',
      'merchant', 'monster-hunter', 'odic', 'runekeeper', 'scholar',
      'sculptor', 'shaman', 'talent', 'tamer', 'tarrochi', 'vanguard',
    ];
    expect(CLASSES_COMPENDIUM).toHaveLength(39);
    for (const id of requiredClassIds) {
      expect(CLASSES_COMPENDIUM.some((c) => c.id === id), `Falta clase: ${id}`).toBe(true);
    }

    const artificer = CLASSES_COMPENDIUM.find((c) => c.id === 'artificer');
    expect(artificer?.source).toBe('expansion_2024');
    expect(artificer ? buildDefaultSpellSlots(artificer.casterProgression, 1) : []).toEqual([
      { level: 1, max: 2, used: 0 },
    ]);
    const psion = CLASSES_COMPENDIUM.find((c) => c.id === 'psion');
    expect(psion?.source).toBe('expansion_2024');
    expect(psion ? buildDefaultSpellSlots(psion.casterProgression, 3) : []).toEqual([
      { level: 1, max: 4, used: 0 },
      { level: 2, max: 2, used: 0 },
    ]);

    expect(findSpeciesForCharacter('Cambiaformas')?.id).toBe('changeling');
    expect(findSpeciesForCharacter('Sangremaldita')?.id).toBe('hexblood');
    expect(findClassForCharacter('Artífice')?.id).toBe('artificer');
    expect(findClassForCharacter('Pistolero')?.id).toBe('gunslinger');
    expect(findClassForCharacter('Cazador de sangre')?.id).toBe('blood-hunter');

    // Pugilist Iron Chin: sin armadura usa CON (16 => +3) en lugar de DES (10 => +0) -> CA 13
    expect(
      computeRecommendedArmorClass({
        abilities: { str: 16, dex: 10, con: 16, int: 8, wis: 10, cha: 12 },
        className: 'Pugilist (Pugilista)',
        speciesText: 'Humano',
        armors: [],
      }),
    ).toBe(13);
  });
});
