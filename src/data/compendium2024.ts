import {
  type AbilityKey,
  type AbilityScores,
  type ArmorCategory,
  type CharacterArmor,
  type CharacterSize,
  type CharacterWeapon,
  type ClassSource,
  type CreatureType,
  type Currency,
  type InventoryItem,
  type SkillKey,
  type SpellSlot,
  type SystemEdition,
  type WeaponCategory,
  abilityModifier,
  calculateCoinsWeightLb,
} from '../domain/schemas.ts';

export type CasterProgression = 'none' | 'full' | 'half' | 'pact';
export type SpeciesCategoryGroup =
  | 'official_2024'
  | 'supplements_2024'
  | 'classic_and_third_party';

export interface CompendiumTrait {
  name: string;
  description: string;
}

export interface SpeciesTemplate {
  id: string;
  name: string;
  sourceLabel: string;
  categoryGroup: SpeciesCategoryGroup;
  creatureType: CreatureType;
  allowedSizes: readonly CharacterSize[];
  speed: number;
  acBonus: number;
  hpPerLevelBonus: number;
  extraSkillChoices: number;
  powerfulBuild?: boolean;
  armorRestriction?: 'none_allowed' | 'light_only';
  unarmoredBaseAc?: { base: number; addDex: boolean };
  lineages?: readonly string[];
  grantsHeroicInspirationOnLongRest?: boolean;
  traits: readonly CompendiumTrait[];
}

export interface WeaponProficiencyRules {
  simple: boolean;
  martial: boolean;
  martialLightOnly?: boolean;
  martialLightOrFinesseOnly?: boolean;
  modernFirearms?: boolean;
}

export interface WeaponTemplate {
  id: string;
  name: string;
  category: WeaponCategory;
  damageDice: string;
  damageType: string;
  properties: readonly string[];
  mastery: string;
  weightLb: number;
  weightKg: number;
  priceLabel: string;
  isHeavy: boolean;
  isLight: boolean;
  isFinesse: boolean;
  isRanged: boolean;
  firearmTier?: 'renaissance' | 'modern' | 'futuristic';
}

export interface ArmorTemplate {
  id: string;
  name: string;
  category: ArmorCategory;
  baseAc: number;
  dexCap: number | null;
  strRequirement?: number;
  stealthDisadvantage: boolean;
  weightLb: number;
  weightKg: number;
  priceLabel: string;
}

export interface BackgroundTemplate {
  id: string;
  name: string;
  abilities: readonly [AbilityKey, AbilityKey, AbilityKey];
  originFeat: string;
  hpPerLevelBonus: number;
  skills: readonly [SkillKey, SkillKey];
  tool: string;
  packageGold: number;
  packageItems: readonly string[];
}

export interface ClassTemplate {
  id: string;
  name: string;
  source: ClassSource;
  publisherLabel: string;
  summary: string;
  hitDie: number;
  primaryAbilityText: string;
  recommendedArray: AbilityScores;
  savingThrows: readonly [AbilityKey, AbilityKey];
  skillChoicesCount: number;
  skillPool: readonly SkillKey[];
  casterProgression: CasterProgression;
  defaultSpellcastingAbility?: AbilityKey;
  subclasses: readonly string[];
  startingFeatures: readonly CompendiumTrait[];
  armorTraining: string;
  armorProficiencies: readonly ArmorCategory[];
  weaponProficiencies: WeaponProficiencyRules;
  startingGoldOption: number;
  homebrewNote?: string;
}

export const ALL_SKILLS: readonly SkillKey[] = [
  'acrobatics',
  'animalHandling',
  'arcana',
  'athletics',
  'deception',
  'history',
  'insight',
  'intimidation',
  'investigation',
  'medicine',
  'nature',
  'perception',
  'performance',
  'persuasion',
  'religion',
  'sleightOfHand',
  'stealth',
  'survival',
];

export const STANDARD_ARRAY: readonly number[] = [15, 14, 13, 12, 10, 8];

export const POINT_BUY_BUDGET = 27 as const;

export const POINT_BUY_COST_TABLE: Readonly<Record<number, number>> = {
  8: 0,
  9: 1,
  10: 2,
  11: 3,
  12: 4,
  13: 5,
  14: 7,
  15: 9,
};

