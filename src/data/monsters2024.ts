import type { CombatantAttack, CreatureGridSize } from '../domain/schemas.ts';

export interface XpBudgetPerCharacter {
  low: number;
  moderate: number;
  high: number;
}

/**
 * Tabla oficial de Presupuesto de PX por personaje y dificultad
 * extraída de la Guía del Dungeon Master 2024 (cuaderno CampaignHelper).
 */
export const DMG_2024_XP_BUDGET_BY_LEVEL: Readonly<Record<number, XpBudgetPerCharacter>> = {
  1: { low: 50, moderate: 75, high: 100 },
  2: { low: 100, moderate: 150, high: 200 },
  3: { low: 150, moderate: 225, high: 400 },
  4: { low: 250, moderate: 375, high: 500 },
  5: { low: 500, moderate: 750, high: 1100 },
  6: { low: 600, moderate: 1000, high: 1400 },
  7: { low: 750, moderate: 1300, high: 1700 },
  8: { low: 1000, moderate: 1700, high: 2100 },
  9: { low: 1300, moderate: 2000, high: 2600 },
  10: { low: 1600, moderate: 2300, high: 3100 },
  11: { low: 1900, moderate: 2900, high: 4100 },
  12: { low: 2200, moderate: 3700, high: 4700 },
  13: { low: 2600, moderate: 4200, high: 5400 },
  14: { low: 2900, moderate: 4900, high: 6200 },
  15: { low: 3300, moderate: 5400, high: 7800 },
  16: { low: 3800, moderate: 6100, high: 9800 },
  17: { low: 4500, moderate: 7200, high: 11700 },
  18: { low: 5000, moderate: 8700, high: 14200 },
  19: { low: 5500, moderate: 10700, high: 17200 },
  20: { low: 6400, moderate: 13200, high: 22000 },
};

export interface EncounterDifficultyEvaluation {
  label: 'Trivial' | 'Baja' | 'Moderada' | 'Alta' | 'Mortal';
  tone: 'muted' | 'emerald' | 'gold' | 'crimson';
  monsterXp: number;
  budgets: XpBudgetPerCharacter;
}

export function evaluateEncounterDifficulty2024(
  partyLevels: readonly number[],
  monsterXpTotal: number,
): EncounterDifficultyEvaluation {
  const levels = partyLevels.length > 0 ? partyLevels : [1, 1, 1, 1];
  const budgets: XpBudgetPerCharacter = { low: 0, moderate: 0, high: 0 };
  for (const lvl of levels) {
    const clamped = Math.max(1, Math.min(20, Math.floor(lvl)));
    const row = DMG_2024_XP_BUDGET_BY_LEVEL[clamped];
    budgets.low += row.low;
    budgets.moderate += row.moderate;
    budgets.high += row.high;
  }

  if (monsterXpTotal < budgets.low) {
    return { label: 'Trivial', tone: 'muted', monsterXp: monsterXpTotal, budgets };
  }
  if (monsterXpTotal < budgets.moderate) {
    return { label: 'Baja', tone: 'emerald', monsterXp: monsterXpTotal, budgets };
  }
  if (monsterXpTotal < budgets.high) {
    return { label: 'Moderada', tone: 'gold', monsterXp: monsterXpTotal, budgets };
  }
  if (monsterXpTotal <= Math.round(budgets.high * 1.25)) {
    return { label: 'Alta', tone: 'crimson', monsterXp: monsterXpTotal, budgets };
  }
  return { label: 'Mortal', tone: 'crimson', monsterXp: monsterXpTotal, budgets };
}

export interface MonsterTemplate {
  id: string;
  name: string;
  creatureTypeLabel: string;
  size: CreatureGridSize;
  armorClass: number;
  hpMax: number;
  speedFt: number;
  speedText: string;
  initiativeMod: number;
  challengeRating: string;
  xpValue: number;
  attacks: readonly Omit<CombatantAttack, 'id'>[];
  notes?: string;
}

