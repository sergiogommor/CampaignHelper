import { MONSTERS_2024_COMPENDIUM, type MonsterTemplate } from './monsters2024.ts';

export interface DmScreenRuleItem {
  name: string;
  effect: string;
}

export interface DmScreenSection {
  id: string;
  title: string;
  items: readonly DmScreenRuleItem[];
}

export const DM_SCREEN_SECTIONS: readonly DmScreenSection[] = [
  {
    id: 'conditions',
    title: 'Condiciones D&D 2024',
    items: [
      { name: 'Agotamiento (2024)', effect: 'Niveles 1–6. Cada nivel aplica −2 a todas las pruebas d20 y −5 pies de velocidad. Nivel 6 = muerte. Descanso largo reduce 1 nivel.' },
      { name: 'Apresado', effect: 'Velocidad 0, no puedes beneficiarte de bonos de velocidad. Ataques contra ti con ventaja; tus ataques y salv. DES con desventaja.' },
      { name: 'Asustado', effect: 'Desventaja en pruebas y ataques mientras ves la fuente del miedo. No puedes acercarte voluntariamente.' },
      { name: 'Aturdido', effect: 'Incapacitado, fallas automáticamente salv. FUE y DES. Ataques contra ti tienen ventaja.' },
      { name: 'Cegado', effect: 'Fallas pruebas que requieran vista. Ataques contra ti con ventaja; tus ataques con desventaja.' },
      { name: 'Derribado', effect: 'Solo arrastrarte (coste doble) o levantarte gastando mitad de velocidad. Ataques cuerpo a cuerpo contra ti con ventaja; a distancia con desventaja.' },
      { name: 'Envenenado', effect: 'Desventaja en tiradas de ataque y pruebas de característica.' },
      { name: 'Hechizado', effect: 'No puedes atacar ni dañar al hechizador. El hechizador tiene ventaja en pruebas sociales contra ti.' },
      { name: 'Incapacitado', effect: 'Sin acciones, acciones adicionales ni reacciones. Pierdes Concentración y desventaja en Iniciativa.' },
      { name: 'Inconsciente', effect: 'Incapacitado, Derribado, sueltas lo que sostienes. Fallas FUE/DES. Ataques con ventaja; golpes a ≤1,5 m son críticos.' },
      { name: 'Invisible', effect: 'Ventaja en Iniciativa y en tus ataques; ataques contra ti con desventaja. No eres objetivo de efectos que exigen "ver".' },
      { name: 'Paralizado', effect: 'Incapacitado, no puedes moverte ni hablar. Fallas FUE/DES. Ataques con ventaja; impactos a ≤1,5 m son críticos.' },
      { name: 'Petrificado', effect: 'Transformado en piedra, peso ×10, resistencia a todo daño, inmune a veneno. Ataques con ventaja.' },
      { name: 'Concentración', effect: 'Al recibir daño: salv. CON CD max(10, floor(daño/2)), máximo CD 30.' },
    ],
  },
  {
    id: 'dc',
    title: 'Clases de Dificultad (CD)',
    items: [
      { name: 'Muy fácil', effect: 'CD 5' },
      { name: 'Fácil', effect: 'CD 10' },
      { name: 'Moderada', effect: 'CD 15' },
      { name: 'Difícil', effect: 'CD 20' },
      { name: 'Muy difícil', effect: 'CD 25' },
      { name: 'Casi imposible', effect: 'CD 30' },
    ],
  },
  {
    id: 'cover_light',
    title: 'Cobertura e Iluminación',
    items: [
      { name: 'Cobertura media', effect: '+2 a CA y salvaciones de Destreza.' },
      { name: 'Cobertura tres cuartos', effect: '+5 a CA y salvaciones de Destreza.' },
      { name: 'Cobertura total', effect: 'No puedes ser objetivo directo de ataques ni conjuros.' },
      { name: 'Luz tenue (Poca visibilidad)', effect: 'Desventaja en Percepción basada en vista.' },
      { name: 'Oscuridad total', effect: 'Ceguera total salvo visión en la oscuridad o visión verdadera.' },
      { name: 'Antorcha / Lámpara', effect: 'Luz brillante 6 m (20 pies), luz tenue 6 m adicionales.' },
    ],
  },
  {
    id: 'actions',
    title: 'Acciones y Reglas de Combate 2024',
    items: [
      { name: 'Estudiar / Influir / Buscar', effect: 'Nuevas acciones 2024: Estudiar (INT), Influir (CAR), Buscar (SAB).' },
      { name: 'Sorpresa (2024)', effect: 'Si estás sorprendido al tirar iniciativa, tienes desventaja en la tirada de iniciativa.' },
      { name: 'Maltrecho (Bloodied)', effect: 'Estado visual cuando tienes la mitad de PG máximos o menos.' },
      { name: 'Poción de curación', effect: 'D&D 2024: beber o dar una poción es Acción adicional.' },
      { name: 'Esquivar / Destrabarse / Correr', effect: 'Esquivar: ataques contra ti desventaja y salv. DES ventaja. Destrabarse: evita ataques de oportunidad.' },
      { name: 'Ayudar / Ocultarse', effect: 'Ayudar da ventaja al siguiente ataque/prueba. Ocultarse requiere sigilo CD 15.' },
    ],
  },
  {
    id: 'improvised_damage',
    title: 'Daño Improvisado (DMG 2024)',
    items: [
      { name: '1d10', effect: 'Caer en una hoguera, ser golpeado por estantería pesada.' },
      { name: '2d10', effect: 'Impacto de rayo menor, roca rodando por un túnel.' },
      { name: '4d10', effect: 'Caer en un pozo de ácido o ser golpeado por trampa de techo.' },
      { name: '10d10', effect: 'Aplastado por paredes, ser golpeado por un vagón de tren mágico.' },
      { name: 'Caída', effect: '1d6 contundente por cada 3 m (10 pies), máximo 20d6.' },
    ],
  },
  {
    id: 'prices',
    title: 'Precios Rápidos (Posada y Servicios)',
    items: [
      { name: 'Cerveza (jarra) / Comida sencilla', effect: '4 pc / 3 pp' },
      { name: 'Banquete en buena posada', effect: '1 po' },
      { name: 'Habitación (pobre / modesta / confortable)', effect: '1 pp / 5 pp / 8 pp por noche' },
      { name: 'Establo para caballo (día)', effect: '5 pp' },
      { name: 'Poción de curación (2d4+2)', effect: '50 po' },
      { name: 'Carruaje o pasaje en barco', effect: '3 pc a 1 pp por milla' },
    ],
  },
];

