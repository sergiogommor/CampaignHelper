import {
  type AbilityKey,
  type AbilityScores,
  type CharacterSize,
  type ClassSource,
  type CreatureType,
  type SkillKey,
  type SpellSlot,
  abilityModifier,
} from '../domain/schemas.ts';

export type CasterProgression = 'none' | 'full' | 'half' | 'pact';

export interface CompendiumTrait {
  name: string;
  description: string;
}

export interface SpeciesTemplate {
  id: string;
  name: string;
  sourceLabel: string;
  creatureType: CreatureType;
  allowedSizes: readonly CharacterSize[];
  speed: number;
  acBonus: number;
  hpPerLevelBonus: number;
  extraSkillChoices: number;
  lineages?: readonly string[];
  grantsHeroicInspirationOnLongRest?: boolean;
  traits: readonly CompendiumTrait[];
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
 * Especies: 10 oficiales PHB 2024 + Warforged 2024 y 2014 (Cuaderno CampaignHelper)
 * ========================================================================== */

export const SPECIES_COMPENDIUM: readonly SpeciesTemplate[] = [
  {
    id: 'warforged-2024',
    name: 'Warforged (Forjado · 2024)',
    sourceLabel: 'Eberron: Forge of the Artificer (2024)',
    creatureType: 'construct',
    allowedSizes: ['Medium', 'Small'],
    speed: 30,
    acBonus: 1,
    hpPerLevelBonus: 0,
    extraSkillChoices: 1,
    traits: [
      {
        name: 'Tipo: Constructo',
        description:
          'Eres un Constructo (inmune a conjuros que solo afectan a humanoides como Inmovilizar persona).',
      },
      {
        name: 'Construct Resilience',
        description:
          'Resistencia al daño de veneno y ventaja en salvaciones para evitar o poner fin a Envenenado.',
      },
      {
        name: 'Integrated Protection (+1 CA)',
        description:
          'Ganas un bonificador de +1 a la CA. La armadura que lleves no puede retirarse contra tu voluntad mientras vivas (sin requerir 1 hora de integración).',
      },
      {
        name: "Sentry's Rest",
        description:
          'No necesitas dormir y la magia no puede dormirte. Descanso largo en 6 horas inactivo pero consciente.',
      },
      {
        name: 'Specialized Design',
        description: 'Ganas competencia en 1 habilidad y 1 herramienta a tu elección.',
      },
      {
        name: 'Tireless',
        description:
          'No ganas niveles de Cansancio por deshidratación, desnutrición o asfixia.',
      },
    ],
  },
  {
    id: 'warforged-2014',
    name: 'Warforged (Forjado · 2014)',
    sourceLabel: 'Eberron: Rising from the Last War (5e 2014)',
    creatureType: 'construct',
    allowedSizes: ['Medium'],
    speed: 30,
    acBonus: 1,
    hpPerLevelBonus: 0,
    extraSkillChoices: 1,
    traits: [
      {
        name: 'Constructed Resilience',
        description:
          'Ventaja contra envenenado, resistencia a veneno, inmune a enfermedades, no necesitas comer, beber, respirar ni dormir.',
      },
      {
        name: 'Integrated Protection (+1 CA)',
        description:
          'Ganas +1 a la CA. Incorporar o quitar armadura competente tarda 1 hora y no puede retirarse contra tu voluntad.',
      },
      {
        name: "Sentry's Rest",
        description: 'Descanso largo en 6 horas inmóvil pero viendo y oyendo con normalidad.',
      },
      {
        name: 'Specialized Design',
        description: 'Ganas competencia en 1 habilidad y 1 herramienta a tu elección.',
      },
    ],
  },
  {
    id: 'aasimar',
    name: 'Aasimar',
    sourceLabel: 'PHB 2024',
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
    sourceLabel: 'PHB 2024',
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
    sourceLabel: 'PHB 2024',
    creatureType: 'humanoid',
    allowedSizes: ['Medium'],
    speed: 30,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 1,
    lineages: ['Alto elfo', 'Drow (oscuridad 36 m)', 'Elfo de los bosques (velocidad 35 pies)'],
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
    sourceLabel: 'PHB 2024',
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
    sourceLabel: 'PHB 2024',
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
    sourceLabel: 'PHB 2024',
    creatureType: 'humanoid',
    allowedSizes: ['Medium'],
    speed: 35,
    acBonus: 0,
    hpPerLevelBonus: 0,
    extraSkillChoices: 0,
    lineages: ['Nubes', 'Fuego', 'Escarcha', 'Colina', 'Piedra', 'Tormenta'],
    traits: [
      { name: 'Constitución poderosa', description: 'Ventaja al escapar de Agarrado y capacidad de carga de tamaño mayor.' },
      { name: 'Linaje gigante', description: 'Poder elemental según ascendencia.' },
      { name: 'Forma grande (Nv. 5)', description: 'Cambia a tamaño Grande 10 min, ventaja en FUE y +3 m velocidad.' },
    ],
  },
  {
    id: 'human',
    name: 'Humano',
    sourceLabel: 'PHB 2024',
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
    sourceLabel: 'PHB 2024',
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
    sourceLabel: 'PHB 2024',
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
    sourceLabel: 'PHB 2024',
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
    startingGoldOption: 100,
  },

  // ---- Blood Hunter (Partnered / Critical Role + Adaptación D&D 2024) ----
  {
    id: 'blood-hunter',
    name: 'Blood Hunter',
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
    startingGoldOption: 150,
    homebrewNote:
      'Contenido asociado/homebrew de Critical Role. Permite elegir INT o SAB como aptitud de Hemocraft (errata 2022).',
  },

  // ---- Clases de Terceros (3rd Party) del cuaderno CampaignHelper ----
  {
    id: 'illrigger',
    name: 'Illrigger',
    source: 'third_party',
    publisherLabel: 'MCDM Productions',
    summary: 'Caballero del Infierno / antipaladín con sellos mágicos e inmunidad táctica.',
    hitDie: 10,
    primaryAbilityText: 'Fuerza y Carisma',
    recommendedArray: { str: 15, dex: 10, con: 14, int: 8, wis: 12, cha: 13 },
    savingThrows: ['con', 'cha'],
    skillChoicesCount: 2,
    skillPool: ['athletics', 'deception', 'insight', 'intimidation', 'persuasion', 'religion'],
    casterProgression: 'none',
    defaultSpellcastingAbility: 'cha',
    subclasses: ['Architect of Ruin', 'Hellspeaker', 'Painkiller', 'Sanguine Knight', 'Shadowmaster'],
    startingFeatures: [
      { name: 'Sellos Infernales', description: 'Marca enemigos con sellos mágicos que detonan daño y efectos tácticos.' },
    ],
    armorTraining: 'Todas las armaduras y escudos',
    startingGoldOption: 150,
    homebrewNote: 'Clase 3rd-party. Regla sugerida del cuaderno: no multiclasear con otro homebrew.',
  },
  {
    id: 'pugilist',
    name: 'Pugilist',
    source: 'third_party',
    publisherLabel: 'Sterling Vermin (5e / 2024)',
    summary: 'Luchador callejero basado en Fuerza y Moxie (alternativa brawler al Monje).',
    hitDie: 8,
    primaryAbilityText: 'Fuerza y Constitución',
    recommendedArray: { str: 15, dex: 12, con: 14, int: 8, wis: 10, cha: 13 },
    savingThrows: ['str', 'con'],
    skillChoicesCount: 2,
    skillPool: ['acrobatics', 'athletics', 'deception', 'intimidation', 'perception', 'sleightOfHand', 'stealth'],
    casterProgression: 'none',
    subclasses: ['Dog & Hound', 'Hand of Dread', 'Piss and Vinegar', 'Squared Circle', 'Street Saint', 'Sweet Science'],
    startingFeatures: [
      { name: 'Moxie y Fisticuffs', description: 'Reserva de Moxie para maniobras callejeras, agarres y golpes sin armas.' },
    ],
    armorTraining: 'Ligeras',
    startingGoldOption: 60,
    homebrewNote: 'Clase 3rd-party. Regla sugerida: no multiclasear con otro homebrew.',
  },
  {
    id: 'magus',
    name: 'Magus',
    source: 'third_party',
    publisherLabel: 'Sterling Vermin (5e / 2024)',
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
    startingGoldOption: 100,
    homebrewNote: 'Clase 3rd-party. Regla sugerida: no multiclasear con otro homebrew.',
  },
  {
    id: 'gunslinger',
    name: 'Gunslinger',
    source: 'third_party',
    publisherLabel: 'heavyarms',
    summary: 'Especialista en armas de fuego con rango de crítico progresivo.',
    hitDie: 8,
    primaryAbilityText: 'Destreza',
    recommendedArray: { str: 8, dex: 15, con: 13, int: 12, wis: 14, cha: 10 },
    savingThrows: ['dex', 'cha'],
    skillChoicesCount: 2,
    skillPool: ['acrobatics', 'athletics', 'intimidation', 'perception', 'sleightOfHand', 'stealth'],
    casterProgression: 'none',
    subclasses: ['Pistolero / Especialista (ver guía de mesa)'],
    startingFeatures: [
      { name: 'Armas de fuego y Deadeye', description: 'Dominio de armas de fuego con probabilidad fluctuante de crítico.' },
    ],
    armorTraining: 'Ligeras y medias',
    startingGoldOption: 125,
    homebrewNote: 'Clase 3rd-party. Requiere confirmar disponibilidad de armas de fuego con el DM.',
  },
  {
    id: 'monster-hunter',
    name: 'Monster Hunter',
    source: 'third_party',
    publisherLabel: 'Ghostfire Games',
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
    startingGoldOption: 125,
    homebrewNote: 'Clase 3rd-party. Regla sugerida: no multiclasear con otro homebrew.',
  },
  {
    id: 'bender',
    name: 'Bender',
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
    startingGoldOption: 50,
    homebrewNote: 'Clase 3rd-party. Regla sugerida: no multiclasear con otro homebrew.',
  },
  {
    id: 'kindred',
    name: 'Kindred',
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
    startingGoldOption: 100,
    homebrewNote: 'Clase 3rd-party adaptada a D&D 2024. Regla sugerida: no multiclasear con otro homebrew.',
  },
  {
    id: 'talent',
    name: 'Talent',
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
    startingGoldOption: 50,
    homebrewNote: 'Clase 3rd-party. Regla sugerida: no multiclasear con otro homebrew.',
  },
  {
    id: 'tamer',
    name: 'Tamer',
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
    startingGoldOption: 80,
    homebrewNote: 'Clase 3rd-party. Regla sugerida: no multiclasear con otro homebrew.',
  },
  {
    id: 'lingering-soul',
    name: 'Lingering Soul',
    source: 'third_party',
    publisherLabel: 'Critical Role',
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
    startingGoldOption: 0,
    homebrewNote: 'Clase 3rd-party diseñada para personajes fallecidos con aprobación del DM.',
  },
  {
    id: 'accursed',
    name: 'Accursed',
    source: 'third_party',
    publisherLabel: '3rd Party',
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
    startingGoldOption: 75,
    homebrewNote: 'Clase 3rd-party. Regla sugerida: no multiclasear con otro homebrew.',
  },
  {
    id: 'alchemist',
    name: 'Alchemist',
    source: 'third_party',
    publisherLabel: 'Indestructoboy / Mage Hand Press',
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
    startingGoldOption: 100,
    homebrewNote: 'Clase 3rd-party. Regla sugerida: no multiclasear con otro homebrew.',
  },
  {
    id: 'scholar',
    name: 'Scholar',
    source: 'third_party',
    publisherLabel: 'Benjamin Huffman',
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
    startingGoldOption: 90,
    homebrewNote: 'Clase 3rd-party. Regla sugerida: no multiclasear con otro homebrew.',
  },
  {
    id: 'shaman',
    name: 'Shaman',
    source: 'third_party',
    publisherLabel: 'Ross Leiser',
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
    startingGoldOption: 65,
    homebrewNote: 'Clase 3rd-party. Regla sugerida: no multiclasear con otro homebrew.',
  },
  {
    id: 'psion',
    name: 'Psion',
    source: 'third_party',
    publisherLabel: 'KibblesTasty',
    summary: 'Especialista psiónico ágil sin sobrecarga de puntos de conjuro.',
    hitDie: 6,
    primaryAbilityText: 'Inteligencia',
    recommendedArray: { str: 8, dex: 14, con: 13, int: 15, wis: 12, cha: 10 },
    savingThrows: ['int', 'wis'],
    skillChoicesCount: 2,
    skillPool: ['arcana', 'deception', 'insight', 'investigation', 'perception', 'persuasion'],
    casterProgression: 'full',
    defaultSpellcastingAbility: 'int',
    subclasses: ['Disciplina Psiónica a elección'],
    startingFeatures: [
      { name: 'Talentos Psiónicos', description: 'Poderes mentales directos con progresión ágil.' },
    ],
    armorTraining: 'Ninguna',
    startingGoldOption: 50,
    homebrewNote: 'Clase 3rd-party. Regla sugerida: no multiclasear con otro homebrew.',
  },
];