export function calculatePointBuySpent(scores: AbilityScores): number {
  const keys: AbilityKey[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
  return keys.reduce((total, key) => {
    const val = scores[key];
    return total + (POINT_BUY_COST_TABLE[val] ?? 0);
  }, 0);
}

export function roll4d6DropLowest(): {
  dice: [number, number, number, number];
  total: number;
} {
  const rollDie = () => Math.floor(Math.random() * 6) + 1;
  const dice: [number, number, number, number] = [
    rollDie(),
    rollDie(),
    rollDie(),
    rollDie(),
  ];
  const sorted = dice.toSorted((a, b) => b - a);
  return {
    dice,
    total: sorted[0] + sorted[1] + sorted[2],
  };
}

export function calculateInitialMaxHp(params: {
  hitDie: number;
  level: number;
  conScore: number;
  speciesHpPerLevel: number;
  featHpPerLevel: number;
}): number {
  const level = Math.max(1, Math.min(20, Math.floor(params.level)));
  const conMod = abilityModifier(params.conScore);
  const avgDieGain = Math.floor(params.hitDie / 2) + 1;
  const level1 = Math.max(1, params.hitDie + conMod);
  const extraLevels = Math.max(0, level - 1) * Math.max(1, avgDieGain + conMod);
  const bonus = level * (params.speciesHpPerLevel + params.featHpPerLevel);
  return Math.max(1, level1 + extraLevels + bonus);
}

export function buildDefaultSpellSlots(
  progression: CasterProgression,
  level: number,
): SpellSlot[] {
  const clamped = Math.max(1, Math.min(20, Math.floor(level)));
  if (progression === 'none') return [];

  if (progression === 'pact') {
    const slotsCount = clamped === 1 ? 1 : clamped <= 10 ? 2 : clamped <= 16 ? 3 : 4;
    const slotLevel = clamped <= 2 ? 1 : clamped <= 4 ? 2 : clamped <= 6 ? 3 : clamped <= 8 ? 4 : 5;
    return [{ level: slotLevel, max: slotsCount, used: 0 }];
  }

  const effectiveLevel =
    progression === 'full' ? clamped : Math.ceil(clamped / 2);

  const fullTable: readonly (readonly number[])[] = [
    [2],
    [3],
    [4, 2],
    [4, 3],
    [4, 3, 2],
    [4, 3, 3],
    [4, 3, 3, 1],
    [4, 3, 3, 2],
    [4, 3, 3, 3, 1],
    [4, 3, 3, 3, 2],
    [4, 3, 3, 3, 2, 1],
    [4, 3, 3, 3, 2, 1],
    [4, 3, 3, 3, 2, 1, 1],
    [4, 3, 3, 3, 2, 1, 1],
    [4, 3, 3, 3, 2, 1, 1, 1],
    [4, 3, 3, 3, 2, 1, 1, 1],
    [4, 3, 3, 3, 2, 1, 1, 1, 1],
    [4, 3, 3, 3, 3, 1, 1, 1, 1],
    [4, 3, 3, 3, 3, 2, 1, 1, 1],
    [4, 3, 3, 3, 3, 2, 2, 1, 1],
  ];

  const row = fullTable[effectiveLevel - 1] ?? [];
  return row.map((max, idx) => ({ level: idx + 1, max, used: 0 }));
}

export function getHemocraftDieSides(level: number): number {
  if (level <= 4) return 4;
  if (level <= 10) return 6;
  if (level <= 16) return 8;
  return 10;
}

export function getHemocraftDie(level: number): string {
  return `1d${getHemocraftDieSides(level)}`;
}

export const CRIMSON_RITES_LIST: readonly {
  name: string;
  damageType: string;
  minLevel: number;
}[] = [
  { name: 'Rite of the Flame', damageType: 'Fuego', minLevel: 2 },
  { name: 'Rite of the Frozen', damageType: 'Frío', minLevel: 2 },
  { name: 'Rite of the Storm', damageType: 'Relámpago', minLevel: 2 },
  { name: 'Rite of the Dead', damageType: 'Necrótico', minLevel: 14 },
  { name: 'Rite of the Oracle', damageType: 'Psíquico', minLevel: 14 },
  { name: 'Rite of the Roar', damageType: 'Trueno', minLevel: 14 },
];

export const BLOOD_CURSES_LIST: readonly string[] = [
  'Blood Curse of the Anxious',
  'Blood Curse of Binding',
  'Blood Curse of Bloated Agony (2024: desventaja en salv. FUE/DES)',
  'Blood Curse of Exposure',
  'Blood Curse of the Eyeless',
  'Blood Curse of the Fallen Puppet',
  'Blood Curse of the Marked',
  'Blood Curse of the Muddled Mind',
];

export const ALIGNMENTS_2024: readonly string[] = [
  'Legal Bueno (LB)',
  'Neutral Bueno (NB)',
  'Caótico Bueno (CB)',
  'Legal Neutral (LN)',
  'Neutral (N)',
  'Caótico Neutral (CN)',
  'Legal Malvado (LM)',
  'Neutral Malvado (NM)',
  'Caótico Malvado (CM)',
];

export const STANDARD_LANGUAGES_2024: readonly string[] = [
  'Común',
  'Élfico',
  'Enano',
  'Lenguaje de señas común',
  'Dracónico',
  'Gigante',
  'Gnomo',
  'Goblin',
  'Mediano',
  'Orco',
  'Silvano',
  'Celestial',
  'Infernal',
  'Abisal',
  'Infracomún',
];

/* ==========================================================================
 * Especies: Oficiales básicas (2024) + Suplementos actualizados (2024)
 * + Otras clásicas y de terceros (cuaderno CampaignHelper en NotebookLM)
 * ========================================================================== */

export const SPECIES_CATEGORY_LABELS: Readonly<Record<SpeciesCategoryGroup, string>> = {
  official_2024: 'Oficiales básicas (2024)',
  supplements_2024: 'Suplementos actualizados (2024)',
  classic_and_third_party: 'Otras clásicas y de terceros',
};

export const SPECIES_COMPENDIUM: readonly SpeciesTemplate[] = [
  // ---- 1. Oficiales básicas (2024) — 10 ----
  {
    id: 'aasimar',
    name: 'Aasimar',
    sourceLabel: 'Manual del Jugador 2024',
    categoryGroup: 'official_2024',
    creatureType: 'humanoid',
    allowedSizes: ['Medium', 'Small'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    traits: [
      { name: 'Manos curativas', description: 'Curas un número de d4 igual a tu bonificador por competencia.' },
      { name: 'Portador de luz', description: 'Conoces el truco Luz (aptitud: Carisma).' },
      { name: 'Resistencia celestial', description: 'Resistencia al daño necrótico y radiante.' },
      { name: 'Visión en la oscuridad', description: 'Hasta 18 m (60 pies).' },
      { name: 'Revelación celestial (Nv. 3)', description: 'Alas celestiales, Fulgor interior o Mortaja necrótica.' },
    ],
  },
  {
    id: 'dragonborn',
    name: 'Dracónido',
    sourceLabel: 'Manual del Jugador 2024',
    categoryGroup: 'official_2024',
    creatureType: 'humanoid',
    allowedSizes: ['Medium'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    lineages: ['Rojo (Fuego)', 'Azul (Relámpago)', 'Blanco (Frío)', 'Negro (Ácido)', 'Verde (Veneno)', 'Dorado (Fuego)', 'Plateado (Frío)', 'Bronce (Relámpago)', 'Cobre (Ácido)', 'Latón (Fuego)'],
    traits: [
      { name: 'Ataque de aliento', description: 'Cono 4,5 m o línea 9×1,5 m (1d10 a 4d10 según nivel).' },
      { name: 'Resistencia al daño', description: 'Según tu linaje dracónico.' },
      { name: 'Visión en la oscuridad', description: 'Hasta 18 m (60 pies).' },
      { name: 'Vuelo dracónico (Nv. 5)', description: 'Alas espectrales durante 10 min.' },
    ],
  },
  {
    id: 'elf',
    name: 'Elfo',
    sourceLabel: 'Manual del Jugador 2024',
    categoryGroup: 'official_2024',
    creatureType: 'humanoid',
    allowedSizes: ['Medium'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 1,
    lineages: ['Alto Elfo', 'Drow / Elfo oscuro (oscuridad 36 m)', 'Elfo de los bosques (velocidad 35 pies)'],
    traits: [
      { name: 'Linaje élfico', description: 'Conjuros a niveles 1, 3 y 5 (Int/Sab/Car).' },
      { name: 'Linaje feérico', description: 'Ventaja en salvaciones contra Hechizado.' },
      { name: 'Sentidos agudos', description: 'Competencia en Percepción, Perspicacia o Supervivencia.' },
      { name: 'Trance', description: 'Descanso largo en 4 horas de meditación consciente.' },
    ],
  },
  {
    id: 'dwarf',
    name: 'Enano',
    sourceLabel: 'Manual del Jugador 2024',
    categoryGroup: 'official_2024',
    creatureType: 'humanoid',
    allowedSizes: ['Medium'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 1,
    extraSkillChoices: 0,
    traits: [
      { name: 'Aguante enano', description: 'Tus PG máximos aumentan en +1 por cada nivel.' },
      { name: 'Resistencia enana', description: 'Resistencia a veneno y ventaja contra Envenenado.' },
      { name: 'Afinidad con la piedra', description: 'Sentir vibraciones 18 m durante 10 min (BC veces/descanso largo).' },
      { name: 'Visión en la oscuridad', description: 'Hasta 36 m (120 pies).' },
    ],
  },
  {
    id: 'gnome',
    name: 'Gnomo',
    sourceLabel: 'Manual del Jugador 2024',
    categoryGroup: 'official_2024',
    creatureType: 'humanoid',
    allowedSizes: ['Small'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    lineages: ['Gnomo de las rocas', 'Gnomo de los bosques'],
    traits: [
      { name: 'Astucia gnoma', description: 'Ventaja en salvaciones de INT, SAB y CAR.' },
      { name: 'Linaje gnomo', description: 'Rocas (Prestidigitación, Reparar y artilugios) o Bosques (Ilusión menor y Hablar con animales).' },
      { name: 'Visión en la oscuridad', description: 'Hasta 18 m (60 pies).' },
    ],
  },
  {
    id: 'goliath',
    name: 'Goliat',
    sourceLabel: 'Manual del Jugador 2024',
    categoryGroup: 'official_2024',
    creatureType: 'humanoid',
    allowedSizes: ['Medium'],
    speed: 35,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    powerfulBuild: true,
    lineages: ['Nubes', 'Fuego', 'Escarcha', 'Colina', 'Piedra', 'Tormenta'],
    traits: [
      { name: 'Constitución poderosa', description: 'Ventaja al escapar de Agarrado y capacidad de carga de tamaño mayor (30 × FUE lb).' },
      { name: 'Linaje gigante', description: 'Poder elemental según ascendencia.' },
      { name: 'Forma grande (Nv. 5)', description: 'Cambia a tamaño Grande 10 min, ventaja en FUE y +3 m velocidad.' },
    ],
  },
  {
    id: 'human',
    name: 'Humano',
    sourceLabel: 'Manual del Jugador 2024',
    categoryGroup: 'official_2024',
    creatureType: 'humanoid',
    allowedSizes: ['Medium', 'Small'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 1,
    grantsHeroicInspirationOnLongRest: true,
    traits: [
      { name: 'Diestro', description: 'Competencia en 1 habilidad a elección.' },
      { name: 'Ingenioso', description: 'Obtienes Inspiración Heroica tras finalizar un descanso largo.' },
      { name: 'Versátil', description: 'Obtienes 1 dote de origen adicional (recomendado: Habilidoso).' },
    ],
  },
  {
    id: 'halfling',
    name: 'Mediano',
    sourceLabel: 'Manual del Jugador 2024',
    categoryGroup: 'official_2024',
    creatureType: 'humanoid',
    allowedSizes: ['Small'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    traits: [
      { name: 'Fortuna', description: 'Al sacar un 1 en un d20 puedes repetir la tirada.' },
      { name: 'Valiente', description: 'Ventaja en salvaciones contra Asustado.' },
      { name: 'Agilidad de mediano', description: 'Atraviesas espacios de criaturas mayores.' },
      { name: 'Sigiloso por naturaleza', description: 'Puedes esconderte tras criaturas mayores.' },
    ],
  },
  {
    id: 'orc',
    name: 'Orco',
    sourceLabel: 'Manual del Jugador 2024',
    categoryGroup: 'official_2024',
    creatureType: 'humanoid',
    allowedSizes: ['Medium'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    traits: [
      { name: 'Aguante incansable', description: 'Al caer a 0 PG sin morir vuelves a 1 PG (1/descanso largo).' },
      { name: 'Descarga de adrenalina', description: 'Correr como acción adicional y ganar PG temporales = BC.' },
      { name: 'Visión en la oscuridad', description: 'Hasta 36 m (120 pies).' },
    ],
  },
  {
    id: 'tiefling',
    name: 'Tiefling',
    sourceLabel: 'Manual del Jugador 2024',
    categoryGroup: 'official_2024',
    creatureType: 'humanoid',
    allowedSizes: ['Medium', 'Small'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    lineages: ['Abisal (Veneno)', 'Ctónico (Necrótico)', 'Infernal (Fuego)'],
    traits: [
      { name: 'Legado infernal', description: 'Resistencia elemental y conjuros a niveles 1, 3 y 5.' },
      { name: 'Presencia sobrenatural', description: 'Conoces el truco Taumaturgia.' },
      { name: 'Visión en la oscuridad', description: 'Hasta 18 m (60 pies).' },
    ],
  },

  // ---- 2. Suplementos actualizados (2024) — 12 ----
  {
    id: 'warforged',
    name: 'Warforged (Forjado)',
    sourceLabel: 'Eberron: Forge of the Artificer (2024)',
    categoryGroup: 'supplements_2024',
    creatureType: 'construct',
    allowedSizes: ['Medium'],
    speed: 30,
    acBonus: 1,
    hpPerLevelBonus: 0,
    extraSkillChoices: 1,
    lineages: [
      'Diseño 2024 (Forge of the Artificer)',
      'Diseño Clásico (Rising from the Last War)',
    ],
    traits: [
      { name: 'Tipo: Constructo', description: 'Eres un Constructo de tamaño Mediano (inmune a conjuros que solo afectan a humanoides como Inmovilizar persona).' },
      { name: 'Construct Resilience', description: 'Resistencia al daño de veneno y ventaja en salvaciones para evitar o poner fin a Envenenado.' },
      { name: 'Integrated Protection (+1 CA)', description: 'Ganas +1 a la CA. La armadura que lleves no puede retirarse contra tu voluntad mientras vivas.' },
      { name: "Sentry's Rest", description: 'No necesitas dormir y la magia no puede dormirte. Descanso largo en 6 horas inactivo pero consciente.' },
      { name: 'Specialized Design', description: 'Ganas competencia en 1 habilidad y 1 herramienta a tu elección.' },
      { name: 'Tireless', description: 'No ganas niveles de Cansancio por deshidratación, desnutrición o asfixia.' },
    ],
  },
  {
    id: 'changeling',
    name: 'Changeling (Cambiaformas)',
    sourceLabel: 'Eberron: Forge of the Artificer (2024)',
    categoryGroup: 'supplements_2024',
    creatureType: 'fey',
    allowedSizes: ['Medium', 'Small'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 2,
    traits: [
      { name: 'Changeling Instincts', description: 'Competencia en 2 habilidades a elegir entre Engaño, Perspicacia, Intimidación, Interpretación o Persuasión.' },
      { name: 'Shape-Shifter', description: 'Acción para cambiar apariencia, voz, altura, peso y tamaño (Mediano/Pequeño). Ventaja en pruebas de Carisma mientras estás transformado.' },
    ],
  },
  {
    id: 'kalashtar',
    name: 'Kalashtar (Kalashtar)',
    sourceLabel: 'Eberron: Forge of the Artificer (2024)',
    categoryGroup: 'supplements_2024',
    creatureType: 'aberration',
    allowedSizes: ['Medium'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 1,
    traits: [
      { name: 'Dual Mind', description: 'Ventaja en tiradas de salvación de Sabiduría y Carisma.' },
      { name: 'Mental Discipline', description: 'Resistencia al daño psíquico.' },
      { name: 'Mind Link', description: 'Telepatía de 10 × tu nivel en pies; puedes permitir que el interlocutor responda telepáticamente durante 1 hora.' },
      { name: 'Severed from Dreams', description: 'No puedes ser objetivo del conjuro Dream y ganas 1 competencia en habilidad intercambiable tras descanso largo.' },
    ],
  },
  {
    id: 'shifter',
    name: 'Shifter (Cambiante)',
    sourceLabel: 'Eberron: Forge of the Artificer (2024)',
    categoryGroup: 'supplements_2024',
    creatureType: 'humanoid',
    allowedSizes: ['Medium', 'Small'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 1,
    lineages: [
      'Beasthide (Piel de bestia: +1d6 PG temp y +1 CA)',
      'Longtooth (Colmillo largo: mordisco 1d6+FUE)',
      'Swiftstride (Paso veloz: +10 pies velocidad)',
      'Wildhunt (Caza salvaje: ventaja SAB y niega ventaja enemiga)',
    ],
    traits: [
      { name: 'Bestial Instincts', description: 'Competencia en 1 habilidad a elegir entre Acrobacias, Atletismo, Intimidación o Supervivencia.' },
      { name: 'Darkvision', description: 'Visión en la oscuridad de 18 m (60 pies).' },
      { name: 'Shifting', description: 'Acción adicional (BC veces/DL, 1 min): ganas 2 × BC PG temporales y los beneficios de tu linaje bestial.' },
    ],
  },
  {
    id: 'khoravar',
    name: 'Khoravar (Khoravar / Semielfo de Eberron)',
    sourceLabel: 'Eberron: Forge of the Artificer (2024)',
    categoryGroup: 'supplements_2024',
    creatureType: 'humanoid',
    allowedSizes: ['Medium', 'Small'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 1,
    traits: [
      { name: 'Darkvision', description: 'Visión en la oscuridad de 18 m (60 pies).' },
      { name: 'Fey Ancestry', description: 'Ventaja en salvaciones contra Hechizado.' },
      { name: 'Fey Gift', description: 'Conoces el truco Friends (intercambiable tras descanso largo por otro truco de Clérigo, Druida o Mago; INT/SAB/CAR).' },
      { name: 'Lethargy Resilience', description: 'Convierte un fallo de salvación contra Inconsciente en éxito (se recarga en 1d4 descansos largos).' },
      { name: 'Skill Versatility', description: 'Competencia en 1 habilidad o herramienta intercambiable tras un descanso largo.' },
    ],
  },
  {
    id: 'dhampir',
    name: 'Dhampir (Dampiro)',
    sourceLabel: "Astarion's Book of Hungers / Ravenloft (2024)",
    categoryGroup: 'supplements_2024',
    creatureType: 'humanoid',
    allowedSizes: ['Medium', 'Small'],
    speed: 35,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    traits: [
      { name: 'Darkvision', description: 'Visión en la oscuridad de 18 m (60 pies).' },
      { name: 'Spider Climb', description: 'Velocidad trepando de 35 pies; desde Nv. 3 puedes moverte por paredes y techos con manos libres.' },
      { name: 'Trace of Undeath', description: 'Resistencia al daño necrótico.' },
      { name: 'Vampiric Bite', description: 'Ataque sin armas de 1d4 + CON perforante. Drain (cura PG) o Strengthen (bono a prueba/ataque), BC veces/DL.' },
    ],
  },
  {
    id: 'hexblood',
    name: 'Hexblood (Sangremaldita)',
    sourceLabel: 'Ravenloft: The Horrors Within (2024)',
    categoryGroup: 'supplements_2024',
    creatureType: 'fey',
    allowedSizes: ['Medium', 'Small'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    traits: [
      { name: 'Darkvision', description: 'Visión en la oscuridad de 18 m (60 pies).' },
      { name: 'Eerie Token', description: 'Crea un talismán mágico (10 millas): mensaje telepático de 25 palabras o visión remota 1 min (1/DL).' },
      { name: 'Hex Magic', description: 'Disguise Self y Hex siempre preparados (1 uso sin espacio cada uno/DL; aptitud: INT/SAB/CAR).' },
    ],
  },
  {
    id: 'reborn',
    name: 'Reborn (Renacido)',
    sourceLabel: 'Ravenloft: The Horrors Within (2024)',
    categoryGroup: 'supplements_2024',
    creatureType: 'humanoid',
    allowedSizes: ['Medium', 'Small'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 1,
    traits: [
      { name: 'Escaped Death', description: 'Ventaja en tiradas de salvación contra la muerte.' },
      { name: 'Everlasting', description: 'Sin cansancio por sed/hambre/asfixia; no duermes y terminas descanso largo en 4 h consciente.' },
      { name: 'Knowledge from a Past Life', description: 'Competencia en 1 habilidad y +1d6 a una prueba fallida (BC veces/DL).' },
      { name: 'Strange Endurance', description: 'Resistencia a 1 tipo de daño a elegir entre Frío, Necrótico o Veneno.' },
    ],
  },
  {
    id: 'faerie',
    name: 'Faerie (Hada)',
    sourceLabel: 'Lorwyn: First Light (2024)',
    categoryGroup: 'supplements_2024',
    creatureType: 'fey',
    allowedSizes: ['Small'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    armorRestriction: 'light_only',
    lineages: ['Lorwyn', 'Shadowmoor (Visión en la oscuridad 120 pies)'],
    traits: [
      { name: 'Fairy Magic', description: 'Druidcraft (Nv. 1), Faerie Fire (Nv. 3) y Enlarge/Reduce (Nv. 5), 1 uso/DL sin espacio (INT/SAB/CAR).' },
      { name: 'Flight', description: 'Velocidad de vuelo igual a caminar (no aplicable con armadura media o pesada).' },
    ],
  },
  {
    id: 'boggart',
    name: 'Boggart (Boggart)',
    sourceLabel: 'Lorwyn: First Light (2024)',
    categoryGroup: 'supplements_2024',
    creatureType: 'humanoid',
    allowedSizes: ['Small'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    traits: [
      { name: 'Goblinoid', description: 'También cuentas como goblinoide para prerrequisitos y efectos.' },
      { name: 'Darkvision', description: 'Visión en la oscuridad de 18 m (60 pies).' },
      { name: 'Fey Ancestry', description: 'Ventaja en salvaciones contra Hechizado.' },
      { name: 'Fury of the Small', description: '+BC de daño extra a criaturas más grandes que tú (1/turno; BC veces/DL).' },
      { name: 'Nimble Escape', description: 'Destrabarse o Esconderse como acción adicional.' },
    ],
  },
  {
    id: 'flamekin',
    name: 'Flamekin (Prole ígnea)',
    sourceLabel: 'Lorwyn: First Light (2024)',
    categoryGroup: 'supplements_2024',
    creatureType: 'humanoid',
    allowedSizes: ['Medium', 'Small'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    traits: [
      { name: 'Darkvision', description: 'Visión en la oscuridad de 18 m (60 pies).' },
      { name: 'Fire Resistance', description: 'Resistencia al daño de fuego.' },
      { name: 'Reach to the Blaze', description: 'Produce Flame (Nv. 1), Burning Hands (Nv. 3) y Flame Blade (Nv. 5), 1 uso/DL sin espacio (INT/SAB/CAR).' },
    ],
  },
  {
    id: 'rimekin',
    name: 'Rimekin (Prole gélida)',
    sourceLabel: 'Lorwyn: First Light (2024)',
    categoryGroup: 'supplements_2024',
    creatureType: 'humanoid',
    allowedSizes: ['Medium', 'Small'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    traits: [
      { name: 'Darkvision', description: 'Visión en la oscuridad.' },
      { name: 'Cold Resistance', description: 'Resistencia al daño de frío.' },
      { name: 'Cold Fire Magic', description: 'Ray of Frost (Nv. 1), Ice Knife (Nv. 3) y Flame Blade de daño de frío (Nv. 5).' },
    ],
  },

  // ---- 3. Otras clásicas y de terceros (las 7 solicitadas primero) ----
  {
    id: 'tabaxi',
    name: 'Tabaxi (Tabaxi)',
    sourceLabel: 'Monsters of the Multiverse / Volo · CampaignHelper',
    categoryGroup: 'classic_and_third_party',
    creatureType: 'humanoid',
    allowedSizes: ['Medium', 'Small'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    traits: [
      { name: 'Darkvision', description: 'Visión en la oscuridad.' },
      { name: "Cat's Claws", description: 'Velocidad trepando de 30 pies y garras naturales de 1d6 cortante.' },
      { name: "Cat's Talent", description: 'Competencia en Percepción y Sigilo.' },
      { name: 'Feline Agility', description: 'Duplica tu velocidad en un turno (se recarga al pasar un turno sin moverte).' },
    ],
  },
  {
    id: 'hill-dwarf',
    name: 'Hill Dwarf (Enano de las colinas)',
    sourceLabel: 'PHB 2014 · CampaignHelper',
    categoryGroup: 'classic_and_third_party',
    creatureType: 'humanoid',
    allowedSizes: ['Medium'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 1,
    extraSkillChoices: 0,
    traits: [
      { name: 'Dwarven Toughness', description: 'Tus PG máximos aumentan en +1 al nivel 1 y +1 adicional cada vez que subes de nivel.' },
      { name: 'Dwarven Resilience', description: 'Resistencia al daño de veneno y ventaja contra Envenenado.' },
      { name: 'Stonecunning', description: 'Afinidad ancestral con la piedra.' },
      { name: 'Darkvision', description: 'Visión en la oscuridad de 18 m (60 pies).' },
    ],
  },
  {
    id: 'kobold',
    name: 'Kobold (Kóbold)',
    sourceLabel: 'Monsters of the Multiverse · CampaignHelper',
    categoryGroup: 'classic_and_third_party',
    creatureType: 'humanoid',
    allowedSizes: ['Small'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    lineages: ['Artesanía (1 habilidad)', 'Desafío (ventaja vs Asustado)', 'Brujería dracónica (1 truco)'],
    traits: [
      { name: 'Draconic Cry', description: 'Acción adicional: tú y aliados tenéis ventaja en ataques contra enemigos a 3 m (BC veces/DL).' },
      { name: 'Kobold Legacy', description: 'Elige entre Artesanía, Desafío o Brujería dracónica.' },
      { name: 'Darkvision', description: 'Visión en la oscuridad de 18 m (60 pies).' },
    ],
  },
  {
    id: 'leonin',
    name: 'Leonin (Leonino)',
    sourceLabel: 'Mythic Odysseys of Theros · CampaignHelper',
    categoryGroup: 'classic_and_third_party',
    creatureType: 'humanoid',
    allowedSizes: ['Medium'],
    speed: 35,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 1,
    traits: [
      { name: 'Claws', description: 'Ataques desarmados de 1d6 cortante.' },
      { name: 'Daunting Roar', description: 'Acción adicional: enemigos a 3 m salvan SAB o quedan Asustados (1/descanso corto o largo).' },
      { name: "Hunter's Instincts", description: 'Competencia en Atletismo, Intimidación, Percepción o Supervivencia.' },
      { name: 'Darkvision', description: 'Visión en la oscuridad de 18 m (60 pies).' },
    ],
  },
  {
    id: 'half-orc',
    name: 'Half-orc (Semiorco)',
    sourceLabel: 'PHB 2014 · CampaignHelper',
    categoryGroup: 'classic_and_third_party',
    creatureType: 'humanoid',
    allowedSizes: ['Medium'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    traits: [
      { name: 'Relentless Endurance', description: 'Cuando caes a 0 PG sin morir puedes volver a 1 PG (1/descanso largo).' },
      { name: 'Savage Attacks', description: 'Al lograr un crítico cuerpo a cuerpo, tiras un dado de daño adicional del arma.' },
      { name: 'Menacing', description: 'Competencia en Intimidación.' },
      { name: 'Darkvision', description: 'Visión en la oscuridad de 18 m (60 pies).' },
    ],
  },
  {
    id: 'geppetin',
    name: 'Geppetin (Geppetin)',
    sourceLabel: "Valda's Spire of Secrets (Mage Hand Press)",
    categoryGroup: 'classic_and_third_party',
    creatureType: 'construct',
    allowedSizes: ['Small'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    lineages: [
      'Bisque (Porcelana: daño de arma mejorado en turno 1 y Carisma)',
      'Ragdoll (Muñeco de trapo)',
      'Marionette (Marioneta)',
    ],
    traits: [
      { name: 'Constructed Poppet', description: 'Especie muñeco/autómata de Valda\'s Spire of Secrets. La variante Bisque destaca en daño de primer turno y habilidades de Carisma.' },
      { name: "Toymaker's Craft", description: 'Consulta tu guía de mesa de Valda\'s Spire of Secrets para los rasgos detallados de la subraza elegida.' },
    ],
  },
  {
    id: 'near-human',
    name: 'Near-Human (Casi humano)',
    sourceLabel: "Valda's Spire of Secrets (Mage Hand Press)",
    categoryGroup: 'classic_and_third_party',
    creatureType: 'humanoid',
    allowedSizes: ['Medium', 'Small'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 1,
    lineages: ['Reptiloid', 'Stoneborn', 'Aquatic', 'Beastkin', 'Feyblooded'],
    traits: [
      { name: 'Extra Skill', description: 'Obtienes competencia en 1 habilidad adicional a tu elección.' },
      { name: 'Near-Human Heritage Feat', description: 'Elige una dote de linaje casi humano (ej. Reptiloid o Stoneborn de Valda\'s Spire of Secrets).' },
    ],
  },

  // ---- Otras especies clásicas adicionales (compatibilidad con fichas existentes) ----
  {
    id: 'half-elf',
    name: 'Semielfo',
    sourceLabel: 'Legado 5e (adaptado 2024)',
    categoryGroup: 'classic_and_third_party',
    creatureType: 'humanoid',
    allowedSizes: ['Medium'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 2,
    traits: [
      { name: 'Linaje feérico', description: 'Ventaja en salvaciones contra Hechizado y la magia no puede dormirte.' },
      { name: 'Versatilidad en habilidades', description: 'Ganas competencia en 2 habilidades a tu elección.' },
      { name: 'Visión en la oscuridad', description: 'Hasta 18 m (60 pies).' },
    ],
  },
  {
    id: 'tortle',
    name: 'Tortuga (Tortle)',
    sourceLabel: 'Monsters of the Multiverse',
    categoryGroup: 'classic_and_third_party',
    creatureType: 'humanoid',
    allowedSizes: ['Medium', 'Small'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 1,
    armorRestriction: 'none_allowed',
    unarmoredBaseAc: { base: 17, addDex: false },
    traits: [
      { name: 'Armadura natural (CA 17)', description: 'Tu caparazón fija tu CA base en 17 (no usas armaduras corporales ni DES, pero sí puedes usar escudo).' },
      { name: 'Defensa en el caparazón', description: 'Acción para retraerte: +4 CA y ventaja en salvaciones de FUE y CON.' },
      { name: 'Aguantar respiración', description: 'Hasta 1 hora bajo el agua.' },
    ],
  },
  {
    id: 'genasi',
    name: 'Genasi',
    sourceLabel: 'Monsters of the Multiverse',
    categoryGroup: 'classic_and_third_party',
    creatureType: 'humanoid',
    allowedSizes: ['Medium', 'Small'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    lineages: ['Aire (Relámpago, vel. 35 pies)', 'Tierra (Caminar por tierra difícil)', 'Fuego (Resistencia al fuego)', 'Agua (Resistencia al ácido y nadar)'],
    traits: [
      { name: 'Herencia elemental', description: 'Resistencia elemental y conjuros innatos a niveles 1, 3 y 5 según tu elemento.' },
      { name: 'Visión en la oscuridad', description: 'Hasta 18 m (60 pies).' },
    ],
  },
  {
    id: 'goblin',
    name: 'Goblin',
    sourceLabel: 'Monsters of the Multiverse',
    categoryGroup: 'classic_and_third_party',
    creatureType: 'fey',
    allowedSizes: ['Small'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    traits: [
      { name: 'Escape ágil', description: 'Puedes Destrabarte o Esconderte como acción adicional en cada turno.' },
      { name: 'Furia de los pequeños', description: 'Inflige +BC de daño extra a criaturas más grandes que tú (BC veces/DL).' },
      { name: 'Ancestro feérico', description: 'Ventaja en salvaciones contra Hechizado.' },
    ],
  },
  {
    id: 'hobgoblin',
    name: 'Hobgoblin',
    sourceLabel: 'Monsters of the Multiverse',
    categoryGroup: 'classic_and_third_party',
    creatureType: 'fey',
    allowedSizes: ['Medium'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    traits: [
      { name: 'Regalo feérico', description: 'Ayudar como acción adicional con efectos tácticos de Hospitalidad, Paso o Despecho.' },
      { name: 'Fortuna de la multitud', description: 'Suma +1 por aliado cercano (máx. +3) a un ataque o prueba fallida (BC veces/DL).' },
      { name: 'Visión en la oscuridad', description: 'Hasta 18 m (60 pies).' },
    ],
  },
  {
    id: 'bugbear',
    name: 'Osgo (Bugbear)',
    sourceLabel: 'Monsters of the Multiverse',
    categoryGroup: 'classic_and_third_party',
    creatureType: 'fey',
    allowedSizes: ['Medium'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    powerfulBuild: true,
    traits: [
      { name: 'Brazos largos', description: '+1,5 m de alcance en ataques cuerpo a cuerpo en tu turno.' },
      { name: 'Ataque sorpresa', description: '+2d6 de daño extra contra criaturas que aún no hayan actuado en el combate.' },
      { name: 'Constitución poderosa', description: 'Capacidad de carga de tamaño Grande (30 × FUE lb).' },
    ],
  },
  {
    id: 'firbolg',
    name: 'Firbolg',
    sourceLabel: 'Monsters of the Multiverse',
    categoryGroup: 'classic_and_third_party',
    creatureType: 'humanoid',
    allowedSizes: ['Medium'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    powerfulBuild: true,
    traits: [
      { name: 'Magia firbolg', description: 'Detectar magia y Disfrazarse (BC veces/descanso corto o largo).' },
      { name: 'Paso oculto', description: 'Acción adicional para volverte invisible hasta el inicio de tu siguiente turno.' },
      { name: 'Constitución poderosa', description: 'Capacidad de carga duplicada (30 × FUE lb).' },
    ],
  },
  {
    id: 'kenku',
    name: 'Kenku',
    sourceLabel: 'Monsters of the Multiverse',
    categoryGroup: 'classic_and_third_party',
    creatureType: 'humanoid',
    allowedSizes: ['Medium', 'Small'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 2,
    traits: [
      { name: 'Imitación', description: 'Imitas con precisión sonidos y voces que hayas oído.' },
      { name: 'Recuerdo kenku', description: 'Competencia en 2 habilidades y ventaja al usar dichas habilidades (BC veces/DL).' },
    ],
  },
  {
    id: 'aarakocra',
    name: 'Aarakocra',
    sourceLabel: 'Monsters of the Multiverse',
    categoryGroup: 'classic_and_third_party',
    creatureType: 'humanoid',
    allowedSizes: ['Medium'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    armorRestriction: 'light_only',
    traits: [
      { name: 'Vuelo (30 pies)', description: 'Velocidad de vuelo igual a tu velocidad al caminar (no puedes llevar armadura media ni pesada).' },
      { name: 'Garras', description: 'Ataques desarmados de 1d6 cortante.' },
      { name: 'Invocador del viento', description: 'Conoces Racha de viento (desde nivel 3).' },
    ],
  },
  {
    id: 'harengon',
    name: 'Harengon',
    sourceLabel: 'Monsters of the Multiverse',
    categoryGroup: 'classic_and_third_party',
    creatureType: 'humanoid',
    allowedSizes: ['Medium', 'Small'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    traits: [
      { name: 'Gatillo de liebre', description: 'Sumas tu bonificador por competencia a las tiradas de Iniciativa.' },
      { name: 'Salto de conejo', description: 'Acción adicional para saltar sin provocar ataques de oportunidad.' },
      { name: 'Sentidos leporinos', description: 'Competencia en Percepción.' },
    ],
  },
  {
    id: 'satyr',
    name: 'Sátiro (Satyr)',
    sourceLabel: 'Monsters of the Multiverse',
    categoryGroup: 'classic_and_third_party',
    creatureType: 'fey',
    allowedSizes: ['Medium'],
    speed: 35,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    traits: [
      { name: 'Resistencia mágica', description: 'Ventaja en tiradas de salvación contra conjuros.' },
      { name: 'Ariete', description: 'Ataques desarmados con cuernos de 1d6 contundente.' },
      { name: 'Saltos de alegría', description: 'Suma 1d8 pies a tus saltos de longitud y altura.' },
    ],
  },
  {
    id: 'minotaur',
    name: 'Minotauro',
    sourceLabel: 'Monsters of the Multiverse',
    categoryGroup: 'classic_and_third_party',
    creatureType: 'humanoid',
    allowedSizes: ['Medium'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    traits: [
      { name: 'Cuernos', description: 'Ataque desarmado de 1d6 perforante.' },
      { name: 'Cornada y Empellón', description: 'Ataque con cuernos tras Correr o empujón de 3 m como acción adicional.' },
      { name: 'Recuerdo laberíntico', description: 'Siempre sabes dónde está el norte y recuerdas caminos recorridos.' },
    ],
  },
  {
    id: 'centaur',
    name: 'Centauro',
    sourceLabel: 'Monsters of the Multiverse',
    categoryGroup: 'classic_and_third_party',
    creatureType: 'fey',
    allowedSizes: ['Medium'],
    speed: 40,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 1,
    powerfulBuild: true,
    traits: [
      { name: 'Carga y Pezuñas', description: 'Tras moverte 9 m en línea recta, un golpe de pezuñas adicional (1d6 contundente).' },
      { name: 'Complexión equina', description: 'Capacidad de carga de tamaño Grande (30 × FUE lb).' },
      { name: 'Afinidad natural', description: 'Competencia en Trato con animales, Medicina, Naturaleza o Supervivencia.' },
    ],
  },
  {
    id: 'lizardfolk',
    name: 'Hombre Lagarto (Lizardfolk)',
    sourceLabel: 'Monsters of the Multiverse',
    categoryGroup: 'classic_and_third_party',
    creatureType: 'humanoid',
    allowedSizes: ['Medium'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 2,
    unarmoredBaseAc: { base: 13, addDex: true },
    traits: [
      { name: 'Armadura natural (13 + DES)', description: 'Cuando no llevas armadura, tu CA base es 13 + mod. DES (puedes usar escudo).' },
      { name: 'Mandíbulas hambrientas', description: 'Mordisco 1d6 perforante que otorga PG temporales = BC (BC veces/DL).' },
      { name: 'Velocidad de nado', description: '30 pies y aguantar respiración 15 min.' },
    ],
  },
  {
    id: 'yuan-ti',
    name: 'Yuan-ti',
    sourceLabel: 'Monsters of the Multiverse',
    categoryGroup: 'classic_and_third_party',
    creatureType: 'humanoid',
    allowedSizes: ['Medium', 'Small'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    traits: [
      { name: 'Resistencia mágica', description: 'Ventaja en tiradas de salvación contra conjuros.' },
      { name: 'Resistencia al veneno', description: 'Resistencia al daño de veneno y ventaja contra Envenenado.' },
      { name: 'Sugestión serpentina', description: 'Rociada venenosa, Amistad animal con serpientes y Sugestión (Nv. 3).' },
    ],
  },
  {
    id: 'githyanki',
    name: 'Githyanki',
    sourceLabel: 'Monsters of the Multiverse',
    categoryGroup: 'classic_and_third_party',
    creatureType: 'humanoid',
    allowedSizes: ['Medium'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 1,
    traits: [
      { name: 'Conocimiento astral', description: 'Tras un descanso largo ganas competencia en 1 habilidad y 1 herramienta.' },
      { name: 'Psiónica githyanki', description: 'Mano de mago invisible, Salto (Nv. 3) y Paso brumoso (Nv. 5).' },
      { name: 'Resistencia psíquica', description: 'Resistencia al daño psíquico.' },
    ],
  },
  {
    id: 'githzerai',
    name: 'Githzerai',
    sourceLabel: 'Monsters of the Multiverse',
    categoryGroup: 'classic_and_third_party',
    creatureType: 'humanoid',
    allowedSizes: ['Medium'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    traits: [
      { name: 'Disciplina mental', description: 'Ventaja en salvaciones contra Hechizado y Asustado.' },
      { name: 'Psiónica githzerai', description: 'Mano de mago invisible, Escudo (Nv. 3) y Detectar pensamientos (Nv. 5).' },
      { name: 'Resistencia psíquica', description: 'Resistencia al daño psíquico.' },
    ],
  },
  {
    id: 'autognome',
    name: 'Autognomo',
    sourceLabel: 'Spelljammer',
    categoryGroup: 'classic_and_third_party',
    creatureType: 'construct',
    allowedSizes: ['Small'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    unarmoredBaseAc: { base: 13, addDex: true },
    traits: [
      { name: 'Carcasa blindada (13 + DES)', description: 'CA base 13 + mod. DES cuando no llevas armadura.' },
      { name: 'Construido para el éxito', description: 'Suma +1d4 a un ataque, prueba o salvación (BC veces/DL).' },
      { name: 'Naturaleza mecánica', description: 'Resistencia a veneno, inmune a enfermedades y reparable con Reparar.' },
    ],
  },
  {
    id: 'plasmoid',
    name: 'Plasmoide',
    sourceLabel: 'Spelljammer',
    categoryGroup: 'classic_and_third_party',
    creatureType: 'ooze',
    allowedSizes: ['Medium', 'Small'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    traits: [
      { name: 'Amorfo', description: 'Puedes pasar por huecos de 2,5 cm sin equipo y ventaja contra Agarrado.' },
      { name: 'Pseudópodo', description: 'Extiendes un apéndice hasta 3 m para manipular objetos ligeros.' },
      { name: 'Resistencia natural', description: 'Resistencia al daño de ácido y veneno.' },
    ],
  },
];

/* ==========================================================================
 * 16 Trasfondos oficiales del Manual del Jugador 2024
 * ========================================================================== */

export const BACKGROUNDS_2024_COMPENDIUM: readonly BackgroundTemplate[] = [
  {
    id: 'acolyte',
    name: 'Acólito',
    abilities: ['int', 'wis', 'cha'],
    originFeat: 'Iniciado en la magia (clérigo)',
    hpPerLevelBonus: 0,
    skills: ['insight', 'religion'],
    tool: 'Suministros de calígrafo',
    packageGold: 8,
    packageItems: ['Suministros de calígrafo', 'Libro de oraciones', 'Símbolo sagrado', 'Pergamino (10 hojas)', 'Túnica'],
  },
  {
    id: 'entertainer',
    name: 'Animador',
    abilities: ['str', 'dex', 'cha'],
    originFeat: 'Músico',
    hpPerLevelBonus: 0,
    skills: ['acrobatics', 'performance'],
    tool: 'Instrumento musical',
    packageGold: 11,
    packageItems: ['Instrumento musical', '2 disfraces', 'Espejo', 'Perfume', 'Ropas de viaje'],
  },
  {
    id: 'artisan',
    name: 'Artesano',
    abilities: ['str', 'dex', 'int'],
    originFeat: 'Fabricante',
    hpPerLevelBonus: 0,
    skills: ['investigation', 'persuasion'],
    tool: 'Herramientas de artesano',
    packageGold: 32,
    packageItems: ['Herramientas de artesano', '2 bolsas', 'Ropas de viaje'],
  },
  {
    id: 'farmer',
    name: 'Campesino',
    abilities: ['str', 'con', 'wis'],
    originFeat: 'Duro (+2 PG máx./nivel)',
    hpPerLevelBonus: 2,
    skills: ['nature', 'animalHandling'],
    tool: 'Herramientas de carpintero',
    packageGold: 30,
    packageItems: ['Hoz', 'Herramientas de carpintero', 'Útiles de sanador', 'Olla de hierro', 'Pala', 'Ropas de viaje'],
  },
  {
    id: 'charlatan',
    name: 'Charlatán',
    abilities: ['dex', 'con', 'cha'],
    originFeat: 'Habilidoso',
    hpPerLevelBonus: 0,
    skills: ['deception', 'sleightOfHand'],
    tool: 'Útiles para falsificar',
    packageGold: 15,
    packageItems: ['Útiles para falsificar', 'Disfraz', 'Ropas de calidad'],
  },
  {
    id: 'merchant',
    name: 'Comerciante',
    abilities: ['con', 'int', 'cha'],
    originFeat: 'Afortunado',
    hpPerLevelBonus: 0,
    skills: ['persuasion', 'animalHandling'],
    tool: 'Herramientas de navegante',
    packageGold: 22,
    packageItems: ['Herramientas de navegante', '2 bolsas', 'Ropas de viaje'],
  },
  {
    id: 'criminal',
    name: 'Criminal',
    abilities: ['dex', 'con', 'int'],
    originFeat: 'Alerta',
    hpPerLevelBonus: 0,
    skills: ['sleightOfHand', 'stealth'],
    tool: 'Herramientas de ladrón',
    packageGold: 16,
    packageItems: ['2 dagas', 'Herramientas de ladrón', '2 bolsas', 'Palanqueta', 'Ropas de viaje'],
  },
  {
    id: 'hermit',
    name: 'Ermitaño',
    abilities: ['con', 'wis', 'cha'],
    originFeat: 'Sanador',
    hpPerLevelBonus: 0,
    skills: ['medicine', 'religion'],
    tool: 'Útiles de herborista',
    packageGold: 16,
    packageItems: ['Bastón', 'Útiles de herborista', 'Aceite (3 frascos)', 'Lámpara', 'Libro de filosofía', 'Petate'],
  },
  {
    id: 'sage',
    name: 'Erudito',
    abilities: ['con', 'int', 'wis'],
    originFeat: 'Iniciado en la magia (mago)',
    hpPerLevelBonus: 0,
    skills: ['arcana', 'history'],
    tool: 'Suministros de calígrafo',
    packageGold: 8,
    packageItems: ['Bastón', 'Suministros de calígrafo', 'Libro de historia', 'Pergamino (3 hojas)', 'Túnica'],
  },
  {
    id: 'scribe',
    name: 'Escriba',
    abilities: ['dex', 'int', 'wis'],
    originFeat: 'Habilidoso',
    hpPerLevelBonus: 0,
    skills: ['investigation', 'perception'],
    tool: 'Suministros de calígrafo',
    packageGold: 23,
    packageItems: ['Suministros de calígrafo', 'Aceite (3 frascos)', 'Lámpara', 'Pergamino (12 hojas)', 'Ropas de calidad'],
  },
  {
    id: 'guard',
    name: 'Guardia',
    abilities: ['str', 'int', 'wis'],
    originFeat: 'Alerta',
    hpPerLevelBonus: 0,
    skills: ['athletics', 'perception'],
    tool: 'Juego (a elección)',
    packageGold: 12,
    packageItems: ['Lanza', 'Ballesta ligera', '20 virotes', 'Aljaba', 'Esposas', 'Linterna sorda'],
  },
  {
    id: 'guide',
    name: 'Guía',
    abilities: ['dex', 'con', 'wis'],
    originFeat: 'Iniciado en la magia (druida)',
    hpPerLevelBonus: 0,
    skills: ['stealth', 'survival'],
    tool: 'Herramientas de cartógrafo',
    packageGold: 3,
    packageItems: ['Arco corto', '20 flechas', 'Herramientas de cartógrafo', 'Petate', 'Tienda'],
  },
  {
    id: 'sailor',
    name: 'Marinero',
    abilities: ['str', 'dex', 'wis'],
    originFeat: 'Matón de taberna',
    hpPerLevelBonus: 0,
    skills: ['acrobatics', 'perception'],
    tool: 'Herramientas de navegante',
    packageGold: 20,
    packageItems: ['Daga', 'Herramientas de navegante', 'Cuerda', 'Ropas de viaje'],
  },
  {
    id: 'noble',
    name: 'Noble',
    abilities: ['str', 'int', 'cha'],
    originFeat: 'Habilidoso',
    hpPerLevelBonus: 0,
    skills: ['history', 'persuasion'],
    tool: 'Juego (a elección)',
    packageGold: 29,
    packageItems: ['Juego', 'Perfume', 'Ropas de calidad'],
  },
  {
    id: 'soldier',
    name: 'Soldado',
    abilities: ['str', 'dex', 'con'],
    originFeat: 'Atacante salvaje',
    hpPerLevelBonus: 0,
    skills: ['athletics', 'intimidation'],
    tool: 'Juego (a elección)',
    packageGold: 14,
    packageItems: ['Lanza', 'Arco corto', '20 flechas', 'Aljaba', 'Útiles de sanador', 'Ropas de viaje'],
  },
  {
    id: 'wayfarer',
    name: 'Vagabundo',
    abilities: ['dex', 'wis', 'cha'],
    originFeat: 'Afortunado',
    hpPerLevelBonus: 0,
    skills: ['insight', 'stealth'],
    tool: 'Herramientas de ladrón',
    packageGold: 16,
    packageItems: ['2 dagas', 'Herramientas de ladrón', '2 bolsas', 'Petate', 'Ropas de viaje'],
  },
];

/* ==========================================================================
 * Clases: 12 PHB 2024 + Blood Hunter + 15 Clases 3rd-Party (CampaignHelper)
 * ========================================================================== */

export const CLASSES_COMPENDIUM: readonly ClassTemplate[] = [
  // ---- 12 Clases oficiales PHB 2024 ----
  {
    id: 'barbarian',
    name: 'Bárbaro',
    source: 'phb2024',
    publisherLabel: 'Manual del Jugador 2024',
    summary: 'Guerrero feroz que canaliza su furia en batalla.',
    hitDie: 12,
    primaryAbilityText: 'Fuerza',
    recommendedArray: { str: 15, dex: 13, con: 14, int: 10, wis: 12, cha: 8 },
    savingThrows: ['str', 'con'],
    skillChoicesCount: 2,
    skillPool: ['animalHandling', 'athletics', 'intimidation', 'nature', 'perception', 'survival'],
    casterProgression: 'none',
    subclasses: ['Senda del Árbol del Mundo', 'Senda del berserker', 'Senda del corazón salvaje', 'Senda del fanático'],
    startingFeatures: [
      { name: 'Furia', description: 'Ventaja en pruebas/salvaciones de FUE, daño extra cuerpo a cuerpo y resistencia a contundente, cortante y perforante.' },
      { name: 'Defensa sin armadura', description: 'CA = 10 + DES + CON sin armadura.' },
      { name: 'Maestría con armas', description: 'Propiedades de maestría en armas cuerpo a cuerpo elegidas.' },
    ],
    armorTraining: 'Ligeras, medias y escudos',
    armorProficiencies: ['light', 'medium', 'shield'],
    weaponProficiencies: { simple: true, martial: true },
    startingGoldOption: 75,
  },
  {
    id: 'bard',
    name: 'Bardo',
    source: 'phb2024',
    publisherLabel: 'Manual del Jugador 2024',
    summary: 'Lanzador inspirador cuya música y palabras alteran la realidad.',
    hitDie: 8,
    primaryAbilityText: 'Carisma',
    recommendedArray: { str: 8, dex: 14, con: 12, int: 13, wis: 10, cha: 15 },
    savingThrows: ['dex', 'cha'],
    skillChoicesCount: 3,
    skillPool: ALL_SKILLS,
    casterProgression: 'full',
    defaultSpellcastingAbility: 'cha',
    subclasses: ['Colegio de la danza', 'Colegio del conocimiento', 'Colegio del glamour', 'Colegio del valor'],
    startingFeatures: [
      { name: 'Inspiración bárdica (d6)', description: 'Otorga un dado de bonificación a aliados como acción adicional.' },
      { name: 'Lanzamiento de conjuros', description: 'Lanzador completo basado en Carisma.' },
    ],
    armorTraining: 'Ligeras',
    armorProficiencies: ['light'],
    weaponProficiencies: { simple: true, martial: false },
    startingGoldOption: 90,
  },
  {
    id: 'warlock',
    name: 'Brujo',
    source: 'phb2024',
    publisherLabel: 'Manual del Jugador 2024',
    summary: 'Portador de magia de pacto otorgada por un patrón sobrenatural.',
    hitDie: 8,
    primaryAbilityText: 'Carisma',
    recommendedArray: { str: 8, dex: 14, con: 13, int: 12, wis: 10, cha: 15 },
    savingThrows: ['wis', 'cha'],
    skillChoicesCount: 2,
    skillPool: ['arcana', 'deception', 'history', 'intimidation', 'investigation', 'nature', 'religion'],
    casterProgression: 'pact',
    defaultSpellcastingAbility: 'cha',
    subclasses: ['Patrón celestial', 'Patrón feérico', 'Patrón infernal', 'Patrón primigenio'],
    startingFeatures: [
      { name: 'Magia del pacto', description: 'Espacios de conjuro de nivel máximo que se recuperan en descanso corto o largo.' },
      { name: 'Invocaciones sobrenaturales', description: 'Dones arcanos personalizables desde nivel 1.' },
    ],
    armorTraining: 'Ligeras',
    armorProficiencies: ['light'],
    weaponProficiencies: { simple: true, martial: false },
    startingGoldOption: 100,
  },
  {
    id: 'cleric',
    name: 'Clérigo',
    source: 'phb2024',
    publisherLabel: 'Manual del Jugador 2024',
    summary: 'Campeón sacerdotal que canaliza el poder divino.',
    hitDie: 8,
    primaryAbilityText: 'Sabiduría',
    recommendedArray: { str: 14, dex: 8, con: 13, int: 10, wis: 15, cha: 12 },
    savingThrows: ['wis', 'cha'],
    skillChoicesCount: 2,
    skillPool: ['history', 'insight', 'medicine', 'persuasion', 'religion'],
    casterProgression: 'full',
    defaultSpellcastingAbility: 'wis',
    subclasses: ['Dominio de la guerra', 'Dominio de la luz', 'Dominio de la vida', 'Dominio del engaño'],
    startingFeatures: [
      { name: 'Orden divina', description: 'Elige Protector (armadura pesada y armas marciales) o Taumaturgo (truco extra y +SAB a Arcano/Religión).' },
      { name: 'Lanzamiento de conjuros', description: 'Lanzador completo divino basado en Sabiduría.' },
    ],
    armorTraining: 'Ligeras, medias y escudos',
    armorProficiencies: ['light', 'medium', 'shield'],
    weaponProficiencies: { simple: true, martial: false },
    startingGoldOption: 110,
  },
  {
    id: 'druid',
    name: 'Druida',
    source: 'phb2024',
    publisherLabel: 'Manual del Jugador 2024',
    summary: 'Guardián de la naturaleza capaz de invocar tormentas y bestias.',
    hitDie: 8,
    primaryAbilityText: 'Sabiduría',
    recommendedArray: { str: 8, dex: 12, con: 14, int: 13, wis: 15, cha: 10 },
    savingThrows: ['int', 'wis'],
    skillChoicesCount: 2,
    skillPool: ['arcana', 'animalHandling', 'insight', 'medicine', 'nature', 'perception', 'religion', 'survival'],
    casterProgression: 'full',
    defaultSpellcastingAbility: 'wis',
    subclasses: ['Círculo de la luna', 'Círculo de la tierra', 'Círculo de las estrellas', 'Círculo del mar'],
    startingFeatures: [
      { name: 'Orden primigenia', description: 'Elige Guardián (armadura media y armas marciales) o Naturalista (truco extra y +SAB a Arcano/Naturaleza).' },
      { name: 'Druídico', description: 'Idioma secreto de los druidas.' },
    ],
    armorTraining: 'Ligeras y escudos',
    armorProficiencies: ['light', 'shield'],
    weaponProficiencies: { simple: true, martial: false },
    startingGoldOption: 50,
  },
  {
    id: 'ranger',
    name: 'Explorador',
    source: 'phb2024',
    publisherLabel: 'Manual del Jugador 2024',
    summary: 'Cazador errante que combina destreza marcial y magia natural.',
    hitDie: 10,
    primaryAbilityText: 'Destreza y Sabiduría',
    recommendedArray: { str: 12, dex: 15, con: 13, int: 8, wis: 14, cha: 10 },
    savingThrows: ['str', 'dex'],
    skillChoicesCount: 3,
    skillPool: ['animalHandling', 'athletics', 'insight', 'investigation', 'nature', 'perception', 'stealth', 'survival'],
    casterProgression: 'half',
    defaultSpellcastingAbility: 'wis',
    subclasses: ['Acechador en la penumbra', 'Cazador', 'Errante feérico', 'Señor de las bestias'],
    startingFeatures: [
      { name: 'Enemigo predilecto', description: 'Tienes Marca del cazador siempre preparada y usos gratuitos.' },
      { name: 'Maestría con armas', description: '2 armas con propiedades de maestría intercambiables tras descanso largo.' },
    ],
    armorTraining: 'Ligeras, medias y escudos',
    armorProficiencies: ['light', 'medium', 'shield'],
    weaponProficiencies: { simple: true, martial: true },
    startingGoldOption: 150,
  },
  {
    id: 'fighter',
    name: 'Guerrero',
    source: 'phb2024',
    publisherLabel: 'Manual del Jugador 2024',
    summary: 'Maestro táctico del acero, la armadura y el combate.',
    hitDie: 10,
    primaryAbilityText: 'Fuerza o Destreza',
    recommendedArray: { str: 15, dex: 13, con: 14, int: 10, wis: 12, cha: 8 },
    savingThrows: ['str', 'con'],
    skillChoicesCount: 2,
    skillPool: ['acrobatics', 'animalHandling', 'athletics', 'history', 'insight', 'intimidation', 'perception', 'survival'],
    casterProgression: 'none',
    subclasses: ['Caballero arcano', 'Campeón', 'Guerrero psiónico', 'Maestro del combate'],
    startingFeatures: [
      { name: 'Estilo de combate', description: 'Obtienes una dote de Estilo de combate.' },
      { name: 'Tomar aliento', description: 'Acción adicional para recuperar 1d10 + nivel PG.' },
      { name: 'Maestría con armas', description: '3 armas con propiedades de maestría.' },
    ],
    armorTraining: 'Todas las armaduras y escudos',
    armorProficiencies: ['light', 'medium', 'heavy', 'shield'],
    weaponProficiencies: { simple: true, martial: true },
    startingGoldOption: 155,
  },
  {
    id: 'sorcerer',
    name: 'Hechicero',
    source: 'phb2024',
    publisherLabel: 'Manual del Jugador 2024',
    summary: 'Lanzador con magia innata en su sangre o destino.',
    hitDie: 6,
    primaryAbilityText: 'Carisma',
    recommendedArray: { str: 8, dex: 13, con: 14, int: 10, wis: 12, cha: 15 },
    savingThrows: ['con', 'cha'],
    skillChoicesCount: 2,
    skillPool: ['arcana', 'deception', 'insight', 'intimidation', 'persuasion', 'religion'],
    casterProgression: 'full',
    defaultSpellcastingAbility: 'cha',
    subclasses: ['Hechicería aberrante', 'Hechicería de magia salvaje', 'Hechicería dracónica', 'Hechicería mecánica'],
    startingFeatures: [
      { name: 'Hechicería innata', description: 'Aumenta +1 la CD de tus conjuros y da ventaja en ataques de conjuro.' },
      { name: 'Lanzamiento de conjuros', description: 'Lanzador completo basado en Carisma.' },
    ],
    armorTraining: 'Ninguna',
    armorProficiencies: [],
    weaponProficiencies: { simple: true, martial: false },
    startingGoldOption: 50,
  },
  {
    id: 'wizard',
    name: 'Mago',
    source: 'phb2024',
    publisherLabel: 'Manual del Jugador 2024',
    summary: 'Erudito de lo arcano guiado por su libro de conjuros.',
    hitDie: 6,
    primaryAbilityText: 'Inteligencia',
    recommendedArray: { str: 8, dex: 12, con: 13, int: 15, wis: 14, cha: 10 },
    savingThrows: ['int', 'wis'],
    skillChoicesCount: 2,
    skillPool: ['arcana', 'history', 'insight', 'investigation', 'medicine', 'nature', 'religion'],
    casterProgression: 'full',
    defaultSpellcastingAbility: 'int',
    subclasses: ['Abjurador', 'Adivino', 'Evocador', 'Ilusionista'],
    startingFeatures: [
      { name: 'Libro de conjuros', description: 'Registra tus conjuros arcanos y rituales.' },
      { name: 'Recuperación arcana', description: 'Recupera espacios de conjuro tras un descanso corto (1/día).' },
      { name: 'Adepto en rituales', description: 'Lanza conjuros rituales directamente desde tu libro.' },
    ],
    armorTraining: 'Ninguna',
    armorProficiencies: [],
    weaponProficiencies: { simple: true, martial: false },
    startingGoldOption: 55,
  },
  {
    id: 'monk',
    name: 'Monje',
    source: 'phb2024',
    publisherLabel: 'Manual del Jugador 2024',
    summary: 'Artista marcial que domina el cuerpo y la concentración.',
    hitDie: 8,
    primaryAbilityText: 'Destreza y Sabiduría',
    recommendedArray: { str: 10, dex: 15, con: 13, int: 8, wis: 14, cha: 12 },
    savingThrows: ['str', 'dex'],
    skillChoicesCount: 2,
    skillPool: ['acrobatics', 'athletics', 'history', 'insight', 'religion', 'stealth'],
    casterProgression: 'none',
    subclasses: ['Guerrero de la mano abierta', 'Guerrero de la misericordia', 'Guerrero de la sombra', 'Guerrero de los elementos'],
    startingFeatures: [
      { name: 'Artes marciales (1d6)', description: 'Ataques desarmados con Destreza y golpe adicional.' },
      { name: 'Defensa sin armadura', description: 'CA = 10 + DES + SAB sin armadura ni escudo.' },
    ],
    armorTraining: 'Ninguna',
    armorProficiencies: [],
    weaponProficiencies: { simple: true, martial: false, martialLightOnly: true },
    startingGoldOption: 50,
  },
  {
    id: 'paladin',
    name: 'Paladín',
    source: 'phb2024',
    publisherLabel: 'Manual del Jugador 2024',
    summary: 'Caballero jurado que equilibra acero, curación y castigos divinos.',
    hitDie: 10,
    primaryAbilityText: 'Fuerza y Carisma',
    recommendedArray: { str: 15, dex: 10, con: 13, int: 8, wis: 12, cha: 14 },
    savingThrows: ['wis', 'cha'],
    skillChoicesCount: 2,
    skillPool: ['athletics', 'insight', 'intimidation', 'medicine', 'persuasion', 'religion'],
    casterProgression: 'half',
    defaultSpellcastingAbility: 'cha',
    subclasses: ['Juramento de entrega', 'Juramento de gloria', 'Juramento de los antiguos', 'Juramento de venganza'],
    startingFeatures: [
      { name: 'Imponer las manos', description: 'Reserva curativa igual a 5 × nivel de paladín.' },
      { name: 'Maestría con armas', description: '2 armas con propiedades de maestría.' },
    ],
    armorTraining: 'Todas las armaduras y escudos',
    armorProficiencies: ['light', 'medium', 'heavy', 'shield'],
    weaponProficiencies: { simple: true, martial: true },
    startingGoldOption: 150,
  },
  {
    id: 'rogue',
    name: 'Pícaro',
    source: 'phb2024',
    publisherLabel: 'Manual del Jugador 2024',
    summary: 'Especialista ágil en sigilo, pericia y ataques furtivos.',
    hitDie: 8,
    primaryAbilityText: 'Destreza',
    recommendedArray: { str: 8, dex: 15, con: 12, int: 14, wis: 13, cha: 10 },
    savingThrows: ['dex', 'int'],
    skillChoicesCount: 4,
    skillPool: ['acrobatics', 'athletics', 'deception', 'insight', 'intimidation', 'investigation', 'perception', 'performance', 'persuasion', 'sleightOfHand', 'stealth'],
    casterProgression: 'none',
    subclasses: ['Asesino', 'Embaucador arcano', 'Ladrón', 'Rebanaalmas'],
    startingFeatures: [
      { name: 'Ataque furtivo (1d6)', description: 'Daño adicional con ventaja o aliado cercano.' },
      { name: 'Pericia', description: 'Duplica tu bonificador por competencia en 2 habilidades.' },
      { name: 'Maestría con armas', description: '2 armas con propiedades de maestría.' },
    ],
    armorTraining: 'Ligeras',
    armorProficiencies: ['light'],
    weaponProficiencies: { simple: true, martial: false, martialLightOrFinesseOnly: true },
    startingGoldOption: 100,
  },

  // ---- 2. Expansión y pruebas (2024) — 2 ----
  {
    id: 'artificer',
    name: 'Artificer (Artífice)',
    source: 'expansion_2024',
    publisherLabel: 'Eberron: Forge of the Artificer (2024)',
    summary:
      'Maestro inventor que canaliza energía arcana a través de objetos mágicos, infusiones y herramientas.',
    hitDie: 8,
    primaryAbilityText: 'Inteligencia',
    recommendedArray: { str: 8, dex: 14, con: 13, int: 15, wis: 12, cha: 10 },
    savingThrows: ['con', 'int'],
    skillChoicesCount: 2,
    skillPool: ['arcana', 'history', 'investigation', 'medicine', 'nature', 'perception', 'sleightOfHand'],
    casterProgression: 'half',
    defaultSpellcastingAbility: 'int',
    subclasses: [
      'Alchemist (Alquimista)',
      'Armorer (Armero)',
      'Artillerist (Artillero)',
      'Battle Smith (Herrero de batalla)',
      'Cartographer (Cartógrafo)',
      'Reanimator (Reanimador)',
    ],
    startingFeatures: [
      {
        name: 'Spellcasting (INT)',
        description:
          'Lanzador de progresión media con trucos (2 en Nv. 1) y conjuros preparados desde nivel 1 usando Inteligencia.',
      },
      {
        name: "Tinker's Magic",
        description:
          'Conoces el truco Mending y puedes usar una acción de Magia con Tinker\'s Tools para fabricar un objeto mundano útil.',
      },
    ],
    armorTraining: 'Ligeras, medias y escudos',
    armorProficiencies: ['light', 'medium', 'shield'],
    weaponProficiencies: { simple: true, martial: false },
    startingGoldOption: 150,
  },
  {
    id: 'psion',
    name: 'Psion (Psiónico)',
    source: 'expansion_2024',
    publisherLabel: 'Unearthed Arcana 9 - Psion Update (2025 · D&D 2024)',
    summary:
      'Lanzador psiónico completo que canaliza telequinesis y telepatía mediante Psionic Energy Dice.',
    hitDie: 6,
    primaryAbilityText: 'Inteligencia',
    recommendedArray: { str: 8, dex: 13, con: 14, int: 15, wis: 12, cha: 10 },
    savingThrows: ['int', 'wis'],
    skillChoicesCount: 2,
    skillPool: ['arcana', 'insight', 'intimidation', 'investigation', 'medicine', 'perception', 'persuasion'],
    casterProgression: 'full',
    defaultSpellcastingAbility: 'int',
    subclasses: [
      'Metamorph (Metamorfo)',
      'Psykinetic (Psicoquinético)',
      'Telepath (Telépata)',
    ],
    startingFeatures: [
      {
        name: 'Psionic Power (4d6)',
        description:
          'Reserva de Psionic Energy Dice (4d6 en Nv. 1): permite Telekinetic Propel y Telepathic Connection (30 pies).',
      },
      {
        name: 'Psionic Spellcasting',
        description:
          'Lanzador completo basado en Inteligencia sin componentes Verbales ni Materiales sin coste.',
      },
      {
        name: 'Subtle Telekinesis',
        description:
          'Conoces Mage Hand sin componentes somáticos y puedes hacer que la mano espectral sea invisible.',
      },
    ],
    armorTraining: 'Ninguna',
    armorProficiencies: [],
    weaponProficiencies: { simple: true, martial: false },
    startingGoldOption: 55,
  },

  // ---- 3. No oficiales y de terceros destacadas — 4 ----
  {
    id: 'blood-hunter',
    name: 'Blood Hunter (Cazador de sangre)',
    source: 'partnered_blood_hunter',
    publisherLabel: 'Matt Mercer · Critical Role (5e / 2024)',
    summary:
      'Cazador marcial que sacrifica sus propios PG con Hemocraft para activar ritos elementales y maldiciones de sangre.',
    hitDie: 10,
    primaryAbilityText: 'FUE/DES + INT o SAB (Hemocraft)',
    recommendedArray: { str: 10, dex: 15, con: 14, int: 13, wis: 12, cha: 8 },
    savingThrows: ['dex', 'int'],
    skillChoicesCount: 3,
    skillPool: ['acrobatics', 'arcana', 'athletics', 'history', 'insight', 'investigation', 'religion', 'survival'],
    casterProgression: 'none',
    defaultSpellcastingAbility: 'int',
    subclasses: [
      'Order of the Ghostslayer',
      'Order of the Lycan',
      'Order of the Mutant',
      'Order of the Profane Soul',
    ],
    startingFeatures: [
      {
        name: "Hunter's Bane",
        description:
          'Ventaja en Supervivencia para rastrear y en INT para recordar información sobre feéricos, infernales y muertos vivientes.',
      },
      {
        name: 'Blood Maledict',
        description:
          'Maldiciones de sangre (amplificables recibiendo tu dado de Hemocraft como daño necrótico).',
      },
      {
        name: 'Crimson Rite (Nv. 2)',
        description:
          'Imbuye un arma con daño elemental (Flame, Frozen o Storm) pagando tu dado de Hemocraft en PG.',
      },
      {
        name: 'Adaptación D&D 2024',
        description:
          'Incluye Weapon Mastery en 2 armas (como el Explorador), dotes de Fighting Style 2024 y opción de 150 po iniciales.',
      },
    ],
    armorTraining: 'Ligeras, medias y escudos',
    armorProficiencies: ['light', 'medium', 'shield'],
    weaponProficiencies: { simple: true, martial: true },
    startingGoldOption: 150,
    homebrewNote:
      'Contenido asociado/homebrew de Critical Role. Permite elegir INT o SAB como aptitud de Hemocraft (errata 2022).',
  },
  {
    id: 'illrigger',
    name: 'Illrigger (Illrigger)',
    source: 'featured_third_party',
    publisherLabel: 'MCDM Productions · D&D Beyond 2024',
    summary:
      'Caballero infernal táctico que marca enemigos con sellos mágicos (Baleful Interdict) y domina la primera línea.',
    hitDie: 10,
    primaryAbilityText: 'Fuerza/Destreza y Carisma',
    recommendedArray: { str: 15, dex: 10, con: 14, int: 8, wis: 12, cha: 13 },
    savingThrows: ['con', 'cha'],
    skillChoicesCount: 2,
    skillPool: ['athletics', 'deception', 'insight', 'intimidation', 'persuasion', 'religion'],
    casterProgression: 'none',
    defaultSpellcastingAbility: 'cha',
    subclasses: [
      'Architect of Ruin (Asmodeus)',
      'Hellspeaker (Moloch)',
      'Painkiller (Dispater)',
      'Sanguine Knight (Sutekh)',
      'Shadowmaster (Belial)',
    ],
    startingFeatures: [
      {
        name: 'Baleful Interdict',
        description:
          '3 sellos en Nv. 1 (escalando hasta 7 en Nv. 20); al quemarlos infligen 1d6 de daño de fuego o necrótico.',
      },
      {
        name: 'Forked Tongue',
        description:
          'Conoces Infernal y 2 idiomas adicionales intercambiables tras descanso largo.',
      },
    ],
    armorTraining: 'Ligeras, medias y escudos',
    armorProficiencies: ['light', 'medium', 'shield'],
    weaponProficiencies: { simple: true, martial: true },
    startingGoldOption: 150,
    homebrewNote: 'Clase destacada de terceros (MCDM). Regla sugerida: no multiclasear con otro homebrew.',
  },
  {
    id: 'pugilist',
    name: 'Pugilist (Pugilista)',
    source: 'featured_third_party',
    publisherLabel: 'Benjamin Huffman · Sterling Vermin / D&D Beyond 2024',
    summary:
      'Luchador callejero basado en Fuerza y Constitución (Moxie), maestro del combate sin armas y presas.',
    hitDie: 8,
    primaryAbilityText: 'Fuerza y Constitución',
    recommendedArray: { str: 15, dex: 12, con: 14, int: 8, wis: 10, cha: 13 },
    savingThrows: ['str', 'con'],
    skillChoicesCount: 2,
    skillPool: ['acrobatics', 'athletics', 'deception', 'intimidation', 'perception', 'sleightOfHand', 'stealth'],
    casterProgression: 'none',
    subclasses: ['Dog & Hound', 'Hand of Dread', 'Piss and Vinegar', 'Squared Circle', 'Street Saint', 'Sweet Science'],
    startingFeatures: [
      {
        name: 'Fisticuffs',
        description:
          'Mejora tus ataques desarmados, permite golpe adicional como acción adicional y añade maestría Sap a armas improvisadas.',
      },
      {
        name: 'Iron Chin',
        description:
          'Sin armadura o con armadura ligera, puedes calcular tu CA usando tu modificador de Constitución en lugar de Destreza.',
      },
    ],
    armorTraining: 'Ligeras',
    armorProficiencies: ['light'],
    weaponProficiencies: { simple: true, martial: false },
    startingGoldOption: 60,
    homebrewNote: 'Clase destacada de terceros (Sterling Vermin). Regla sugerida: no multiclasear con otro homebrew.',
  },
  {
    id: 'gunslinger',
    name: 'Gunslinger (Pistolero)',
    source: 'featured_third_party',
    publisherLabel: "Mage Hand Press · Valda's Spire of Secrets (2024)",
    summary:
      'Especialista en armas de fuego a distancia con Quick Draw, Weapon Mastery y estilos de combate adaptados.',
    hitDie: 8,
    primaryAbilityText: 'Destreza y Constitución',
    recommendedArray: { str: 8, dex: 15, con: 13, int: 12, wis: 14, cha: 10 },
    savingThrows: ['dex', 'cha'],
    skillChoicesCount: 2,
    skillPool: ['acrobatics', 'athletics', 'intimidation', 'perception', 'sleightOfHand', 'stealth'],
    casterProgression: 'none',
    subclasses: [
      'Deadeye',
      'Gun Tank',
      'Gun-ko Master',
      'High Roller',
      'Musketeer',
      'Pistolero',
      'Spellslinger',
      'Trick Shot',
      'White Hat',
    ],
    startingFeatures: [
      {
        name: 'Fighting Style (a distancia)',
        description:
          'Permite aplicar estilos de combate a armas a distancia y de fuego.',
      },
      {
        name: 'Quick Draw',
        description:
          'Desenfundas con velocidad letal y obtienes ventaja táctica en la iniciativa.',
      },
      {
        name: 'Weapon Mastery',
        description:
          'Domina propiedades de maestría con tus armas de fuego preferidas.',
      },
    ],
    armorTraining: 'Ligeras',
    armorProficiencies: ['light'],
    weaponProficiencies: { simple: true, martial: true, modernFirearms: true },
    startingGoldOption: 125,
    homebrewNote: 'Clase destacada de terceros (Mage Hand Press). Confirma la disponibilidad de armas de fuego con el DM.',
  },

  // ---- 4. Otras clases de terceros — 21 (en orden alfabético) ----
  {
    id: 'accursed',
    name: 'Accursed (Maldito)',
    source: 'third_party',
    publisherLabel: 'Ross Leiser · Outlandish Adventure',
    summary: 'Debilitador que convierte sus propias maldiciones en arma.',
    hitDie: 8,
    primaryAbilityText: 'Constitución y Carisma',
    recommendedArray: { str: 10, dex: 13, con: 15, int: 8, wis: 12, cha: 14 },
    savingThrows: ['con', 'cha'],
    skillChoicesCount: 2,
    skillPool: ['arcana', 'deception', 'intimidation', 'medicine', 'religion', 'stealth'],
    casterProgression: 'half',
    defaultSpellcastingAbility: 'cha',
    subclasses: ['Misfortune', 'Lycan', 'Vampire', 'Curse of the Armament'],
    startingFeatures: [
      { name: 'Maldición Portada', description: 'Asume desventajas controladas para extender efectos debilitantes.' },
    ],
    armorTraining: 'Ligeras y medias',
    armorProficiencies: ['light', 'medium'],
    weaponProficiencies: { simple: true, martial: true },
    startingGoldOption: 75,
    homebrewNote: 'Clase 3rd-party. Regla sugerida del cuaderno: no multiclasear con otro homebrew.',
  },
  {
    id: 'alchemist',
    name: 'Alchemist (Alquimista)',
    source: 'third_party',
    publisherLabel: 'Taron Pounds / Mage Hand Press',
    summary: 'Artificiero/blaster modular centrado en bombas y fórmulas alquímicas.',
    hitDie: 6,
    primaryAbilityText: 'Inteligencia y Destreza',
    recommendedArray: { str: 8, dex: 14, con: 13, int: 15, wis: 12, cha: 10 },
    savingThrows: ['dex', 'int'],
    skillChoicesCount: 3,
    skillPool: ['arcana', 'history', 'investigation', 'medicine', 'nature', 'sleightOfHand'],
    casterProgression: 'none',
    defaultSpellcastingAbility: 'int',
    subclasses: ['Fórmula a elección'],
    startingFeatures: [
      { name: 'Fórmulas Alquímicas', description: 'Crea bombas elementales y pociones tácticas en combate.' },
    ],
    armorTraining: 'Ligeras',
    armorProficiencies: ['light'],
    weaponProficiencies: { simple: true, martial: false },
    startingGoldOption: 100,
    homebrewNote: 'Clase 3rd-party. Regla sugerida: no multiclasear con otro homebrew.',
  },
  {
    id: 'bender',
    name: 'Bender (Manipulador elemental)',
    source: 'third_party',
    publisherLabel: 'Loot Tavern Press',
    summary: 'Manipulador elemental inspirado en artes marciales y afinidades.',
    hitDie: 8,
    primaryAbilityText: 'Destreza y Sabiduría',
    recommendedArray: { str: 8, dex: 14, con: 13, int: 10, wis: 15, cha: 12 },
    savingThrows: ['dex', 'wis'],
    skillChoicesCount: 2,
    skillPool: ['acrobatics', 'athletics', 'insight', 'nature', 'perception', 'religion'],
    casterProgression: 'half',
    defaultSpellcastingAbility: 'wis',
    subclasses: ['Ferocity Discipline', 'Fortification Discipline', 'Fusion Discipline', 'Invigoration Discipline'],
    startingFeatures: [
      { name: 'Disciplina Elemental', description: 'Combos elementales y magia media de control.' },
    ],
    armorTraining: 'Ninguna',
    armorProficiencies: [],
    weaponProficiencies: { simple: true, martial: false },
    startingGoldOption: 50,
    homebrewNote: 'Clase 3rd-party. Regla sugerida: no multiclasear con otro homebrew.',
  },
  {
    id: 'craftsman',
    name: 'Craftsman (Artesano)',
    source: 'third_party',
    publisherLabel: 'Mike Holik · Mage Hand Press',
    summary: 'Clase marcial ingeniera altamente modular especializada en equipo maestro y fabricación exótica.',
    hitDie: 10,
    primaryAbilityText: 'Fuerza/Destreza e Inteligencia',
    recommendedArray: { str: 14, dex: 12, con: 13, int: 15, wis: 10, cha: 8 },
    savingThrows: ['con', 'int'],
    skillChoicesCount: 2,
    skillPool: ['arcana', 'athletics', 'history', 'investigation', 'perception', 'sleightOfHand'],
    casterProgression: 'none',
    subclasses: ['Gremio de artesanía (ver guía de mesa)'],
    startingFeatures: [
      { name: 'Masterwork Equipment & Exotic Crafting', description: 'Diseña, mejora y modifica armas y armaduras con propiedades tácticas especiales.' },
    ],
    armorTraining: 'Todas las armaduras y escudos',
    armorProficiencies: ['light', 'medium', 'heavy', 'shield'],
    weaponProficiencies: { simple: true, martial: true, modernFirearms: true },
    startingGoldOption: 150,
    homebrewNote: 'Clase 3rd-party (Flutes Loot / Mage Hand Press). Ficha resumen: confirma rasgos exactos con el DM.',
  },
  {
    id: 'dancer',
    name: 'Dancer (Bailarín)',
    source: 'third_party',
    publisherLabel: 'Taron Pounds · Indestructoboy Designs',
    summary: 'Soporte marcial puro inspirado en Fire Emblem: cede acciones a aliados y usa dance flares.',
    hitDie: 8,
    primaryAbilityText: 'Destreza y Carisma',
    recommendedArray: { str: 8, dex: 15, con: 13, int: 10, wis: 12, cha: 14 },
    savingThrows: ['dex', 'cha'],
    skillChoicesCount: 3,
    skillPool: ['acrobatics', 'deception', 'insight', 'perception', 'performance', 'persuasion'],
    casterProgression: 'none',
    subclasses: ['Estilo de danza (ver guía de mesa)'],
    startingFeatures: [
      { name: 'Inspiring Dance & Dance Flares', description: 'Energiza a aliados cediendo acciones y aplica mejoras o debilitamientos en combate.' },
    ],
    armorTraining: 'Ligeras',
    armorProficiencies: ['light'],
    weaponProficiencies: { simple: true, martial: false, martialLightOrFinesseOnly: true },
    startingGoldOption: 80,
    homebrewNote: 'Clase 3rd-party (Flutes Loot / Indestructoboy). Ficha resumen: confirma rasgos exactos con el DM.',
  },
  {
    id: 'elementalist',
    name: 'Elementalist (Elementalista)',
    source: 'third_party',
    publisherLabel: 'Ross Leiser · Outlandish Adventure Productions',
    summary: 'Semilanzador artista marcial / gish elemental de estilo striker y blaster.',
    hitDie: 8,
    primaryAbilityText: 'Destreza/Fuerza y Sabiduría',
    recommendedArray: { str: 10, dex: 15, con: 13, int: 8, wis: 14, cha: 12 },
    savingThrows: ['dex', 'wis'],
    skillChoicesCount: 2,
    skillPool: ['acrobatics', 'arcana', 'athletics', 'nature', 'perception', 'survival'],
    casterProgression: 'half',
    defaultSpellcastingAbility: 'wis',
    subclasses: ['Afinidad elemental (ver guía de mesa)'],
    startingFeatures: [
      { name: 'Elemental Weaving', description: 'Combina combate marcial ágil con canalización mágica elemental de progresión media.' },
    ],
    armorTraining: 'Ligeras',
    armorProficiencies: ['light'],
    weaponProficiencies: { simple: true, martial: true },
    startingGoldOption: 75,
    homebrewNote: 'Clase 3rd-party (Flutes Loot / Ross Leiser). Ficha resumen: confirma rasgos exactos con el DM.',
  },
  {
    id: 'investigator',
    name: 'Investigator (Investigador)',
    source: 'third_party',
    publisherLabel: 'Mike Holik · Mage Hand Press',
    summary: 'Experto ocultista/exorcista con rasgos marciales y lanzamiento exclusivo por rituales.',
    hitDie: 8,
    primaryAbilityText: 'Inteligencia y Destreza',
    recommendedArray: { str: 8, dex: 14, con: 13, int: 15, wis: 12, cha: 10 },
    savingThrows: ['dex', 'int'],
    skillChoicesCount: 3,
    skillPool: ['arcana', 'deception', 'history', 'insight', 'investigation', 'medicine', 'perception', 'religion'],
    casterProgression: 'none',
    defaultSpellcastingAbility: 'int',
    subclasses: ['Especialización ocultista (ver guía de mesa)'],
    startingFeatures: [
      { name: 'Rushed Incantation (Ritual Casting)', description: 'Lanza conjuros exclusivamente como rituales, con acceso acelerado al repertorio ocultista.' },
      { name: 'Occult Expertise', description: 'Bonificadores de investigación y combate contra horrores sobrenaturales.' },
    ],
    armorTraining: 'Ligeras y medias',
    armorProficiencies: ['light', 'medium'],
    weaponProficiencies: { simple: true, martial: true },
    startingGoldOption: 100,
    homebrewNote: 'Clase 3rd-party (Flutes Loot / Mage Hand Press). Ficha resumen: confirma rasgos exactos con el DM.',
  },
  {
    id: 'kindred',
    name: 'Kindred (Estirpe)',
    source: 'third_party',
    publisherLabel: 'Ghostfire Gaming (2024)',
    summary: 'Vampiro oculto que gestiona puntos de sangre y disciplinas de clan.',
    hitDie: 10,
    primaryAbilityText: 'Fuerza/Destreza y Carisma',
    recommendedArray: { str: 14, dex: 13, con: 12, int: 10, wis: 8, cha: 15 },
    savingThrows: ['con', 'cha'],
    skillChoicesCount: 2,
    skillPool: ['deception', 'insight', 'intimidation', 'persuasion', 'stealth'],
    casterProgression: 'none',
    subclasses: ['Brujah', 'Gangrel', 'Lasombra', 'Nosferatu', 'Toreador', 'Ventrue'],
    startingFeatures: [
      { name: 'Puntos de Sangre', description: 'Curación y poderes sobrenaturales al alimentarse mediante agarres.' },
    ],
    armorTraining: 'Ligeras y medias',
    armorProficiencies: ['light', 'medium'],
    weaponProficiencies: { simple: true, martial: true },
    startingGoldOption: 100,
    homebrewNote: 'Clase 3rd-party adaptada a D&D 2024. Regla sugerida: no multiclasear con otro homebrew.',
  },
  {
    id: 'lingering-soul',
    name: 'Lingering Soul (Alma persistente)',
    source: 'third_party',
    publisherLabel: 'Matt Mercer · Critical Role',
    summary: 'Espíritu persistente para seguir jugando con un personaje caído.',
    hitDie: 6,
    primaryAbilityText: 'Destreza y Sabiduría',
    recommendedArray: { str: 8, dex: 15, con: 12, int: 10, wis: 14, cha: 13 },
    savingThrows: ['dex', 'wis'],
    skillChoicesCount: 2,
    skillPool: ['arcana', 'history', 'insight', 'perception', 'religion', 'stealth'],
    casterProgression: 'none',
    subclasses: ['Calling of the Poltergeist', 'Calling of the Wraith', 'Calling of the Spirit Guardian'],
    startingFeatures: [
      { name: 'Forma Espectral', description: 'Excelente en exploración y posesión, pero frágil y sin interacción física normal.' },
    ],
    armorTraining: 'Ninguna',
    armorProficiencies: [],
    weaponProficiencies: { simple: false, martial: false },
    startingGoldOption: 0,
    homebrewNote: 'Clase 3rd-party diseñada para personajes fallecidos con aprobación del DM.',
  },
  {
    id: 'magus',
    name: 'Magus (Magus)',
    source: 'third_party',
    publisherLabel: 'Benjamin Huffman · Sterling Vermin (5e / 2024)',
    summary: 'Espadachín arcano híbrido que canaliza hechizos directamente con su arma.',
    hitDie: 8,
    primaryAbilityText: 'Fuerza/Destreza e Inteligencia',
    recommendedArray: { str: 13, dex: 14, con: 12, int: 15, wis: 10, cha: 8 },
    savingThrows: ['con', 'int'],
    skillChoicesCount: 2,
    skillPool: ['acrobatics', 'arcana', 'athletics', 'history', 'investigation', 'perception'],
    casterProgression: 'half',
    defaultSpellcastingAbility: 'int',
    subclasses: ['Arcane Order', "Heaven's Guard", 'Knights Stygian', 'Shadow Court', 'Sidereal Cabal', 'Sylvan Circle'],
    startingFeatures: [
      { name: 'Combate Arcano', description: 'Gish híbrido con lista de conjuros definida por su subclase.' },
    ],
    armorTraining: 'Ligeras y medias',
    armorProficiencies: ['light', 'medium'],
    weaponProficiencies: { simple: true, martial: true },
    startingGoldOption: 100,
    homebrewNote: 'Clase 3rd-party. Regla sugerida: no multiclasear con otro homebrew.',
  },
  {
    id: 'merchant',
    name: 'Merchant (Mercader)',
    source: 'third_party',
    publisherLabel: 'Taron Pounds · Indestructoboy Designs',
    summary: 'Lanzador de soporte basado en Carisma que provee objetos mundanos bajo demanda.',
    hitDie: 8,
    primaryAbilityText: 'Carisma',
    recommendedArray: { str: 8, dex: 13, con: 12, int: 14, wis: 10, cha: 15 },
    savingThrows: ['wis', 'cha'],
    skillChoicesCount: 3,
    skillPool: ['deception', 'history', 'insight', 'investigation', 'perception', 'persuasion', 'sleightOfHand'],
    casterProgression: 'half',
    defaultSpellcastingAbility: 'cha',
    subclasses: ['Gremio mercantil (ver guía de mesa)'],
    startingFeatures: [
      { name: 'Portable Storefront', description: 'Acceso rápido a suministros y objetos mundanos en cualquier momento de la aventura.' },
      { name: 'Mercantile Magic', description: 'Magia de utilidad y apoyo social basada en Carisma.' },
    ],
    armorTraining: 'Ligeras',
    armorProficiencies: ['light'],
    weaponProficiencies: { simple: true, martial: false },
    startingGoldOption: 120,
    homebrewNote: 'Clase 3rd-party (Flutes Loot / Indestructoboy). Ficha resumen: confirma rasgos exactos con el DM.',
  },
  {
    id: 'monster-hunter',
    name: 'Monster Hunter (Cazador de monstruos)',
    source: 'third_party',
    publisherLabel: 'Ghostfire Gaming',
    summary: 'Cazador marcial experto en estudiar, rastrear y abatir monstruos.',
    hitDie: 10,
    primaryAbilityText: 'Fuerza o Destreza',
    recommendedArray: { str: 14, dex: 15, con: 13, int: 12, wis: 10, cha: 8 },
    savingThrows: ['str', 'dex'],
    skillChoicesCount: 3,
    skillPool: ['arcana', 'athletics', 'investigation', 'medicine', 'nature', 'perception', 'survival'],
    casterProgression: 'none',
    subclasses: ['Carver Guild', 'Devourer Guild', 'Occultist Guild', 'Trapper Guild'],
    startingFeatures: [
      { name: 'Gremio de Cazadores', description: 'Ventajas marciales contra tipos de criatura seleccionados.' },
    ],
    armorTraining: 'Ligeras, medias y escudos',
    armorProficiencies: ['light', 'medium', 'shield'],
    weaponProficiencies: { simple: true, martial: true },
    startingGoldOption: 125,
    homebrewNote: 'Clase 3rd-party. Regla sugerida: no multiclasear con otro homebrew.',
  },
  {
    id: 'odic',
    name: 'Odic (Ódico)',
    source: 'third_party',
    publisherLabel: 'Ross Leiser · Outlandish Adventure Productions',
    summary: 'Lanzador basado en Constitución que utiliza sus propios Puntos de Golpe como recurso mágico.',
    hitDie: 10,
    primaryAbilityText: 'Constitución',
    recommendedArray: { str: 10, dex: 12, con: 15, int: 8, wis: 14, cha: 13 },
    savingThrows: ['con', 'wis'],
    skillChoicesCount: 2,
    skillPool: ['arcana', 'athletics', 'insight', 'intimidation', 'medicine', 'religion'],
    casterProgression: 'full',
    defaultSpellcastingAbility: 'con',
    subclasses: ['Senda ódica (ver guía de mesa)'],
    startingFeatures: [
      { name: 'Vitality Spellcasting', description: 'Canaliza tu propia vitalidad (PG) y Constitución para lanzar conjuros de apoyo o curación.' },
    ],
    armorTraining: 'Ligeras y medias',
    armorProficiencies: ['light', 'medium'],
    weaponProficiencies: { simple: true, martial: false },
    startingGoldOption: 75,
    homebrewNote: 'Clase 3rd-party (Flutes Loot / Ross Leiser). Ficha resumen: confirma rasgos exactos con el DM.',
  },
  {
    id: 'runekeeper',
    name: 'Runekeeper (Guardián de runas)',
    source: 'third_party',
    publisherLabel: 'Taron Pounds · Indestructoboy Designs',
    summary: 'Clase completa dedicada a la magia rúnica e inscripciones arcanas.',
    hitDie: 8,
    primaryAbilityText: 'Inteligencia',
    recommendedArray: { str: 12, dex: 10, con: 14, int: 15, wis: 13, cha: 8 },
    savingThrows: ['con', 'int'],
    skillChoicesCount: 2,
    skillPool: ['arcana', 'history', 'insight', 'investigation', 'perception', 'religion'],
    casterProgression: 'full',
    defaultSpellcastingAbility: 'int',
    subclasses: ['Tradición rúnica (ver guía de mesa)'],
    startingFeatures: [
      { name: 'Runic Inscriptions', description: 'Inscribe runas de poder mágico en equipo, aliados o el entorno para activar efectos arcanos.' },
    ],
    armorTraining: 'Ligeras y medias',
    armorProficiencies: ['light', 'medium'],
    weaponProficiencies: { simple: true, martial: false },
    startingGoldOption: 90,
    homebrewNote: 'Clase 3rd-party (Flutes Loot / DMs Guild). Ficha resumen: confirma rasgos exactos con el DM.',
  },
  {
    id: 'scholar',
    name: 'Scholar (Erudito)',
    source: 'third_party',
    publisherLabel: 'Benjamin Huffman · Sterling Vermin',
    summary: 'Experto marcial no mágico de apoyo táctico basado en Inteligencia.',
    hitDie: 8,
    primaryAbilityText: 'Inteligencia',
    recommendedArray: { str: 8, dex: 14, con: 12, int: 15, wis: 13, cha: 10 },
    savingThrows: ['int', 'wis'],
    skillChoicesCount: 4,
    skillPool: ALL_SKILLS,
    casterProgression: 'none',
    subclasses: ['Especialización a elección'],
    startingFeatures: [
      { name: 'Mente Táctica', description: 'Apoyo fiable mediante reacciones y conocimientos eruditos.' },
    ],
    armorTraining: 'Ligeras',
    armorProficiencies: ['light'],
    weaponProficiencies: { simple: true, martial: false },
    startingGoldOption: 90,
    homebrewNote: 'Clase 3rd-party. Regla sugerida: no multiclasear con otro homebrew.',
  },
  {
    id: 'sculptor',
    name: 'Sculptor (Escultor)',
    source: 'third_party',
    publisherLabel: 'Ross Leiser · Outlandish Adventure',
    summary: 'Spellsword/gish inventivo que manifiesta un arma moldeada mágica adaptable.',
    hitDie: 8,
    primaryAbilityText: 'Inteligencia y Fuerza/Destreza',
    recommendedArray: { str: 12, dex: 14, con: 13, int: 15, wis: 10, cha: 8 },
    savingThrows: ['con', 'int'],
    skillChoicesCount: 2,
    skillPool: ['acrobatics', 'arcana', 'athletics', 'history', 'investigation', 'perception'],
    casterProgression: 'half',
    defaultSpellcastingAbility: 'int',
    subclasses: ['Molde arcano (ver guía de mesa)'],
    startingFeatures: [
      { name: 'Shaped Weapon', description: 'Manifiesta y moldea mágicamente armas u objetos adaptados a cada situación.' },
    ],
    armorTraining: 'Ligeras y medias',
    armorProficiencies: ['light', 'medium'],
    weaponProficiencies: { simple: true, martial: true },
    startingGoldOption: 100,
    homebrewNote: 'Clase 3rd-party (Flutes Loot / Ross Leiser). Ficha resumen: confirma rasgos exactos con el DM.',
  },
  {
    id: 'shaman',
    name: 'Shaman (Chamán)',
    source: 'third_party',
    publisherLabel: 'Ross Leiser · Outlandish Adventure',
    summary: 'Lanzador espiritual modular centrado en rituales y tótems.',
    hitDie: 8,
    primaryAbilityText: 'Sabiduría',
    recommendedArray: { str: 8, dex: 12, con: 14, int: 13, wis: 15, cha: 10 },
    savingThrows: ['wis', 'cha'],
    skillChoicesCount: 2,
    skillPool: ['arcana', 'insight', 'medicine', 'nature', 'perception', 'religion', 'survival'],
    casterProgression: 'full',
    defaultSpellcastingAbility: 'wis',
    subclasses: ['Senda Totémica a elección'],
    startingFeatures: [
      { name: 'Magia de Tótems y Rituales', description: 'Lanzamiento ritual modular y apoyo espiritual.' },
    ],
    armorTraining: 'Ligeras y escudos',
    armorProficiencies: ['light', 'shield'],
    weaponProficiencies: { simple: true, martial: false },
    startingGoldOption: 65,
    homebrewNote: 'Clase 3rd-party. Regla sugerida: no multiclasear con otro homebrew.',
  },
  {
    id: 'talent',
    name: 'Talent (Talento)',
    source: 'third_party',
    publisherLabel: 'MCDM Productions',
    summary: 'Psiónico innato que controla múltiples concentraciones con riesgo de strain.',
    hitDie: 6,
    primaryAbilityText: 'Inteligencia o Sabiduría',
    recommendedArray: { str: 8, dex: 13, con: 14, int: 15, wis: 12, cha: 10 },
    savingThrows: ['int', 'wis'],
    skillChoicesCount: 2,
    skillPool: ['arcana', 'history', 'insight', 'investigation', 'perception', 'persuasion'],
    casterProgression: 'full',
    defaultSpellcastingAbility: 'int',
    subclasses: ['Chronopath', 'Metamorph', 'Pyrokinetic', 'Resopath', 'Telekinetic', 'Telepath', 'Maverick'],
    startingFeatures: [
      { name: 'Poderes Psiónicos', description: 'Sistema de manifestación con desgaste (strain) en vez de espacios clásicos.' },
    ],
    armorTraining: 'Ninguna',
    armorProficiencies: [],
    weaponProficiencies: { simple: true, martial: false },
    startingGoldOption: 50,
    homebrewNote: 'Clase 3rd-party. Regla sugerida: no multiclasear con otro homebrew.',
  },
  {
    id: 'tamer',
    name: 'Tamer (Domador)',
    source: 'third_party',
    publisherLabel: 'Loot Tavern Press',
    summary: 'Domador de criaturas que potencia y comanda compañeros en batalla.',
    hitDie: 8,
    primaryAbilityText: 'Sabiduría y Constitución',
    recommendedArray: { str: 10, dex: 13, con: 14, int: 8, wis: 15, cha: 12 },
    savingThrows: ['con', 'wis'],
    skillChoicesCount: 3,
    skillPool: ['animalHandling', 'insight', 'medicine', 'nature', 'perception', 'survival'],
    casterProgression: 'half',
    defaultSpellcastingAbility: 'wis',
    subclasses: ['Infuser', 'Leader', 'Necromancer', 'Sensei', 'Splicer', 'Swarmkeeper'],
    startingFeatures: [
      { name: 'Compañero Vinculado', description: 'Captura, mejora y comanda monstruos con conjuros de apoyo.' },
    ],
    armorTraining: 'Ligeras y medias',
    armorProficiencies: ['light', 'medium'],
    weaponProficiencies: { simple: true, martial: false },
    startingGoldOption: 80,
    homebrewNote: 'Clase 3rd-party. Regla sugerida: no multiclasear con otro homebrew.',
  },
  {
    id: 'tarrochi',
    name: 'Tarrochi (Tarrochi)',
    source: 'third_party',
    publisherLabel: 'Alex Tanner',
    summary: 'Lanzador arcano cuya magia depende de robar una mano de 52 cartas de póker.',
    hitDie: 8,
    primaryAbilityText: 'Carisma / Inteligencia',
    recommendedArray: { str: 8, dex: 14, con: 12, int: 13, wis: 10, cha: 15 },
    savingThrows: ['dex', 'cha'],
    skillChoicesCount: 2,
    skillPool: ['arcana', 'deception', 'insight', 'perception', 'performance', 'sleightOfHand'],
    casterProgression: 'full',
    defaultSpellcastingAbility: 'cha',
    subclasses: ['Baraja a elección (ver guía de mesa)'],
    startingFeatures: [
      { name: 'Card Draw Spellcasting', description: 'Robas cartas de una baraja estándar de 52 naipes para determinar qué conjuros puedes lanzar.' },
    ],
    armorTraining: 'Ligeras',
    armorProficiencies: ['light'],
    weaponProficiencies: { simple: true, martial: false },
    startingGoldOption: 90,
    homebrewNote: 'Clase 3rd-party (Flutes Loot / Weird West). Ficha resumen: confirma rasgos exactos con el DM.',
  },
  {
    id: 'vanguard',
    name: 'Vanguard (Vanguardia)',
    source: 'third_party',
    publisherLabel: 'Taron Pounds · Indestructoboy Designs',
    summary: 'Tanque controlador de primera línea (peel tank) portador de escudo torre.',
    hitDie: 12,
    primaryAbilityText: 'Fuerza y Constitución',
    recommendedArray: { str: 15, dex: 10, con: 14, int: 8, wis: 13, cha: 12 },
    savingThrows: ['str', 'con'],
    skillChoicesCount: 2,
    skillPool: ['athletics', 'insight', 'intimidation', 'medicine', 'perception', 'persuasion'],
    casterProgression: 'none',
    subclasses: ['Doctrina defensiva (ver guía de mesa)'],
    startingFeatures: [
      { name: 'Towershield Bulwark & Peel Control', description: 'Protege a los aliados con un escudo torre, control de masas y gran resistencia física.' },
    ],
    armorTraining: 'Todas las armaduras y escudos',
    armorProficiencies: ['light', 'medium', 'heavy', 'shield'],
    weaponProficiencies: { simple: true, martial: true },
    startingGoldOption: 150,
    homebrewNote: 'Clase 3rd-party (Flutes Loot / Indestructoboy). Ficha resumen: confirma rasgos exactos con el DM.',
  },
];

/* ==========================================================================
 * Catálogo oficial de Armas (PHB 2024 + Armas de fuego DMG 2024)
 * ========================================================================== */

export const WEAPONS_COMPENDIUM: readonly WeaponTemplate[] = [
  // ---- Cuerpo a cuerpo sencillas (10) ----
  { id: 'quarterstaff', name: 'Bastón', category: 'simple_melee', damageDice: '1d6', damageType: 'contundente', properties: ['Versátil (1d8)'], mastery: 'Derribar', weightLb: 4, weightKg: 2, priceLabel: '2 PP', isHeavy: false, isLight: false, isFinesse: false, isRanged: false },
  { id: 'dagger', name: 'Daga', category: 'simple_melee', damageDice: '1d4', damageType: 'perforante', properties: ['Arrojadiza (6/18 m)', 'Ligera', 'Sutil'], mastery: 'Mellar', weightLb: 1, weightKg: 0.5, priceLabel: '2 PO', isHeavy: false, isLight: true, isFinesse: true, isRanged: false },
  { id: 'club', name: 'Garrote', category: 'simple_melee', damageDice: '1d4', damageType: 'contundente', properties: ['Ligera'], mastery: 'Ralentizar', weightLb: 2, weightKg: 1, priceLabel: '1 PP', isHeavy: false, isLight: true, isFinesse: false, isRanged: false },
  { id: 'greatclub', name: 'Garrote grande', category: 'simple_melee', damageDice: '1d8', damageType: 'contundente', properties: ['A dos manos'], mastery: 'Empujar', weightLb: 10, weightKg: 5, priceLabel: '2 PP', isHeavy: false, isLight: false, isFinesse: false, isRanged: false },
  { id: 'handaxe', name: 'Hacha de mano', category: 'simple_melee', damageDice: '1d6', damageType: 'cortante', properties: ['Arrojadiza (6/18 m)', 'Ligera'], mastery: 'Molestar', weightLb: 2, weightKg: 1, priceLabel: '5 PO', isHeavy: false, isLight: true, isFinesse: false, isRanged: false },
  { id: 'sickle', name: 'Hoz', category: 'simple_melee', damageDice: '1d4', damageType: 'cortante', properties: ['Ligera'], mastery: 'Mellar', weightLb: 2, weightKg: 1, priceLabel: '1 PO', isHeavy: false, isLight: true, isFinesse: false, isRanged: false },
  { id: 'javelin', name: 'Jabalina', category: 'simple_melee', damageDice: '1d6', damageType: 'perforante', properties: ['Arrojadiza (9/36 m)'], mastery: 'Ralentizar', weightLb: 2, weightKg: 1, priceLabel: '5 PP', isHeavy: false, isLight: false, isFinesse: false, isRanged: false },
  { id: 'spear', name: 'Lanza', category: 'simple_melee', damageDice: '1d6', damageType: 'perforante', properties: ['Arrojadiza (6/18 m)', 'Versátil (1d8)'], mastery: 'Debilitar', weightLb: 3, weightKg: 1.5, priceLabel: '1 PO', isHeavy: false, isLight: false, isFinesse: false, isRanged: false },
  { id: 'light-hammer', name: 'Martillo ligero', category: 'simple_melee', damageDice: '1d4', damageType: 'contundente', properties: ['Arrojadizo (6/18 m)', 'Ligera'], mastery: 'Mellar', weightLb: 2, weightKg: 1, priceLabel: '2 PO', isHeavy: false, isLight: true, isFinesse: false, isRanged: false },
  { id: 'mace', name: 'Maza', category: 'simple_melee', damageDice: '1d6', damageType: 'contundente', properties: [], mastery: 'Debilitar', weightLb: 4, weightKg: 2, priceLabel: '5 PO', isHeavy: false, isLight: false, isFinesse: false, isRanged: false },

  // ---- A distancia sencillas (4) ----
  { id: 'shortbow', name: 'Arco corto', category: 'simple_ranged', damageDice: '1d6', damageType: 'perforante', properties: ['A dos manos', 'Munición (24/96 m; flecha)'], mastery: 'Molestar', weightLb: 2, weightKg: 1, priceLabel: '25 PO', isHeavy: false, isLight: false, isFinesse: false, isRanged: true },
  { id: 'light-crossbow', name: 'Ballesta ligera', category: 'simple_ranged', damageDice: '1d8', damageType: 'perforante', properties: ['A dos manos', 'Munición (24/96 m; virote)', 'Recarga'], mastery: 'Ralentizar', weightLb: 5, weightKg: 2.5, priceLabel: '25 PO', isHeavy: false, isLight: false, isFinesse: false, isRanged: true },
  { id: 'dart', name: 'Dardo', category: 'simple_ranged', damageDice: '1d4', damageType: 'perforante', properties: ['Arrojadizo (6/18 m)', 'Sutil'], mastery: 'Molestar', weightLb: 0.25, weightKg: 0.125, priceLabel: '5 PC', isHeavy: false, isLight: false, isFinesse: true, isRanged: true },
  { id: 'sling', name: 'Honda', category: 'simple_ranged', damageDice: '1d4', damageType: 'contundente', properties: ['Munición (9/36 m; proyectil)'], mastery: 'Ralentizar', weightLb: 0, weightKg: 0, priceLabel: '1 PP', isHeavy: false, isLight: false, isFinesse: false, isRanged: true },

  // ---- Cuerpo a cuerpo marciales (18) ----
  { id: 'halberd', name: 'Alabarda', category: 'martial_melee', damageDice: '1d10', damageType: 'cortante', properties: ['A dos manos', 'Gran alcance', 'Pesada'], mastery: 'Hender', weightLb: 6, weightKg: 3, priceLabel: '20 PO', isHeavy: true, isLight: false, isFinesse: false, isRanged: false },
  { id: 'scimitar', name: 'Cimitarra', category: 'martial_melee', damageDice: '1d6', damageType: 'cortante', properties: ['Ligera', 'Sutil'], mastery: 'Mellar', weightLb: 3, weightKg: 1.5, priceLabel: '25 PO', isHeavy: false, isLight: true, isFinesse: true, isRanged: false },
  { id: 'shortsword', name: 'Espada corta', category: 'martial_melee', damageDice: '1d6', damageType: 'perforante', properties: ['Ligera', 'Sutil'], mastery: 'Molestar', weightLb: 2, weightKg: 1, priceLabel: '10 PO', isHeavy: false, isLight: true, isFinesse: true, isRanged: false },
  { id: 'longsword', name: 'Espada larga', category: 'martial_melee', damageDice: '1d8', damageType: 'cortante', properties: ['Versátil (1d10)'], mastery: 'Debilitar', weightLb: 3, weightKg: 1.5, priceLabel: '15 PO', isHeavy: false, isLight: false, isFinesse: false, isRanged: false },
  { id: 'greatsword', name: 'Espadón', category: 'martial_melee', damageDice: '2d6', damageType: 'cortante', properties: ['A dos manos', 'Pesada'], mastery: 'Rozar', weightLb: 6, weightKg: 3, priceLabel: '50 PO', isHeavy: true, isLight: false, isFinesse: false, isRanged: false },
  { id: 'rapier', name: 'Estoque', category: 'martial_melee', damageDice: '1d8', damageType: 'perforante', properties: ['Sutil'], mastery: 'Molestar', weightLb: 2, weightKg: 1, priceLabel: '25 PO', isHeavy: false, isLight: false, isFinesse: true, isRanged: false },
  { id: 'glaive', name: 'Guja', category: 'martial_melee', damageDice: '1d10', damageType: 'cortante', properties: ['A dos manos', 'Gran alcance', 'Pesada'], mastery: 'Rozar', weightLb: 6, weightKg: 3, priceLabel: '20 PO', isHeavy: true, isLight: false, isFinesse: false, isRanged: false },
  { id: 'greataxe', name: 'Hacha a dos manos', category: 'martial_melee', damageDice: '1d12', damageType: 'cortante', properties: ['A dos manos', 'Pesada'], mastery: 'Hender', weightLb: 7, weightKg: 3.5, priceLabel: '30 PO', isHeavy: true, isLight: false, isFinesse: false, isRanged: false },
  { id: 'battleaxe', name: 'Hacha de guerra', category: 'martial_melee', damageDice: '1d8', damageType: 'cortante', properties: ['Versátil (1d10)'], mastery: 'Derribar', weightLb: 4, weightKg: 2, priceLabel: '10 PO', isHeavy: false, isLight: false, isFinesse: false, isRanged: false },
  { id: 'lance', name: 'Lanza de caballería', category: 'martial_melee', damageDice: '1d10', damageType: 'perforante', properties: ['A dos manos (salvo montado)', 'Gran alcance', 'Pesada'], mastery: 'Derribar', weightLb: 6, weightKg: 3, priceLabel: '10 PO', isHeavy: true, isLight: false, isFinesse: false, isRanged: false },
  { id: 'whip', name: 'Látigo', category: 'martial_melee', damageDice: '1d4', damageType: 'cortante', properties: ['Gran alcance', 'Sutil'], mastery: 'Ralentizar', weightLb: 3, weightKg: 1.5, priceLabel: '2 PO', isHeavy: false, isLight: false, isFinesse: true, isRanged: false },
  { id: 'morningstar', name: 'Lucero del alba', category: 'martial_melee', damageDice: '1d8', damageType: 'perforante', properties: [], mastery: 'Debilitar', weightLb: 4, weightKg: 2, priceLabel: '15 PO', isHeavy: false, isLight: false, isFinesse: false, isRanged: false },
  { id: 'flail', name: 'Mangual', category: 'martial_melee', damageDice: '1d8', damageType: 'contundente', properties: [], mastery: 'Debilitar', weightLb: 2, weightKg: 1, priceLabel: '10 PO', isHeavy: false, isLight: false, isFinesse: false, isRanged: false },
  { id: 'warhammer', name: 'Martillo de guerra', category: 'martial_melee', damageDice: '1d8', damageType: 'contundente', properties: ['Versátil (1d10)'], mastery: 'Empujar', weightLb: 5, weightKg: 2.5, priceLabel: '15 PO', isHeavy: false, isLight: false, isFinesse: false, isRanged: false },
  { id: 'maul', name: 'Maza a dos manos', category: 'martial_melee', damageDice: '2d6', damageType: 'contundente', properties: ['A dos manos', 'Pesada'], mastery: 'Derribar', weightLb: 10, weightKg: 5, priceLabel: '10 PO', isHeavy: true, isLight: false, isFinesse: false, isRanged: false },
  { id: 'pike', name: 'Pica', category: 'martial_melee', damageDice: '1d10', damageType: 'perforante', properties: ['A dos manos', 'Gran alcance', 'Pesada'], mastery: 'Empujar', weightLb: 18, weightKg: 9, priceLabel: '5 PO', isHeavy: true, isLight: false, isFinesse: false, isRanged: false },
  { id: 'war-pick', name: 'Pico de guerra', category: 'martial_melee', damageDice: '1d8', damageType: 'perforante', properties: ['Versátil (1d10)'], mastery: 'Debilitar', weightLb: 2, weightKg: 1, priceLabel: '5 PO', isHeavy: false, isLight: false, isFinesse: false, isRanged: false },
  { id: 'trident', name: 'Tridente', category: 'martial_melee', damageDice: '1d8', damageType: 'perforante', properties: ['Arrojadizo (6/18 m)', 'Versátil (1d10)'], mastery: 'Derribar', weightLb: 4, weightKg: 2, priceLabel: '5 PO', isHeavy: false, isLight: false, isFinesse: false, isRanged: false },

  // ---- A distancia marciales + armas de fuego renacentistas (6) ----
  { id: 'longbow', name: 'Arco largo', category: 'martial_ranged', damageDice: '1d8', damageType: 'perforante', properties: ['A dos manos', 'Munición (45/180 m; flecha)', 'Pesada'], mastery: 'Ralentizar', weightLb: 2, weightKg: 1, priceLabel: '50 PO', isHeavy: true, isLight: false, isFinesse: false, isRanged: true },
  { id: 'hand-crossbow', name: 'Ballesta de mano', category: 'martial_ranged', damageDice: '1d6', damageType: 'perforante', properties: ['Ligera', 'Munición (9/36 m; virote)', 'Recarga'], mastery: 'Molestar', weightLb: 3, weightKg: 1.5, priceLabel: '75 PO', isHeavy: false, isLight: true, isFinesse: false, isRanged: true },
  { id: 'heavy-crossbow', name: 'Ballesta pesada', category: 'martial_ranged', damageDice: '1d10', damageType: 'perforante', properties: ['A dos manos', 'Munición (30/120 m; virote)', 'Pesada', 'Recarga'], mastery: 'Empujar', weightLb: 18, weightKg: 9, priceLabel: '50 PO', isHeavy: true, isLight: false, isFinesse: false, isRanged: true },
  { id: 'blowgun', name: 'Cerbatana', category: 'martial_ranged', damageDice: '1', damageType: 'perforante', properties: ['Munición (7,5/30 m; dardo)', 'Recarga'], mastery: 'Molestar', weightLb: 1, weightKg: 0.5, priceLabel: '10 PO', isHeavy: false, isLight: false, isFinesse: false, isRanged: true },
  { id: 'musket', name: 'Mosquete', category: 'martial_ranged', damageDice: '1d12', damageType: 'perforante', properties: ['A dos manos', 'Munición (12/36 m; bala)', 'Recarga'], mastery: 'Ralentizar', weightLb: 10, weightKg: 5, priceLabel: '500 PO', isHeavy: false, isLight: false, isFinesse: false, isRanged: true, firearmTier: 'renaissance' },
  { id: 'pistol', name: 'Pistola', category: 'martial_ranged', damageDice: '1d10', damageType: 'perforante', properties: ['Munición (9/27 m; bala)', 'Recarga'], mastery: 'Molestar', weightLb: 3, weightKg: 1.5, priceLabel: '250 PO', isHeavy: false, isLight: false, isFinesse: false, isRanged: true, firearmTier: 'renaissance' },

  // ---- Armas de fuego modernas y futuristas (DMG 2024, 8) ----
  { id: 'automatic-rifle', name: 'Rifle automático (DMG)', category: 'martial_ranged', damageDice: '2d8', damageType: 'perforante', properties: ['A dos manos', 'Munición (24/72 m)', 'Ráfaga', 'Recarga (30)'], mastery: 'Ralentizar', weightLb: 8, weightKg: 3.6, priceLabel: 'Raro', isHeavy: false, isLight: false, isFinesse: false, isRanged: true, firearmTier: 'modern' },
  { id: 'hunting-rifle', name: 'Rifle de caza (DMG)', category: 'martial_ranged', damageDice: '2d10', damageType: 'perforante', properties: ['A dos manos', 'Munición (24/72 m)', 'Recarga (5)'], mastery: 'Ralentizar', weightLb: 8, weightKg: 3.6, priceLabel: 'Raro', isHeavy: false, isLight: false, isFinesse: false, isRanged: true, firearmTier: 'modern' },
  { id: 'revolver', name: 'Revólver (DMG)', category: 'martial_ranged', damageDice: '2d8', damageType: 'perforante', properties: ['Munición (12/36 m)', 'Recarga (6)'], mastery: 'Debilitar', weightLb: 3, weightKg: 1.4, priceLabel: 'Raro', isHeavy: false, isLight: false, isFinesse: false, isRanged: true, firearmTier: 'modern' },
  { id: 'semiauto-pistol', name: 'Pistola semiautomática (DMG)', category: 'martial_ranged', damageDice: '2d6', damageType: 'perforante', properties: ['Munición (15/45 m)', 'Recarga (15)'], mastery: 'Molestar', weightLb: 3, weightKg: 1.4, priceLabel: 'Raro', isHeavy: false, isLight: false, isFinesse: false, isRanged: true, firearmTier: 'modern' },
  { id: 'shotgun', name: 'Escopeta (DMG)', category: 'martial_ranged', damageDice: '2d8', damageType: 'perforante', properties: ['A dos manos', 'Munición (9/27 m)', 'Recarga (2)'], mastery: 'Empujar', weightLb: 7, weightKg: 3.2, priceLabel: 'Raro', isHeavy: false, isLight: false, isFinesse: false, isRanged: true, firearmTier: 'modern' },
  { id: 'antimatter-rifle', name: 'Rifle de antimateria (DMG)', category: 'martial_ranged', damageDice: '6d8', damageType: 'necrótico', properties: ['A dos manos', 'Munición (36/108 m; célula)', 'Recarga (2)'], mastery: 'Debilitar', weightLb: 10, weightKg: 4.5, priceLabel: 'Muy raro', isHeavy: false, isLight: false, isFinesse: false, isRanged: true, firearmTier: 'futuristic' },
  { id: 'laser-pistol', name: 'Pistola láser (DMG)', category: 'martial_ranged', damageDice: '3d6', damageType: 'radiante', properties: ['Munición (12/36 m; célula)', 'Recarga (50)'], mastery: 'Molestar', weightLb: 2, weightKg: 0.9, priceLabel: 'Muy raro', isHeavy: false, isLight: false, isFinesse: false, isRanged: true, firearmTier: 'futuristic' },
  { id: 'laser-rifle', name: 'Rifle láser (DMG)', category: 'martial_ranged', damageDice: '3d8', damageType: 'radiante', properties: ['A dos manos', 'Munición (30/90 m; célula)', 'Recarga (30)'], mastery: 'Ralentizar', weightLb: 7, weightKg: 3.2, priceLabel: 'Muy raro', isHeavy: false, isLight: false, isFinesse: false, isRanged: true, firearmTier: 'futuristic' },
];

/* ==========================================================================
 * Catálogo oficial de Armaduras y Escudo (PHB 2024)
 * ========================================================================== */

export const ARMORS_COMPENDIUM: readonly ArmorTemplate[] = [
  // ---- Ligeras (3) ----
  { id: 'padded', name: 'Armadura acolchada', category: 'light', baseAc: 11, dexCap: null, stealthDisadvantage: true, weightLb: 8, weightKg: 4, priceLabel: '5 PO' },
  { id: 'leather', name: 'Armadura de cuero', category: 'light', baseAc: 11, dexCap: null, stealthDisadvantage: false, weightLb: 10, weightKg: 5, priceLabel: '10 PO' },
  { id: 'studded-leather', name: 'Armadura de cuero tachonado', category: 'light', baseAc: 12, dexCap: null, stealthDisadvantage: false, weightLb: 13, weightKg: 6.5, priceLabel: '45 PO' },

  // ---- Medias (5) ----
  { id: 'hide', name: 'Armadura de pieles', category: 'medium', baseAc: 12, dexCap: 2, stealthDisadvantage: false, weightLb: 12, weightKg: 6, priceLabel: '10 PO' },
  { id: 'chain-shirt', name: 'Camisa de malla', category: 'medium', baseAc: 13, dexCap: 2, stealthDisadvantage: false, weightLb: 20, weightKg: 10, priceLabel: '50 PO' },
  { id: 'scale-mail', name: 'Cota de escamas', category: 'medium', baseAc: 14, dexCap: 2, stealthDisadvantage: true, weightLb: 45, weightKg: 22.5, priceLabel: '50 PO' },
  { id: 'breastplate', name: 'Coraza', category: 'medium', baseAc: 14, dexCap: 2, stealthDisadvantage: false, weightLb: 20, weightKg: 10, priceLabel: '400 PO' },
  { id: 'half-plate', name: 'Media armadura', category: 'medium', baseAc: 15, dexCap: 2, stealthDisadvantage: true, weightLb: 40, weightKg: 20, priceLabel: '750 PO' },

  // ---- Pesadas (4) ----
  { id: 'ring-mail', name: 'Cota guarnecida', category: 'heavy', baseAc: 14, dexCap: 0, stealthDisadvantage: true, weightLb: 40, weightKg: 20, priceLabel: '30 PO' },
  { id: 'chain-mail', name: 'Cota de malla', category: 'heavy', baseAc: 16, dexCap: 0, strRequirement: 13, stealthDisadvantage: true, weightLb: 55, weightKg: 27.5, priceLabel: '75 PO' },
  { id: 'splint', name: 'Armadura de bandas', category: 'heavy', baseAc: 17, dexCap: 0, strRequirement: 15, stealthDisadvantage: true, weightLb: 60, weightKg: 30, priceLabel: '200 PO' },
  { id: 'plate', name: 'Armadura de placas', category: 'heavy', baseAc: 18, dexCap: 0, strRequirement: 15, stealthDisadvantage: true, weightLb: 65, weightKg: 32.5, priceLabel: '1.500 PO' },

  // ---- Escudo (1) ----
  { id: 'shield', name: 'Escudo', category: 'shield', baseAc: 2, dexCap: null, stealthDisadvantage: false, weightLb: 6, weightKg: 3, priceLabel: '10 PO' },
];

/* ==========================================================================
 * Helpers de elegibilidad, capacidad de carga y cálculo automático de CA
 * ========================================================================== */

function extractNameAliases(displayName: string): string[] {
  const lower = displayName.trim().toLowerCase();
  const match = lower.match(/^([^(]+?)(?:\s*\(([^)]+)\))?$/);
  if (!match) return [lower];
  const base = match[1].trim();
  const inner = match[2] ? match[2].split('/').map((p) => p.trim()).filter(Boolean) : [];
  return [lower, base, ...inner];
}

export function findSpeciesForCharacter(speciesText: string): SpeciesTemplate | undefined {
  const normalized = speciesText.trim().toLowerCase();
  if (!normalized) return undefined;
  const clean = normalized.split(' (')[0].trim();
  return (
    SPECIES_COMPENDIUM.find((s) => normalized === s.id) ??
    SPECIES_COMPENDIUM.find((s) => normalized.startsWith(s.name.toLowerCase())) ??
    SPECIES_COMPENDIUM.find((s) =>
      extractNameAliases(s.name).some(
        (alias) => alias.length >= 3 && (clean === alias || normalized === alias),
      ),
    ) ??
    SPECIES_COMPENDIUM.find((s) =>
      extractNameAliases(s.name).some(
        (alias) => alias.length >= 4 && normalized.includes(alias),
      ),
    )
  );
}

export function findClassForCharacter(className: string): ClassTemplate | undefined {
  const normalized = className.trim().toLowerCase();
  if (!normalized) return undefined;
  const clean = normalized.split(' (')[0].trim();
  return (
    CLASSES_COMPENDIUM.find((c) => c.id === normalized) ??
    CLASSES_COMPENDIUM.find((c) => c.name.toLowerCase() === normalized) ??
    CLASSES_COMPENDIUM.find((c) =>
      extractNameAliases(c.name).some(
        (alias) => alias.length >= 3 && (clean === alias || normalized === alias),
      ),
    ) ??
    CLASSES_COMPENDIUM.find((c) =>
      extractNameAliases(c.name).some(
        (alias) => alias.length >= 4 && normalized.includes(alias),
      ),
    )
  );
}

export function getMaxCarryCapacityLb(params: {
  strScore: number;
  speciesText: string;
}): number {
  const species = findSpeciesForCharacter(params.speciesText);
  const multiplier = species?.powerfulBuild ? 30 : 15;
  return Math.max(15, params.strScore * multiplier);
}

export function getCurrentCarriedWeightLb(params: {
  weapons?: readonly CharacterWeapon[];
  armors?: readonly CharacterArmor[];
  inventory: readonly InventoryItem[];
  currency: Currency;
}): number {
  const weaponsW = (params.weapons ?? []).reduce((sum, w) => sum + w.weightLb, 0);
  const armorsW = (params.armors ?? []).reduce((sum, a) => sum + a.weightLb, 0);
  const invW = params.inventory.reduce(
    (sum, item) => sum + (item.weight ?? 0) * item.quantity,
    0,
  );
  const coinsW = calculateCoinsWeightLb(params.currency);
  return Math.round((weaponsW + armorsW + invW + coinsW) * 100) / 100;
}

export interface EquipmentEligibilityContext {
  className: string;
  subclass?: string;
  speciesText: string;
  size?: CharacterSize;
  abilities: AbilityScores;
  currentWeightLb: number;
  maxCarryLb: number;
  systemEdition?: SystemEdition;
}

export interface EquipmentEligibilityResult {
  eligible: boolean;
  isProficient: boolean;
  reasons: string[];
}

export function evaluateWeaponEligibility(
  weapon: WeaponTemplate,
  ctx: EquipmentEligibilityContext,
): EquipmentEligibilityResult {
  const cls = findClassForCharacter(ctx.className);
  const reasons: string[] = [];
  let isProficient = true;

  if (cls) {
    if (cls.id === 'lingering-soul') {
      isProficient = false;
      reasons.push('Forma espectral (sin armas físicas por defecto)');
    } else if (weapon.firearmTier === 'modern' || weapon.firearmTier === 'futuristic') {
      isProficient = Boolean(cls.weaponProficiencies.modernFirearms);
      if (!isProficient) {
        reasons.push('Requiere campaña/competencia de armas de fuego avanzadas (DMG)');
      }
    } else {
      const subclassLower = (ctx.subclass ?? '').toLowerCase();
      const isValorBard = cls.id === 'bard' && subclassLower.includes('valor');
      const isSimple = weapon.category === 'simple_melee' || weapon.category === 'simple_ranged';
      if (isSimple) {
        isProficient = cls.weaponProficiencies.simple;
      } else {
        isProficient =
          cls.weaponProficiencies.martial ||
          isValorBard ||
          (Boolean(cls.weaponProficiencies.martialLightOnly) && weapon.isLight) ||
          (Boolean(cls.weaponProficiencies.martialLightOrFinesseOnly) &&
            (weapon.isLight || weapon.isFinesse));
      }
      if (!isProficient) {
        reasons.push(`Sin competencia de clase (${cls.name})`);
      }
    }
  } else {
    isProficient = true;
  }

  if (weapon.isHeavy) {
    if (ctx.systemEdition === '5e-2014' && ctx.size === 'Small') {
      reasons.push('Pesada: desventaja para tamaño Pequeño (5e 2014)');
    } else if (weapon.isRanged && ctx.abilities.dex < 13) {
      reasons.push('Pesada (a distancia): requiere DES 13');
    } else if (!weapon.isRanged && ctx.abilities.str < 13) {
      reasons.push('Pesada (cuerpo a cuerpo): requiere FUE 13');
    }
  }

  if (ctx.currentWeightLb + weapon.weightLb > ctx.maxCarryLb) {
    reasons.push(`Excede capacidad de carga (${ctx.maxCarryLb} lb)`);
  }

  return {
    eligible: reasons.length === 0,
    isProficient,
    reasons,
  };
}

export function evaluateArmorEligibility(
  armor: ArmorTemplate,
  ctx: EquipmentEligibilityContext,
): EquipmentEligibilityResult {
  const cls = findClassForCharacter(ctx.className);
  const species = findSpeciesForCharacter(ctx.speciesText);
  const reasons: string[] = [];
  let isProficient = true;

  if (cls) {
    const subclassLower = (ctx.subclass ?? '').toLowerCase();
    const isValorBard = cls.id === 'bard' && subclassLower.includes('valor');
    const hasProf =
      cls.armorProficiencies.includes(armor.category) ||
      (isValorBard && (armor.category === 'medium' || armor.category === 'shield'));
    isProficient = hasProf;
    if (!hasProf) {
      reasons.push(`Sin entrenamiento en ${cls.name}`);
    }
  }

  if (species?.armorRestriction === 'none_allowed' && armor.category !== 'shield') {
    reasons.push(`${species.name} no usa armadura corporal (caparazón natural)`);
  }
  if (
    species?.armorRestriction === 'light_only' &&
    (armor.category === 'medium' || armor.category === 'heavy')
  ) {
    reasons.push(`${species.name} no puede volar con armadura media o pesada`);
  }

  if (armor.strRequirement && ctx.abilities.str < armor.strRequirement) {
    reasons.push(`Requiere FUE ${armor.strRequirement} (tienes ${ctx.abilities.str})`);
  }

  if (ctx.currentWeightLb + armor.weightLb > ctx.maxCarryLb) {
    reasons.push(`Excede capacidad de carga (${ctx.maxCarryLb} lb)`);
  }

  return {
    eligible: reasons.length === 0,
    isProficient,
    reasons,
  };
}

export function getEligibleWeaponsForCharacter(
  ctx: EquipmentEligibilityContext,
): { weapon: WeaponTemplate; isProficient: boolean }[] {
  return WEAPONS_COMPENDIUM.flatMap((weapon) => {
    const check = evaluateWeaponEligibility(weapon, ctx);
    return check.eligible ? [{ weapon, isProficient: check.isProficient }] : [];
  });
}

export function getEligibleArmorsForCharacter(
  ctx: EquipmentEligibilityContext,
): { armor: ArmorTemplate; isProficient: boolean }[] {
  return ARMORS_COMPENDIUM.flatMap((armor) => {
    const check = evaluateArmorEligibility(armor, ctx);
    return check.eligible ? [{ armor, isProficient: check.isProficient }] : [];
  });
}

export function computeRecommendedArmorClass(params: {
  abilities: AbilityScores;
  className: string;
  speciesText: string;
  armors: readonly CharacterArmor[];
}): number {
  const dexMod = abilityModifier(params.abilities.dex);
  const conMod = abilityModifier(params.abilities.con);
  const wisMod = abilityModifier(params.abilities.wis);
  const species = findSpeciesForCharacter(params.speciesText);
  const cls = findClassForCharacter(params.className);

  const equippedBody = params.armors.find(
    (a) => a.equipped && a.category !== 'shield',
  );
  const equippedShield = params.armors.find(
    (a) => a.equipped && a.category === 'shield',
  );
  const shieldBonus = equippedShield ? equippedShield.baseAc : 0;
  const speciesAcBonus = species?.acBonus ?? 0;

  let bodyAc = 10 + dexMod;
  const isPugilistIronChin =
    cls?.id === 'pugilist' && (!equippedBody || equippedBody.category === 'light');
  const effectiveDexMod = isPugilistIronChin ? Math.max(dexMod, conMod) : dexMod;

  if (equippedBody) {
    if (equippedBody.dexCap === null) {
      bodyAc = equippedBody.baseAc + effectiveDexMod;
    } else if (equippedBody.dexCap === 0) {
      bodyAc = equippedBody.baseAc;
    } else {
      bodyAc = equippedBody.baseAc + Math.min(dexMod, equippedBody.dexCap);
    }
  } else {
    const candidates: number[] = [10 + effectiveDexMod];
    if (species?.unarmoredBaseAc) {
      candidates.push(
        species.unarmoredBaseAc.base + (species.unarmoredBaseAc.addDex ? effectiveDexMod : 0),
      );
    }
    if (cls?.id === 'barbarian') {
      candidates.push(10 + dexMod + conMod);
    }
    if (cls?.id === 'monk' && !equippedShield) {
      candidates.push(10 + dexMod + wisMod);
    }
    bodyAc = Math.max(...candidates);
  }

  return Math.max(1, bodyAc + shieldBonus + speciesAcBonus);
}

export function createCharacterWeaponFromTemplate(
  id: string,
  tpl: WeaponTemplate,
  abilities: AbilityScores,
  isProficient: boolean,
): CharacterWeapon {
  const abilityUsed: 'str' | 'dex' = tpl.isRanged
    ? 'dex'
    : tpl.isFinesse && abilities.dex >= abilities.str
      ? 'dex'
      : 'str';

  return {
    id,
    compendiumId: tpl.id,
    name: tpl.name,
    category: tpl.category,
    damageDice: tpl.damageDice,
    damageType: tpl.damageType,
    properties: [...tpl.properties],
    mastery: tpl.mastery,
    weightLb: tpl.weightLb,
    abilityUsed,
    isProficient,
    attackBonusExtra: 0,
  };
}

export function createCharacterArmorFromTemplate(
  id: string,
  tpl: ArmorTemplate,
  isProficient: boolean,
  equipped: boolean,
): CharacterArmor {
  return {
    id,
    compendiumId: tpl.id,
    name: tpl.name,
    category: tpl.category,
    baseAc: tpl.baseAc,
    dexCap: tpl.dexCap,
    strRequirement: tpl.strRequirement,
    stealthDisadvantage: tpl.stealthDisadvantage,
    weightLb: tpl.weightLb,
    equipped,
    isProficient,
  };
}