export const NPC_CULTURES = ['humana', 'enana', 'elfica', 'gnoma', 'orca', 'exotica'] as const;
export type NpcCulture = (typeof NPC_CULTURES)[number];

export const NPC_CULTURE_LABELS: Readonly<Record<NpcCulture, string>> = {
  humana: 'Humana',
  enana: 'Enana',
  elfica: 'Élfica',
  gnoma: 'Gnoma / Mediana',
  orca: 'Orca / Goliat',
  exotica: 'Exótica / Tiefling',
};

const NAMES_BY_CULTURE: Readonly<Record<NpcCulture, { first: readonly string[]; last: readonly string[] }>> = {
  humana: {
    first: ['Aldric', 'Mira', 'Bram', 'Elena', 'Tomas', 'Sera', 'Dorian', 'Nadia', 'Garrick', 'Lucía'],
    last: ['Valen', 'Corvo', 'Herrero', 'Montes', 'Bruma', 'Alba', 'Piedra', 'Salazar'],
  },
  enana: {
    first: ['Thrain', 'Brynja', 'Durin', 'Kilda', 'Balin', 'Hilda', 'Torin', 'Runa'],
    last: ['Escudoférreo', 'Barbarroja', 'Yunquedorado', 'Martilloalto', 'Pétreo', 'Hundemina'],
  },
  elfica: {
    first: ['Aelindor', 'Lyra', 'Thalios', 'Syla', 'Faelar', 'Naeris', 'Caelum', 'Vanya'],
    last: ['Vientonoche', 'Hojaplata', 'Sombraestelar', 'Brisaverde', 'Cantoalba', 'Rocío'],
  },
  gnoma: {
    first: ['Pip', 'Bibble', 'Zook', 'Lidda', 'Milo', 'Tilly', 'Wrenn', 'Cora'],
    last: ['Engranaje', 'Chispaluz', 'Pieveloz', 'Tarrobajo', 'Hojatierna', 'Cuentacobres'],
  },
  orca: {
    first: ['Grog', 'Mogra', 'Kael', 'Shaga', 'Thokk', 'Yura', 'Ruk', 'Brena'],
    last: ['Rompehuesos', 'Cumbrefría', 'Colmilloverde', 'Puñotrueno', 'Cicatriz'],
  },
  exotica: {
    first: ['Zariel', 'Nyx', 'Malakor', 'Vesper', 'Kaelen', 'Saffron', 'Azriel', 'Lumina'],
    last: ['Ceniza', 'Veloastral', 'Escamaroja', 'Susurro', 'Selloeterno'],
  },
};