/**
 * Catálogo de 43 monstruos en español basado en el Manual de Monstruos 2024
 * y el Manual del Jugador 2024 (cuaderno CampaignHelper en NotebookLM),
 * más perfiles clásicos esenciales para la preparación de encuentros.
 */
export const MONSTERS_2024_COMPENDIUM: readonly MonsterTemplate[] = [
  // ---- VD 1/8 ----
  {
    id: 'bandido',
    name: 'Bandido',
    creatureTypeLabel: 'Humanoide',
    size: 'Medium',
    armorClass: 12,
    hpMax: 11,
    speedFt: 30,
    speedText: '30 pies',
    initiativeMod: 1,
    challengeRating: '1/8',
    xpValue: 25,
    attacks: [
      { name: 'Cimitarra', attackBonus: 3, reachOrRange: '1,5 m', damageDice: '1d6', damageModifier: 1, damageType: 'cortante' },
      { name: 'Ballesta ligera', attackBonus: 3, reachOrRange: '24/96 m', damageDice: '1d8', damageModifier: 1, damageType: 'perforante' },
    ],
  },
  {
    id: 'flumph',
    name: 'Flumph',
    creatureTypeLabel: 'Aberración',
    size: 'Small',
    armorClass: 12,
    hpMax: 7,
    speedFt: 30,
    speedText: '5 pies, volar 30 pies',
    initiativeMod: 2,
    challengeRating: '1/8',
    xpValue: 25,
    attacks: [
      { name: 'Zarcillos', attackBonus: 4, reachOrRange: '1,5 m', damageDice: '1d4', damageModifier: 2, damageType: 'perforante', extraDamageDice: '1d4', extraDamageType: 'ácido' },
    ],
  },
  {
    id: 'guardia',
    name: 'Guardia',
    creatureTypeLabel: 'Humanoide',
    size: 'Medium',
    armorClass: 16,
    hpMax: 11,
    speedFt: 30,
    speedText: '30 pies',
    initiativeMod: 1,
    challengeRating: '1/8',
    xpValue: 25,
    attacks: [
      { name: 'Lanza', attackBonus: 3, reachOrRange: '1,5 m o 6/18 m', damageDice: '1d6', damageModifier: 1, damageType: 'perforante' },
    ],
  },
  {
    id: 'kobold',
    name: 'Kóbold',
    creatureTypeLabel: 'Humanoide',
    size: 'Small',
    armorClass: 12,
    hpMax: 5,
    speedFt: 30,
    speedText: '30 pies',
    initiativeMod: 2,
    challengeRating: '1/8',
    xpValue: 25,
    attacks: [
      { name: 'Daga', attackBonus: 4, reachOrRange: '1,5 m', damageDice: '1d4', damageModifier: 2, damageType: 'perforante' },
      { name: 'Honda', attackBonus: 4, reachOrRange: '9/36 m', damageDice: '1d4', damageModifier: 2, damageType: 'contundente' },
    ],
    notes: 'Tácticas de manada: ventaja si un aliado no incapacitado está a 1,5 m del objetivo.',
  },
  {
    id: 'mastin',
    name: 'Mastín',
    creatureTypeLabel: 'Bestia',
    size: 'Medium',
    armorClass: 12,
    hpMax: 5,
    speedFt: 40,
    speedText: '40 pies (12 m)',
    initiativeMod: 2,
    challengeRating: '1/8',
    xpValue: 25,
    attacks: [
      { name: 'Mordisco', attackBonus: 3, reachOrRange: '1,5 m', damageDice: '1d6', damageModifier: 1, damageType: 'perforante', notes: 'Puede derribar al objetivo.' },
    ],
  },

  // ---- VD 1/4 ----
  {
    id: 'aarakocra',
    name: 'Aarakocra',
    creatureTypeLabel: 'Humanoide',
    size: 'Medium',
    armorClass: 12,
    hpMax: 13,
    speedFt: 50,
    speedText: '20 pies, volar 50 pies',
    initiativeMod: 2,
    challengeRating: '1/4',
    xpValue: 50,
    attacks: [
      { name: 'Jabalina', attackBonus: 4, reachOrRange: '1,5 m o 9/36 m', damageDice: '1d6', damageModifier: 2, damageType: 'perforante' },
    ],
  },
  {
    id: 'bullywug',
    name: 'Bullywug',
    creatureTypeLabel: 'Humanoide',
    size: 'Medium',
    armorClass: 15,
    hpMax: 11,
    speedFt: 40,
    speedText: '20 pies, nadar 40 pies',
    initiativeMod: 1,
    challengeRating: '1/4',
    xpValue: 50,
    attacks: [
      { name: 'Lanza', attackBonus: 3, reachOrRange: '1,5 m o 6/18 m', damageDice: '1d6', damageModifier: 1, damageType: 'perforante' },
    ],
  },
  {
    id: 'dretch',
    name: 'Dretch',
    creatureTypeLabel: 'Infernal',
    size: 'Small',
    armorClass: 11,
    hpMax: 18,
    speedFt: 20,
    speedText: '20 pies',
    initiativeMod: 0,
    challengeRating: '1/4',
    xpValue: 50,
    attacks: [
      { name: 'Garras', attackBonus: 2, reachOrRange: '1,5 m', damageDice: '2d4', damageModifier: 0, damageType: 'cortante' },
    ],
  },
  {
    id: 'esqueleto',
    name: 'Esqueleto',
    creatureTypeLabel: 'Muerto viviente',
    size: 'Medium',
    armorClass: 13,
    hpMax: 13,
    speedFt: 30,
    speedText: '30 pies',
    initiativeMod: 2,
    challengeRating: '1/4',
    xpValue: 50,
    attacks: [
      { name: 'Espada corta', attackBonus: 4, reachOrRange: '1,5 m', damageDice: '1d6', damageModifier: 2, damageType: 'perforante' },
      { name: 'Arco corto', attackBonus: 4, reachOrRange: '24/96 m', damageDice: '1d6', damageModifier: 2, damageType: 'perforante' },
    ],
  },
  {
    id: 'goblin',
    name: 'Goblin',
    creatureTypeLabel: 'Humanoide',
    size: 'Small',
    armorClass: 15,
    hpMax: 7,
    speedFt: 30,
    speedText: '30 pies',
    initiativeMod: 2,
    challengeRating: '1/4',
    xpValue: 50,
    attacks: [
      { name: 'Cimitarra', attackBonus: 4, reachOrRange: '1,5 m', damageDice: '1d6', damageModifier: 2, damageType: 'cortante' },
      { name: 'Arco corto', attackBonus: 4, reachOrRange: '24/96 m', damageDice: '1d6', damageModifier: 2, damageType: 'perforante' },
    ],
    notes: 'Escape ágil: Destrabarse o Esconderse como acción adicional.',
  },
  {
    id: 'lobo',
    name: 'Lobo',
    creatureTypeLabel: 'Bestia',
    size: 'Medium',
    armorClass: 13,
    hpMax: 11,
    speedFt: 40,
    speedText: '40 pies',
    initiativeMod: 2,
    challengeRating: '1/4',
    xpValue: 50,
    attacks: [
      { name: 'Mordisco', attackBonus: 4, reachOrRange: '1,5 m', damageDice: '2d4', damageModifier: 2, damageType: 'perforante', notes: 'Atacar en manada y derribo.' },
    ],
  },
  {
    id: 'zombi',
    name: 'Zombi',
    creatureTypeLabel: 'Muerto viviente',
    size: 'Medium',
    armorClass: 8,
    hpMax: 22,
    speedFt: 20,
    speedText: '20 pies',
    initiativeMod: -2,
    challengeRating: '1/4',
    xpValue: 50,
    attacks: [
      { name: 'Golpe', attackBonus: 3, reachOrRange: '1,5 m', damageDice: '1d6', damageModifier: 1, damageType: 'contundente' },
    ],
    notes: 'Fortaleza de muerto viviente: salvación CON (CD 5 + daño) para quedar a 1 PG.',
  },

  // ---- VD 1/2 ----
  {
    id: 'cieno-gris',
    name: 'Cieno gris',
    creatureTypeLabel: 'Cieno',
    size: 'Medium',
    armorClass: 8,
    hpMax: 22,
    speedFt: 10,
    speedText: '10 pies, trepar 10 pies',
    initiativeMod: -2,
    challengeRating: '1/2',
    xpValue: 100,
    attacks: [
      { name: 'Pseudópodo', attackBonus: 3, reachOrRange: '1,5 m', damageDice: '1d6', damageModifier: 1, damageType: 'contundente', extraDamageDice: '2d6', extraDamageType: 'ácido' },
    ],
  },
  {
    id: 'hobgoblin',
    name: 'Hobgoblin',
    creatureTypeLabel: 'Humanoide',
    size: 'Medium',
    armorClass: 18,
    hpMax: 11,
    speedFt: 30,
    speedText: '30 pies',
    initiativeMod: 1,
    challengeRating: '1/2',
    xpValue: 100,
    attacks: [
      { name: 'Espada larga', attackBonus: 3, reachOrRange: '1,5 m', damageDice: '1d8', damageModifier: 1, damageType: 'cortante' },
      { name: 'Arco largo', attackBonus: 3, reachOrRange: '45/180 m', damageDice: '1d8', damageModifier: 1, damageType: 'perforante' },
    ],
  },
  {
    id: 'orco',
    name: 'Orco',
    creatureTypeLabel: 'Humanoide',
    size: 'Medium',
    armorClass: 13,
    hpMax: 15,
    speedFt: 30,
    speedText: '30 pies',
    initiativeMod: 1,
    challengeRating: '1/2',
    xpValue: 100,
    attacks: [
      { name: 'Hacha a dos manos', attackBonus: 5, reachOrRange: '1,5 m', damageDice: '1d12', damageModifier: 3, damageType: 'cortante' },
      { name: 'Jabalina', attackBonus: 5, reachOrRange: '9/36 m', damageDice: '1d6', damageModifier: 3, damageType: 'perforante' },
    ],
  },
  {
    id: 'oso-negro',
    name: 'Oso negro',
    creatureTypeLabel: 'Bestia',
    size: 'Medium',
    armorClass: 11,
    hpMax: 19,
    speedFt: 30,
    speedText: '30 pies (9 m), nadar/trepar 30 pies',
    initiativeMod: 1,
    challengeRating: '1/2',
    xpValue: 100,
    attacks: [
      { name: 'Desgarro (×2)', attackBonus: 4, reachOrRange: '1,5 m', damageDice: '1d6', damageModifier: 2, damageType: 'cortante' },
    ],
  },

  // ---- VD 1 ----
  {
    id: 'arana-gigante',
    name: 'Araña gigante',
    creatureTypeLabel: 'Bestia',
    size: 'Large',
    armorClass: 14,
    hpMax: 26,
    speedFt: 30,
    speedText: '30 pies (9 m), trepar 30 pies',
    initiativeMod: 3,
    challengeRating: '1',
    xpValue: 200,
    attacks: [
      { name: 'Mordisco', attackBonus: 5, reachOrRange: '1,5 m', damageDice: '1d8', damageModifier: 3, damageType: 'perforante', extraDamageDice: '2d6', extraDamageType: 'veneno' },
    ],
  },
  {
    id: 'diablillo',
    name: 'Diablillo',
    creatureTypeLabel: 'Infernal',
    size: 'Tiny',
    armorClass: 13,
    hpMax: 21,
    speedFt: 40,
    speedText: '20 pies, volar 40 pies',
    initiativeMod: 3,
    challengeRating: '1',
    xpValue: 200,
    attacks: [
      { name: 'Aguijón', attackBonus: 5, reachOrRange: '1,5 m', damageDice: '1d6', damageModifier: 3, damageType: 'perforante', extraDamageDice: '2d6', extraDamageType: 'veneno' },
    ],
  },
  {
    id: 'espectro',
    name: 'Espectro',
    creatureTypeLabel: 'Muerto viviente',
    size: 'Medium',
    armorClass: 12,
    hpMax: 22,
    speedFt: 50,
    speedText: '0 pies, volar 50 pies',
    initiativeMod: 2,
    challengeRating: '1',
    xpValue: 200,
    attacks: [
      { name: 'Consumir vida', attackBonus: 4, reachOrRange: '1,5 m', damageDice: '3d6', damageModifier: 0, damageType: 'necrótico' },
    ],
  },
  {
    id: 'gul',
    name: 'Gul',
    creatureTypeLabel: 'Muerto viviente',
    size: 'Medium',
    armorClass: 12,
    hpMax: 22,
    speedFt: 30,
    speedText: '30 pies',
    initiativeMod: 2,
    challengeRating: '1',
    xpValue: 200,
    attacks: [
      { name: 'Garras', attackBonus: 4, reachOrRange: '1,5 m', damageDice: '2d4', damageModifier: 2, damageType: 'cortante', notes: 'Salvación CON CD 10 o Paralizado.' },
    ],
  },
  {
    id: 'jefe-goblin',
    name: 'Jefe goblin',
    creatureTypeLabel: 'Humanoide',
    size: 'Small',
    armorClass: 17,
    hpMax: 21,
    speedFt: 30,
    speedText: '30 pies',
    initiativeMod: 2,
    challengeRating: '1',
    xpValue: 200,
    attacks: [
      { name: 'Cimitarra (×2)', attackBonus: 4, reachOrRange: '1,5 m', damageDice: '1d6', damageModifier: 2, damageType: 'cortante' },
    ],
    notes: 'Reacción: Redirigir ataque intercambiando lugar con un goblin a 1,5 m.',
  },
  {
    id: 'lobo-terrible',
    name: 'Lobo terrible',
    creatureTypeLabel: 'Bestia',
    size: 'Large',
    armorClass: 14,
    hpMax: 22,
    speedFt: 50,
    speedText: '50 pies (15 m)',
    initiativeMod: 2,
    challengeRating: '1',
    xpValue: 200,
    attacks: [
      { name: 'Mordisco', attackBonus: 5, reachOrRange: '1,5 m', damageDice: '1d10', damageModifier: 3, damageType: 'perforante', notes: 'Atacar en manada y derribo.' },
    ],
  },
  {
    id: 'osgo',
    name: 'Osgo (Bugbear)',
    creatureTypeLabel: 'Humanoide',
    size: 'Medium',
    armorClass: 16,
    hpMax: 27,
    speedFt: 30,
    speedText: '30 pies',
    initiativeMod: 2,
    challengeRating: '1',
    xpValue: 200,
    attacks: [
      { name: 'Lucero del alba', attackBonus: 4, reachOrRange: '1,5 m', damageDice: '2d8', damageModifier: 2, damageType: 'perforante' },
    ],
  },

  // ---- VD 2 ----
  {
    id: 'centauro',
    name: 'Centauro',
    creatureTypeLabel: 'Monstruosidad',
    size: 'Large',
    armorClass: 12,
    hpMax: 45,
    speedFt: 50,
    speedText: '50 pies',
    initiativeMod: 2,
    challengeRating: '2',
    xpValue: 450,
    attacks: [
      { name: 'Pica', attackBonus: 6, reachOrRange: '3 m', damageDice: '1d10', damageModifier: 4, damageType: 'perforante' },
      { name: 'Cascos', attackBonus: 6, reachOrRange: '1,5 m', damageDice: '2d6', damageModifier: 4, damageType: 'contundente' },
    ],
  },
  {
    id: 'cubo-gelatinoso',
    name: 'Cubo gelatinoso',
    creatureTypeLabel: 'Cieno',
    size: 'Large',
    armorClass: 6,
    hpMax: 84,
    speedFt: 15,
    speedText: '15 pies',
    initiativeMod: -4,
    challengeRating: '2',
    xpValue: 450,
    attacks: [
      { name: 'Pseudópodo', attackBonus: 4, reachOrRange: '1,5 m', damageDice: '3d6', damageModifier: 0, damageType: 'ácido' },
    ],
  },
  {
    id: 'gelatina-ocre',
    name: 'Gelatina ocre',
    creatureTypeLabel: 'Cieno',
    size: 'Large',
    armorClass: 8,
    hpMax: 45,
    speedFt: 10,
    speedText: '10 pies, trepar 10 pies',
    initiativeMod: -2,
    challengeRating: '2',
    xpValue: 450,
    attacks: [
      { name: 'Pseudópodo', attackBonus: 4, reachOrRange: '1,5 m', damageDice: '2d6', damageModifier: 2, damageType: 'contundente', extraDamageDice: '1d6', extraDamageType: 'ácido' },
    ],
  },
  {
    id: 'mimico',
    name: 'Mímico',
    creatureTypeLabel: 'Monstruosidad',
    size: 'Medium',
    armorClass: 12,
    hpMax: 58,
    speedFt: 15,
    speedText: '15 pies',
    initiativeMod: 1,
    challengeRating: '2',
    xpValue: 450,
    attacks: [
      { name: 'Mordisco', attackBonus: 5, reachOrRange: '1,5 m', damageDice: '1d8', damageModifier: 3, damageType: 'perforante', extraDamageDice: '1d8', extraDamageType: 'ácido' },
    ],
    notes: 'Adhesivo: agarra automáticamente al impactar.',
  },
  {
    id: 'minotauro-esqueleto',
    name: 'Minotauro esqueleto',
    creatureTypeLabel: 'Muerto viviente',
    size: 'Large',
    armorClass: 12,
    hpMax: 67,
    speedFt: 40,
    speedText: '40 pies',
    initiativeMod: 0,
    challengeRating: '2',
    xpValue: 450,
    attacks: [
      { name: 'Hacha a dos manos', attackBonus: 6, reachOrRange: '1,5 m', damageDice: '2d12', damageModifier: 4, damageType: 'cortante' },
    ],
  },
  {
    id: 'ogro',
    name: 'Ogro',
    creatureTypeLabel: 'Gigante',
    size: 'Large',
    armorClass: 11,
    hpMax: 59,
    speedFt: 40,
    speedText: '40 pies',
    initiativeMod: -1,
    challengeRating: '2',
    xpValue: 450,
    attacks: [
      { name: 'Garrote grande', attackBonus: 6, reachOrRange: '1,5 m', damageDice: '2d8', damageModifier: 4, damageType: 'contundente' },
    ],
  },

  // ---- VD 3 ----
  {
    id: 'oso-lechuza',
    name: 'Oso lechuza',
    creatureTypeLabel: 'Monstruosidad',
    size: 'Large',
    armorClass: 13,
    hpMax: 59,
    speedFt: 40,
    speedText: '40 pies',
    initiativeMod: 1,
    challengeRating: '3',
    xpValue: 700,
    attacks: [
      { name: 'Pico', attackBonus: 7, reachOrRange: '1,5 m', damageDice: '1d10', damageModifier: 5, damageType: 'perforante' },
      { name: 'Garras', attackBonus: 7, reachOrRange: '1,5 m', damageDice: '2d8', damageModifier: 5, damageType: 'cortante' },
    ],
  },

  // ---- VD 4 ----
  {
    id: 'cria-dragon-rojo',
    name: 'Cría de dragón rojo',
    creatureTypeLabel: 'Dragón',
    size: 'Medium',
    armorClass: 17,
    hpMax: 75,
    speedFt: 60,
    speedText: '30 pies, trepar 30 pies, volar 60 pies',
    initiativeMod: 0,
    challengeRating: '4',
    xpValue: 1100,
    attacks: [
      { name: 'Mordisco', attackBonus: 6, reachOrRange: '1,5 m', damageDice: '1d10', damageModifier: 4, damageType: 'perforante', extraDamageDice: '1d6', extraDamageType: 'fuego' },
    ],
  },
  {
    id: 'fantasma',
    name: 'Fantasma',
    creatureTypeLabel: 'Muerto viviente',
    size: 'Medium',
    armorClass: 11,
    hpMax: 45,
    speedFt: 40,
    speedText: '0 pies, volar 40 pies',
    initiativeMod: 1,
    challengeRating: '4',
    xpValue: 1100,
    attacks: [
      { name: 'Toque marchitador', attackBonus: 5, reachOrRange: '1,5 m', damageDice: '4d6', damageModifier: 3, damageType: 'necrótico' },
    ],
  },
  {
    id: 'pudin-negro',
    name: 'Pudín negro',
    creatureTypeLabel: 'Cieno',
    size: 'Large',
    armorClass: 7,
    hpMax: 85,
    speedFt: 20,
    speedText: '20 pies, trepar 20 pies',
    initiativeMod: -3,
    challengeRating: '4',
    xpValue: 1100,
    attacks: [
      { name: 'Pseudópodo', attackBonus: 5, reachOrRange: '1,5 m', damageDice: '1d6', damageModifier: 3, damageType: 'contundente', extraDamageDice: '4d8', extraDamageType: 'ácido' },
    ],
  },

  // ---- VD 5 ----
  {
    id: 'elemental-fuego',
    name: 'Elemental de fuego',
    creatureTypeLabel: 'Elemental',
    size: 'Large',
    armorClass: 13,
    hpMax: 102,
    speedFt: 50,
    speedText: '50 pies',
    initiativeMod: 3,
    challengeRating: '5',
    xpValue: 1800,
    attacks: [
      { name: 'Toque (×2)', attackBonus: 6, reachOrRange: '1,5 m', damageDice: '2d6', damageModifier: 3, damageType: 'fuego' },
    ],
  },
  {
    id: 'gigante-colinas',
    name: 'Gigante de las colinas',
    creatureTypeLabel: 'Gigante',
    size: 'Huge',
    armorClass: 13,
    hpMax: 105,
    speedFt: 40,
    speedText: '40 pies',
    initiativeMod: -1,
    challengeRating: '5',
    xpValue: 1800,
    attacks: [
      { name: 'Garrote grande (×2)', attackBonus: 8, reachOrRange: '3 m', damageDice: '3d8', damageModifier: 5, damageType: 'contundente' },
    ],
  },
  {
    id: 'golem-carne',
    name: 'Gólem de carne',
    creatureTypeLabel: 'Constructo',
    size: 'Medium',
    armorClass: 9,
    hpMax: 93,
    speedFt: 30,
    speedText: '30 pies',
    initiativeMod: -1,
    challengeRating: '5',
    xpValue: 1800,
    attacks: [
      { name: 'Golpe (×2)', attackBonus: 7, reachOrRange: '1,5 m', damageDice: '2d8', damageModifier: 4, damageType: 'contundente' },
    ],
  },
  {
    id: 'troll',
    name: 'Troll',
    creatureTypeLabel: 'Gigante',
    size: 'Large',
    armorClass: 15,
    hpMax: 84,
    speedFt: 30,
    speedText: '30 pies',
    initiativeMod: 1,
    challengeRating: '5',
    xpValue: 1800,
    attacks: [
      { name: 'Mordisco', attackBonus: 7, reachOrRange: '1,5 m', damageDice: '1d6', damageModifier: 4, damageType: 'perforante' },
      { name: 'Garras (×2)', attackBonus: 7, reachOrRange: '1,5 m', damageDice: '2d6', damageModifier: 4, damageType: 'cortante' },
    ],
    notes: 'Regenera 10 PG al inicio de su turno salvo daño de fuego o ácido.',
  },

  // ---- VD 6+ ----
  {
    id: 'guiverno',
    name: 'Guiverno',
    creatureTypeLabel: 'Dragón',
    size: 'Large',
    armorClass: 13,
    hpMax: 110,
    speedFt: 80,
    speedText: '20 pies, volar 80 pies',
    initiativeMod: 0,
    challengeRating: '6',
    xpValue: 2300,
    attacks: [
      { name: 'Aguijón', attackBonus: 7, reachOrRange: '3 m', damageDice: '2d6', damageModifier: 4, damageType: 'perforante', extraDamageDice: '7d6', extraDamageType: 'veneno', notes: 'CD 15 CON mitad.' },
    ],
  },
  {
    id: 'dragon-rojo-joven',
    name: 'Dragón rojo joven',
    creatureTypeLabel: 'Dragón',
    size: 'Large',
    armorClass: 18,
    hpMax: 178,
    speedFt: 80,
    speedText: '40 pies, trepar 40 pies, volar 80 pies',
    initiativeMod: 0,
    challengeRating: '10',
    xpValue: 5900,
    attacks: [
      { name: 'Mordisco', attackBonus: 10, reachOrRange: '3 m', damageDice: '2d10', damageModifier: 6, damageType: 'perforante', extraDamageDice: '1d6', extraDamageType: 'fuego' },
    ],
  },
  {
    id: 'contemplador',
    name: 'Contemplador',
    creatureTypeLabel: 'Aberración',
    size: 'Large',
    armorClass: 18,
    hpMax: 180,
    speedFt: 20,
    speedText: '0 pies, volar 20 pies',
    initiativeMod: 2,
    challengeRating: '13',
    xpValue: 10000,
    attacks: [
      { name: 'Mordisco', attackBonus: 5, reachOrRange: '1,5 m', damageDice: '4d6', damageModifier: 0, damageType: 'perforante', notes: '+ 3 Rayos oculares (36 m).' },
    ],
  },
  {
    id: 'golem-hierro',
    name: 'Gólem de hierro',
    creatureTypeLabel: 'Constructo',
    size: 'Large',
    armorClass: 20,
    hpMax: 210,
    speedFt: 30,
    speedText: '30 pies',
    initiativeMod: -1,
    challengeRating: '16',
    xpValue: 15000,
    attacks: [
      { name: 'Espada', attackBonus: 13, reachOrRange: '3 m', damageDice: '3d10', damageModifier: 7, damageType: 'cortante' },
    ],
  },
  {
    id: 'dragon-rojo-adulto',
    name: 'Dragón rojo adulto',
    creatureTypeLabel: 'Dragón',
    size: 'Huge',
    armorClass: 19,
    hpMax: 256,
    speedFt: 80,
    speedText: '40 pies, trepar 40 pies, volar 80 pies',
    initiativeMod: 0,
    challengeRating: '17',
    xpValue: 18000,
    attacks: [
      { name: 'Mordisco', attackBonus: 14, reachOrRange: '3 m', damageDice: '2d10', damageModifier: 8, damageType: 'perforante', extraDamageDice: '2d6', extraDamageType: 'fuego' },
    ],
  },
  {
    id: 'liche',
    name: 'Liche',
    creatureTypeLabel: 'Muerto viviente',
    size: 'Medium',
    armorClass: 17,
    hpMax: 135,
    speedFt: 30,
    speedText: '30 pies',
    initiativeMod: 3,
    challengeRating: '21',
    xpValue: 33000,
    attacks: [
      { name: 'Toque paralizante', attackBonus: 12, reachOrRange: '1,5 m', damageDice: '3d6', damageModifier: 0, damageType: 'frío', notes: 'Salvación CON CD 18 o Paralizado.' },
    ],
  },
];
