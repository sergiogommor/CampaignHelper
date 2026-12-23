import type { ClassResource, SpellSchool } from '../domain/schemas.ts';

export interface SpellTemplate {
  id: string;
  name: string;
  level: number;
  school: SpellSchool;
  castingTime: string;
  range: string;
  duration: string;
  concentration: boolean;
  ritual: boolean;
  damageDice?: string;
  damageType?: string;
  summary: string;
}

/**
 * Compendio offline de conjuros esenciales D&D 5e / 2024 en español (trucos a nivel 9).
 */
export const SPELLS_2024_COMPENDIUM: readonly SpellTemplate[] = [
  // Trucos (0)
  {
    id: 'descarga-fuego',
    name: 'Descarga de fuego',
    level: 0,
    school: 'evocation',
    castingTime: '1 acción',
    range: '36 m',
    duration: 'Instantánea',
    concentration: false,
    ritual: false,
    damageDice: '1d10',
    damageType: 'fuego',
    summary: 'Ataque de conjuro a distancia contra una criatura u objeto. Inflige 1d10 de daño de fuego (escala a niveles 5, 11 y 17).',
  },
  {
    id: 'rayo-escarcha',
    name: 'Rayo de escarcha',
    level: 0,
    school: 'evocation',
    castingTime: '1 acción',
    range: '18 m',
    duration: 'Instantánea',
    concentration: false,
    ritual: false,
    damageDice: '1d8',
    damageType: 'frío',
    summary: 'Ataque de conjuro a distancia. Inflige 1d8 de daño de frío y reduce la velocidad del objetivo en 3 m hasta tu próximo turno.',
  },
  {
    id: 'estallido-sobrenatural',
    name: 'Estallido sobrenatural',
    level: 0,
    school: 'evocation',
    castingTime: '1 acción',
    range: '36 m',
    duration: 'Instantánea',
    concentration: false,
    ritual: false,
    damageDice: '1d10',
    damageType: 'fuerza',
    summary: 'Un haz de energía crepitante inflige 1d10 de daño de fuerza (haz extra en niveles 5, 11 y 17).',
  },
  {
    id: 'llama-sagrada',
    name: 'Llama sagrada',
    level: 0,
    school: 'evocation',
    castingTime: '1 acción',
    range: '18 m',
    duration: 'Instantánea',
    concentration: false,
    ritual: false,
    damageDice: '1d8',
    damageType: 'radiante',
    summary: 'Salvación de Destreza o 1d8 de daño radiante. La cobertura no otorga bonificador.',
  },
  {
    id: 'luz',
    name: 'Luz',
    level: 0,
    school: 'evocation',
    castingTime: '1 acción',
    range: 'Toque',
    duration: '1 hora',
    concentration: false,
    ritual: false,
    summary: 'Un objeto emite luz brillante en 6 m y luz tenue en 6 m adicionales.',
  },
  {
    id: 'mano-mago',
    name: 'Mano de mago',
    level: 0,
    school: 'conjuration',
    castingTime: '1 acción',
    range: '9 m',
    duration: '1 minuto',
    concentration: false,
    ritual: false,
    summary: 'Una mano espectral manipula objetos de hasta 5 kg, abre puertas sin cerrar con llave o vierte frascos.',
  },
  // Nivel 1
  {
    id: 'escudo',
    name: 'Escudo',
    level: 1,
    school: 'abjuration',
    castingTime: '1 reacción',
    range: 'Personal',
    duration: '1 ronda',
    concentration: false,
    ritual: false,
    summary: 'Obtienes +5 a tu CA hasta el inicio de tu próximo turno y anulas Proyectil mágico.',
  },
  {
    id: 'proyectil-magico',
    name: 'Proyectil mágico',
    level: 1,
    school: 'evocation',
    castingTime: '1 acción',
    range: '36 m',
    duration: 'Instantánea',
    concentration: false,
    ritual: false,
    damageDice: '3d4+3',
    damageType: 'fuerza',
    summary: 'Creas 3 dardos de fuerza que impactan automáticamente infligiendo 1d4+1 cada uno.',
  },
  {
    id: 'curar-heridas',
    name: 'Curar heridas',
    level: 1,
    school: 'abjuration',
    castingTime: '1 acción',
    range: 'Toque',
    duration: 'Instantánea',
    concentration: false,
    ritual: false,
    damageDice: '2d8',
    damageType: 'curación',
    summary: 'D&D 2024: una criatura recupera 2d8 + tu modificador de aptitud mágica en PG.',
  },
  {
    id: 'palabra-curacion',
    name: 'Palabra de curación',
    level: 1,
    school: 'abjuration',
    castingTime: '1 acción adicional',
    range: '18 m',
    duration: 'Instantánea',
    concentration: false,
    ritual: false,
    damageDice: '2d4',
    damageType: 'curación',
    summary: 'D&D 2024: una criatura a distancia recupera 2d4 + modificador de aptitud mágica en PG.',
  },
  {
    id: 'onda-atronadora',
    name: 'Onda atronadora',
    level: 1,
    school: 'evocation',
    castingTime: '1 acción',
    range: 'Personal (cubo 4,5 m)',
    duration: 'Instantánea',
    concentration: false,
    ritual: false,
    damageDice: '2d8',
    damageType: 'trueno',
    summary: 'Salvación de Constitución o 2d8 de trueno y empujón de 3 m (mitad si supera).',
  },
  {
    id: 'bendicion',
    name: 'Bendición',
    level: 1,
    school: 'enchantment',
    castingTime: '1 acción',
    range: '9 m',
    duration: 'Concentración, 1 min',
    concentration: true,
    ritual: false,
    summary: 'Hasta 3 criaturas suman 1d4 a sus tiradas de ataque y de salvación.',
  },
  {
    id: 'marca-cazador',
    name: 'Marca del cazador',
    level: 1,
    school: 'divination',
    castingTime: '1 acción adicional',
    range: '27 m',
    duration: 'Concentración, 1 hora',
    concentration: true,
    ritual: false,
    damageDice: '1d6',
    damageType: 'fuerza',
    summary: 'Infliges +1d6 de daño de fuerza adicional con ataques de arma contra la presa y ventaja al rastrearla.',
  },
  {
    id: 'maleficio',
    name: 'Maleficio',
    level: 1,
    school: 'enchantment',
    castingTime: '1 acción adicional',
    range: '27 m',
    duration: 'Concentración, 1 hora',
    concentration: true,
    ritual: false,
    damageDice: '1d6',
    damageType: 'necrótico',
    summary: 'Infliges +1d6 necrótico adicional por impacto y desventaja en pruebas de un atributo elegido.',
  },
  {
    id: 'dormir',
    name: 'Dormir',
    level: 1,
    school: 'enchantment',
    castingTime: '1 acción',
    range: '18 m',
    duration: 'Concentración, 1 min',
    concentration: true,
    ritual: false,
    summary: 'D&D 2024: esfera de 1,5 m; salvación de Sabiduría o las criaturas quedan Incapacitadas e Inconscientes.',
  },
  {
    id: 'detectar-magia',
    name: 'Detectar magia',
    level: 1,
    school: 'divination',
    castingTime: '1 acción',
    range: 'Personal (9 m)',
    duration: 'Concentración, 10 min',
    concentration: true,
    ritual: true,
    summary: 'Percibes la presencia de magia y su escuela en un radio de 9 m.',
  },
  // Nivel 2
  {
    id: 'paso-brumoso',
    name: 'Paso brumoso',
    level: 2,
    school: 'conjuration',
    castingTime: '1 acción adicional',
    range: 'Personal',
    duration: 'Instantánea',
    concentration: false,
    ritual: false,
    summary: 'Te teletransportas hasta 9 m a un espacio desocupado que puedas ver.',
  },
  {
    id: 'arma-espiritual',
    name: 'Arma espiritual',
    level: 2,
    school: 'evocation',
    castingTime: '1 acción adicional',
    range: '18 m',
    duration: 'Concentración, 1 min',
    concentration: true,
    ritual: false,
    damageDice: '1d8',
    damageType: 'fuerza',
    summary: 'D&D 2024: arma espectral flotante que golpea por 1d8 + mod. de aptitud mágica (requiere Concentración).',
  },
  {
    id: 'invisibilidad',
    name: 'Invisibilidad',
    level: 2,
    school: 'illusion',
    castingTime: '1 acción',
    range: 'Toque',
    duration: 'Concentración, 1 hora',
    concentration: true,
    ritual: false,
    summary: 'Una criatura se vuelve Invisible hasta que ataque, inflija daño o lance un conjuro.',
  },
  {
    id: 'estallar',
    name: 'Estallar',
    level: 2,
    school: 'evocation',
    castingTime: '1 acción',
    range: '18 m',
    duration: 'Instantánea',
    concentration: false,
    ritual: false,
    damageDice: '3d8',
    damageType: 'trueno',
    summary: 'Esfera de 3 m; salvación de Constitución o 3d8 de daño de trueno (mitad si supera).',
  },
  {
    id: 'telarana',
    name: 'Telaraña',
    level: 2,
    school: 'conjuration',
    castingTime: '1 acción',
    range: '18 m',
    duration: 'Concentración, 1 hora',
    concentration: true,
    ritual: false,
    summary: 'Cubo de 6 m de terreno difícil; salvación de Destreza o estado Apresado.',
  },
  {
    id: 'sugestion',
    name: 'Sugestión',
    level: 2,
    school: 'enchantment',
    castingTime: '1 acción',
    range: '9 m',
    duration: 'Concentración, 8 horas',
    concentration: true,
    ritual: false,
    summary: 'Una criatura que pueda oírte debe superar Sabiduría o seguir una instrucción razonable.',
  },
  // Nivel 3
  {
    id: 'bola-de-fuego',
    name: 'Bola de fuego',
    level: 3,
    school: 'evocation',
    castingTime: '1 acción',
    range: '45 m',
    duration: 'Instantánea',
    concentration: false,
    ritual: false,
    damageDice: '8d6',
    damageType: 'fuego',
    summary: 'Esfera de 6 m de radio; salvación de Destreza o 8d6 de daño de fuego (mitad si supera).',
  },
  {
    id: 'relampago',
    name: 'Relámpago',
    level: 3,
    school: 'evocation',
    castingTime: '1 acción',
    range: 'Personal (línea 30 m)',
    duration: 'Instantánea',
    concentration: false,
    ritual: false,
    damageDice: '8d6',
    damageType: 'relámpago',
    summary: 'Línea de 30 m × 1,5 m; salvación de Destreza o 8d6 de daño de relámpago.',
  },
  {
    id: 'contrahechizo',
    name: 'Contrahechizo',
    level: 3,
    school: 'abjuration',
    castingTime: '1 reacción',
    range: '18 m',
    duration: 'Instantánea',
    concentration: false,
    ritual: false,
    summary: 'D&D 2024: el lanzador objetivo supera salvación de Constitución o su conjuro falla sin gastar el espacio.',
  },
  {
    id: 'espiritus-guardianes',
    name: 'Espíritus guardianes',
    level: 3,
    school: 'conjuration',
    castingTime: '1 acción',
    range: 'Personal (emanación 4,5 m)',
    duration: 'Concentración, 10 min',
    concentration: true,
    ritual: false,
    damageDice: '3d8',
    damageType: 'radiante',
    summary: 'Enemigos en 4,5 m tienen velocidad reducida a la mitad y sufren 3d8 radiante o necrótico (salv. Sabiduría).',
  },
  {
    id: 'revivificar',
    name: 'Revivificar',
    level: 3,
    school: 'necromancy',
    castingTime: '1 acción',
    range: 'Toque',
    duration: 'Instantánea',
    concentration: false,
    ritual: false,
    summary: 'Devuelve a la vida con 1 PG a una criatura muerta hace 1 minuto o menos (diamantes 300 po).',
  },
  {
    id: 'volar',
    name: 'Volar',
    level: 3,
    school: 'transmutation',
    castingTime: '1 acción',
    range: 'Toque',
    duration: 'Concentración, 10 min',
    concentration: true,
    ritual: false,
    summary: 'Una criatura obtiene velocidad de vuelo de 18 m (60 pies).',
  },
  // Nivel 4
  {
    id: 'polimorfar',
    name: 'Polimorfar',
    level: 4,
    school: 'transmutation',
    castingTime: '1 acción',
    range: '18 m',
    duration: 'Concentración, 1 hora',
    concentration: true,
    ritual: false,
    summary: 'Transforma una criatura en una bestia de VD igual o menor a su nivel/VD (salv. Sabiduría).',
  },
  {
    id: 'destierro',
    name: 'Destierro',
    level: 4,
    school: 'abjuration',
    castingTime: '1 acción',
    range: '9 m',
    duration: 'Concentración, 1 min',
    concentration: true,
    ritual: false,
    summary: 'Salvación de Carisma o la criatura es enviada a un semiplano inofensivo o a su plano natal.',
  },
  {
    id: 'puerta-dimensional',
    name: 'Puerta dimensional',
    level: 4,
    school: 'conjuration',
    castingTime: '1 acción',
    range: '150 m',
    duration: 'Instantánea',
    concentration: false,
    ritual: false,
    summary: 'Te teletransportas hasta 150 m junto con una criatura voluntaria.',
  },
  // Nivel 5
  {
    id: 'cono-de-frio',
    name: 'Cono de frío',
    level: 5,
    school: 'evocation',
    castingTime: '1 acción',
    range: 'Personal (cono 18 m)',
    duration: 'Instantánea',
    concentration: false,
    ritual: false,
    damageDice: '8d8',
    damageType: 'frío',
    summary: 'Cono de 18 m; salvación de Constitución o 8d8 de daño de frío (mitad si supera).',
  },
  {
    id: 'muro-de-fuerza',
    name: 'Muro de fuerza',
    level: 5,
    school: 'evocation',
    castingTime: '1 acción',
    range: '36 m',
    duration: 'Concentración, 10 min',
    concentration: true,
    ritual: false,
    summary: 'Muro invisible e indestructible en forma de cúpula, esfera o paneles planos.',
  },
  {
    id: 'curar-en-masa',
    name: 'Curar heridas en masa',
    level: 5,
    school: 'abjuration',
    castingTime: '1 acción',
    range: '18 m',
    duration: 'Instantánea',
    concentration: false,
    ritual: false,
    damageDice: '5d8',
    damageType: 'curación',
    summary: 'Hasta 6 criaturas recuperan 5d8 + modificador de aptitud mágica en PG.',
  },
  // Nivel 6-9
  {
    id: 'desintegrar',
    name: 'Desintegrar',
    level: 6,
    school: 'transmutation',
    castingTime: '1 acción',
    range: '18 m',
    duration: 'Instantánea',
    concentration: false,
    ritual: false,
    damageDice: '10d6+40',
    damageType: 'fuerza',
    summary: 'Salvación de Destreza o 10d6+40 de fuerza; si llega a 0 PG se convierte en polvo.',
  },
  {
    id: 'cadena-relampagos',
    name: 'Cadena de relámpagos',
    level: 6,
    school: 'evocation',
    castingTime: '1 acción',
    range: '45 m',
    duration: 'Instantánea',
    concentration: false,
    ritual: false,
    damageDice: '10d8',
    damageType: 'relámpago',
    summary: 'Rayo principal más 3 saltos secundarios; salv. de Destreza o 10d8 de relámpago.',
  },
  {
    id: 'dedo-de-la-muerte',
    name: 'Dedo de la muerte',
    level: 7,
    school: 'necromancy',
    castingTime: '1 acción',
    range: '18 m',
    duration: 'Instantánea',
    concentration: false,
    ritual: false,
    damageDice: '7d8+30',
    damageType: 'necrótico',
    summary: 'Salvación de Constitución o 7d8+30 de daño necrótico; levanta zombi si mata a un humanoide.',
  },
  {
    id: 'lluvia-meteoritos',
    name: 'Lluvia de meteoritos',
    level: 9,
    school: 'evocation',
    castingTime: '1 acción',
    range: '1,6 km',
    duration: 'Instantánea',
    concentration: false,
    ritual: false,
    damageDice: '40d6',
    damageType: 'fuego y contundente',
    summary: 'Cuatro esferas de 12 m de radio; 20d6 fuego + 20d6 contundente (salvación de Destreza mitad).',
  },
  {
    id: 'deseo',
    name: 'Deseo',
    level: 9,
    school: 'conjuration',
    castingTime: '1 acción',
    range: 'Personal',
    duration: 'Instantánea',
    concentration: false,
    ritual: false,
    summary: 'El conjuro más poderoso: replica cualquier conjuro de nivel 8 o inferior o altera la realidad.',
  },
];