const NPC_ROLES = [
  'Posadero cansado',
  'Mercader de reliquias',
  'Guardia de la puerta',
  'Erudito distraído',
  'Herrero perfeccionista',
  'Espía encubierto',
  'Boticaria misteriosa',
  'Sacerdote ambulante',
  'Capitán de caravana',
  'Juglar con deudas',
];

const NPC_TRAITS = [
  'Habla en susurros cuando menciona a los nobles.',
  'Tamborilea los dedos sobre un medallón oxidado.',
  'Desconfía de la magia pero adora las historias.',
  'Siempre tiene una tetera caliente lista para visitas.',
  'Se ríe nervioso cuando escucha el nombre del rey.',
  'Anota cada deuda en un pequeño cuaderno de cuero.',
  'Lleva una cicatriz en forma de runa en la muñeca.',
  'Colecciona monedas de reinos ya desaparecidos.',
];

const NPC_HOOKS = [
  'Perdió un cargamento valioso en las ruinas del norte.',
  'Escuchó ruidos extraños bajo el sótano la noche anterior.',
  'Ofrece un mapa viejo a cambio de escoltar a su sobrino.',
  'Busca quien descifre una carta sellada con lacre negro.',
  'Sospecha que un miembro de la guardia trabaja para bandidos.',
  'Necesita un ingrediente raro que solo crece junto al río.',
];

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export interface GeneratedNpc {
  name: string;
  culture: NpcCulture;
  role: string;
  trait: string;
  hook: string;
}

export function generateRandomNpc(culture: NpcCulture): GeneratedNpc {
  const pool = NAMES_BY_CULTURE[culture];
  return {
    name: `${pick(pool.first)} ${pick(pool.last)}`,
    culture,
    role: pick(NPC_ROLES),
    trait: pick(NPC_TRAITS),
    hook: pick(NPC_HOOKS),
  };
}

export const CR_TIERS = ['0-4', '5-10', '11-16', '17+'] as const;
export type CrTier = (typeof CR_TIERS)[number];

const MAGIC_ITEMS_BY_TIER: Readonly<Record<CrTier, readonly string[]>> = {
  '0-4': [
    'Poción de curación (2d4+2)',
    'Pergamino de Proyectil mágico',
    'Bolsa de contención',
    'Capa de elvenkind',
    'Gafas nocturnas',
    'Daga +1',
  ],
  '5-10': [
    'Poción de curación mayor (4d4+4)',
    'Armadura +1',
    'Escudo +1',
    'Anillo de protección',
    'Varita de bolas de fuego',
    'Espada flamígera',
  ],
  '11-16': [
    'Arma +2',
    'Capa de desplazamiento',
    'Cinturón de fuerza de gigante de escarcha',
    'Bastón de poder',
    'Poción de curación superior (8d4+8)',
  ],
  '17+': [
    'Arma +3',
    'Armadura +2',
    'Anillo de tres deseos',
    'Vengadora Sagrada',
    'Túnica del archimago',
  ],
};

export interface GeneratedTreasure {
  tier: CrTier;
  coins: { cp: number; sp: number; ep: number; gp: number; pp: number };
  items: string[];
}

export function generateTreasureHoard2024(tier: CrTier): GeneratedTreasure {
  const rand = (min: number, max: number) =>
    Math.floor(Math.random() * (max - min + 1)) + min;

  const coins =
    tier === '0-4'
      ? { cp: rand(20, 120), sp: rand(10, 60), ep: 0, gp: rand(25, 180), pp: 0 }
      : tier === '5-10'
        ? { cp: 0, sp: rand(100, 400), ep: 0, gp: rand(350, 1400), pp: rand(10, 60) }
        : tier === '11-16'
          ? { cp: 0, sp: 0, ep: 0, gp: rand(2000, 6500), pp: rand(120, 450) }
          : { cp: 0, sp: 0, ep: 0, gp: rand(8000, 22000), pp: rand(500, 2000) };

  const pool = MAGIC_ITEMS_BY_TIER[tier];
  const itemCount = tier === '0-4' ? rand(1, 2) : rand(2, 3);
  const picked = new Set<string>();
  while (picked.size < Math.min(itemCount, pool.length)) {
    picked.add(pick(pool));
  }

  return { tier, coins, items: Array.from(picked) };
}

export const ENCOUNTER_ENVIRONMENTS = ['forest', 'dungeon', 'cavern', 'city'] as const;
export type EncounterEnvironment = (typeof ENCOUNTER_ENVIRONMENTS)[number];

export const ENVIRONMENT_LABELS: Readonly<Record<EncounterEnvironment, string>> = {
  forest: 'Bosque / Camino',
  dungeon: 'Mazmorra / Ruinas',
  cavern: 'Caverna subterránea',
  city: 'Ciudad / Taberna',
};