/**
 * Genera los recursos rastreables típicos de D&D 5e / 2024 según clase y nivel.
 */
export function buildDefaultClassResources(className: string, level: number): ClassResource[] {
  const c = className.toLowerCase();
  const lvl = Math.max(1, Math.min(20, Math.floor(level)));
  const pb = Math.ceil(lvl / 4) + 1;
  const list: ClassResource[] = [];

  if (c.includes('bárbar') || c.includes('barbar')) {
    const rages = lvl >= 17 ? 6 : lvl >= 12 ? 5 : lvl >= 6 ? 4 : lvl >= 3 ? 3 : 2;
    list.push({ id: `res_rage`, name: 'Furia', current: rages, max: rages, rechargeOn: 'long_rest' });
  }
  if (c.includes('guerrer') || c.includes('fighter')) {
    const sw = lvl >= 10 ? 4 : lvl >= 4 ? 3 : 2;
    list.push({ id: `res_second_wind`, name: 'Toma de Aliento', current: sw, max: sw, rechargeOn: 'short_rest' });
    if (lvl >= 2) {
      const surge = lvl >= 17 ? 2 : 1;
      list.push({ id: `res_action_surge`, name: 'Oleada de Acción', current: surge, max: surge, rechargeOn: 'short_rest' });
    }
  }
  if (c.includes('monje') || c.includes('monk')) {
    if (lvl >= 2) {
      list.push({ id: `res_focus`, name: 'Puntos de Enfoque (Ki)', current: lvl, max: lvl, rechargeOn: 'short_rest' });
    }
  }
  if (c.includes('hechicer') || c.includes('sorcerer')) {
    if (lvl >= 2) {
      list.push({ id: `res_sorc_pts`, name: 'Puntos de Hechicería', current: lvl, max: lvl, rechargeOn: 'long_rest' });
    }
    list.push({ id: `res_innate_sorc`, name: 'Hechicería Innata', current: 2, max: 2, rechargeOn: 'long_rest' });
  }
  if (c.includes('clérig') || c.includes('cleric')) {
    if (lvl >= 2) {
      const ch = lvl >= 18 ? 4 : lvl >= 6 ? 3 : 2;
      list.push({ id: `res_channel_div`, name: 'Canalizar Divinidad', current: ch, max: ch, rechargeOn: 'short_rest' });
    }
  }
  if (c.includes('palad')) {
    list.push({ id: `res_lay_hands`, name: 'Imposición de Manos (PG)', current: lvl * 5, max: lvl * 5, rechargeOn: 'long_rest' });
    if (lvl >= 3) {
      const ch = lvl >= 11 ? 3 : 2;
      list.push({ id: `res_channel_oath`, name: 'Canalizar Divinidad', current: ch, max: ch, rechargeOn: 'short_rest' });
    }
  }
  if (c.includes('bardo') || c.includes('bard')) {
    const bi = Math.max(2, pb);
    list.push({
      id: `res_bardic_insp`,
      name: 'Inspiración Bárdica',
      current: bi,
      max: bi,
      rechargeOn: lvl >= 5 ? 'short_rest' : 'long_rest',
    });
  }
  if (c.includes('druida') || c.includes('druid')) {
    if (lvl >= 2) {
      const ws = lvl >= 17 ? 4 : lvl >= 6 ? 3 : 2;
      list.push({ id: `res_wild_shape`, name: 'Forma Salvaje', current: ws, max: ws, rechargeOn: 'short_rest' });
    }
  }
  if (c.includes('brujo') || c.includes('warlock')) {
    list.push({ id: `res_magical_cunning`, name: 'Astucia Mágica', current: 1, max: 1, rechargeOn: 'long_rest' });
  }
  if (c.includes('explorador') || c.includes('ranger')) {
    list.push({ id: `res_favored_enemy`, name: 'Marca del Cazador gratis', current: Math.max(2, pb), max: Math.max(2, pb), rechargeOn: 'long_rest' });
  }
  if (c.includes('mago') || c.includes('wizard')) {
    list.push({ id: `res_arcane_rec`, name: 'Recuperación Arcana', current: 1, max: 1, rechargeOn: 'long_rest' });
  }
  if (c.includes('artífice') || c.includes('artificer')) {
    if (lvl >= 7) {
      list.push({ id: `res_flash_genius`, name: 'Destello de Genio', current: Math.max(2, pb), max: Math.max(2, pb), rechargeOn: 'long_rest' });
    }
    list.push({ id: `res_infusions`, name: 'Infusiones activas', current: Math.max(2, Math.floor(lvl / 2)), max: Math.max(2, Math.floor(lvl / 2)), rechargeOn: 'long_rest' });
  }
  if (c.includes('psion') || c.includes('psión')) {
    list.push({ id: `res_psi_dice`, name: 'Dados Psiónicos', current: pb * 2, max: pb * 2, rechargeOn: 'long_rest' });
  }
  if (c.includes('blood hunter') || c.includes('cazador de sangre')) {
    const mc = lvl >= 18 ? 4 : lvl >= 13 ? 3 : lvl >= 6 ? 2 : 1;
    list.push({ id: `res_blood_maledict`, name: 'Maldición de Sangre', current: mc, max: mc, rechargeOn: 'short_rest' });
  }
  if (c.includes('pugilist') || c.includes('pugilista')) {
    list.push({ id: `res_moxie`, name: 'Moxie (Descaro)', current: Math.max(2, lvl), max: Math.max(2, lvl), rechargeOn: 'short_rest' });
  }
  if (c.includes('gunslinger') || c.includes('pistolero')) {
    list.push({ id: `res_grit`, name: 'Puntos de Agallas (Grit)', current: Math.max(2, pb), max: Math.max(2, pb), rechargeOn: 'short_rest' });
  }

  if (list.length === 0) {
    list.push({
      id: `res_class_pool`,
      name: 'Recurso de Clase',
      current: pb,
      max: pb,
      rechargeOn: 'short_rest',
    });
  }

  return list;
}