const ENV_MONSTER_IDS: Readonly<Record<EncounterEnvironment, readonly string[]>> = {
  forest: ['goblin', 'lobo-terrible', 'oso-lechuza', 'osgo', 'bandido', 'jefe-goblin'],
  dungeon: ['esqueleto', 'zombi', 'hobgoblin', 'osgo', 'cubo-gelatinoso', 'mimico'],
  cavern: ['goblin', 'osgo', 'flumph', 'lobo-terrible', 'ogro', 'trol'],
  city: ['bandido', 'guardia', 'cultista', 'espia', 'asesino', 'mago'],
};

export interface GeneratedEncounter {
  environment: EncounterEnvironment;
  title: string;
  monsters: Array<{ template: MonsterTemplate; quantity: number }>;
  totalXp: number;
}

export function generateEnvironmentEncounter(
  env: EncounterEnvironment,
  avgPartyLevel: number,
): GeneratedEncounter {
  const preferredIds = ENV_MONSTER_IDS[env];
  const matching = MONSTERS_2024_COMPENDIUM.filter((m) => preferredIds.includes(m.id));
  const fallbackPool = matching.length > 0 ? matching : MONSTERS_2024_COMPENDIUM.slice(0, 10);

  const maxXp = avgPartyLevel <= 2 ? 200 : avgPartyLevel <= 5 ? 700 : avgPartyLevel <= 10 ? 2000 : 5000;
  const filtered = fallbackPool.filter((m) => m.xpValue <= maxXp);
  const pool = filtered.length > 0 ? filtered : fallbackPool;

  const primary = pick(pool);
  const qty1 = Math.max(1, Math.min(4, Math.floor((maxXp * 0.7) / Math.max(25, primary.xpValue))));
  const result: Array<{ template: MonsterTemplate; quantity: number }> = [
    { template: primary, quantity: qty1 },
  ];

  const remainingXp = maxXp - primary.xpValue * qty1;
  const secondaryCandidates = pool.filter((m) => m.id !== primary.id && m.xpValue <= remainingXp);
  if (secondaryCandidates.length > 0 && Math.random() > 0.35) {
    const sec = pick(secondaryCandidates);
    result.push({ template: sec, quantity: 1 });
  }

  const totalXp = result.reduce((sum, entry) => sum + entry.template.xpValue * entry.quantity, 0);
  const titles: Readonly<Record<EncounterEnvironment, readonly string[]>> = {
    forest: ['Emboscada en la espesura', 'Rastros junto al arroyo', 'Claro silencioso'],
    dungeon: ['Guardia de la cámara', 'Trampa en la cripta', 'Eco tras la verja'],
    cavern: ['Paso del abismo', 'Estalactitas inquietas', 'Sombra de la gruta'],
    city: ['Reyerta en el callejón', 'Intrusos en la posada', 'Ronda nocturna'],
  };

  return {
    environment: env,
    title: pick(titles[env]),
    monsters: result,
    totalXp,
  };
}

export interface GeneratedTavernWeather {
  tavernName: string;
  specialty: string;
  rumor: string;
  weather: string;
  timeOfDay: string;
}

export function generateTavernAndWeather(): GeneratedTavernWeather {
  const adj = ['Dormido', 'Dorado', 'Tuerto', 'Humeante', 'Cantor', 'Errante'];
  const noun = ['Dragón', 'Ciervo', 'Yunque', 'Cáliz', 'Lobo', 'Farol'];
  const specialties = [
    'Estofado de jabalí con pan de centeno',
    'Hidromiel especiada de la sierra',
    'Empanada de trucha y hierbas amargas',
    'Cerveza negra enana envejecida',
  ];
  const rumors = [
    'La campana de la torre norte repicó sola a medianoche.',
    'Un comerciante pagó ayer con monedas anteriores al último imperio.',
    'Alguien vio luces azules flotando sobre el cementerio viejo.',
    'Se busca grupo discreto para recuperar un cofre del río.',
  ];
  const weathers = [
    'Despejado con brisa fresca',
    'Niebla baja que reduce la visibilidad',
    'Lluvia fina persistente',
    'Nubes oscuras y truenos lejanos',
    'Nieve ligera sobre los tejados',
  ];
  const times = ['Amanecer', 'Mediodía', 'Atardecer', 'Crepúsculo', 'Medianoche'];

  return {
    tavernName: `El ${pick(noun)} ${pick(adj)}`,
    specialty: pick(specialties),
    rumor: pick(rumors),
    weather: pick(weathers),
    timeOfDay: pick(times),
  };
}
