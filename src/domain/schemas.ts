import { z } from 'zod';

/**
 * Versión actual del esquema oficial JSON portátil.
 * Incrementar cuando se introduzcan cambios incompatibles para ejecutar migraciones.
 */
export const CURRENT_SCHEMA_VERSION = 1 as const;

export const VisibilitySchema = z.enum(['public', 'dm_only']);
export type Visibility = z.infer<typeof VisibilitySchema>;

export const SystemEditionSchema = z.enum(['5e-2014', '5e-2024']);
export type SystemEdition = z.infer<typeof SystemEditionSchema>;

export const CampaignRoleSchema = z.enum(['dm', 'player']);
export type CampaignRole = z.infer<typeof CampaignRoleSchema>;

export const LoreCategorySchema = z.enum([
  'npc',
  'faction',
  'location',
  'deity',
  'item',
  'lore',
]);
export type LoreCategory = z.infer<typeof LoreCategorySchema>;

export const QuestStatusSchema = z.enum(['active', 'completed', 'failed']);
export type QuestStatus = z.infer<typeof QuestStatusSchema>;

export const CharacterKindSchema = z.enum(['pc', 'companion', 'npc_sheet']);
export type CharacterKind = z.infer<typeof CharacterKindSchema>;

export const ClassSourceSchema = z.enum([
  'phb2024',
  'expansion_2024',
  'partnered_blood_hunter',
  'featured_third_party',
  'third_party',
  'custom',
]);
export type ClassSource = z.infer<typeof ClassSourceSchema>;

export const CreatureTypeSchema = z.enum([
  'humanoid',
  'construct',
  'fey',
  'aberration',
  'ooze',
  'monstrosity',
  'undead',
]);
export type CreatureType = z.infer<typeof CreatureTypeSchema>;

export const WeaponCategorySchema = z.enum([
  'simple_melee',
  'simple_ranged',
  'martial_melee',
  'martial_ranged',
]);
export type WeaponCategory = z.infer<typeof WeaponCategorySchema>;

export const ArmorCategorySchema = z.enum(['light', 'medium', 'heavy', 'shield']);
export type ArmorCategory = z.infer<typeof ArmorCategorySchema>;

export const CharacterSizeSchema = z.enum(['Small', 'Medium']);
export type CharacterSize = z.infer<typeof CharacterSizeSchema>;

export const AbilityKeySchema = z.enum(['str', 'dex', 'con', 'int', 'wis', 'cha']);
export type AbilityKey = z.infer<typeof AbilityKeySchema>;

export const SkillKeySchema = z.enum([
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
]);
export type SkillKey = z.infer<typeof SkillKeySchema>;

export const ProficiencyLevelSchema = z.enum(['none', 'proficient', 'expertise']);
export type ProficiencyLevel = z.infer<typeof ProficiencyLevelSchema>;

export const ConditionSchema = z.enum([
  'blinded',
  'charmed',
  'deafened',
  'exhaustion',
  'frightened',
  'grappled',
  'incapacitated',
  'invisible',
  'paralyzed',
  'petrified',
  'poisoned',
  'prone',
  'restrained',
  'stunned',
  'unconscious',
  'concentrating',
]);
export type Condition = z.infer<typeof ConditionSchema>;

const IsoDateTimeSchema = z.string().min(10).max(40);
const NonEmptyIdSchema = z.string().min(1).max(120);

export const CurrencySchema = z.object({
  cp: z.number().int().min(0).default(0),
  sp: z.number().int().min(0).default(0),
  ep: z.number().int().min(0).default(0),
  gp: z.number().int().min(0).default(0),
  pp: z.number().int().min(0).default(0),
});
export type Currency = z.infer<typeof CurrencySchema>;
export type CurrencyKey = keyof Currency;

export interface CurrencyMetadataItem {
  key: CurrencyKey;
  code: string;
  name: string;
  shortName: string;
  rateLabel: string;
  description: string;
  goldFactor: number;
}

export const CURRENCY_METADATA: ReadonlyArray<CurrencyMetadataItem> = [
  {
    key: 'pp',
    code: 'PPT',
    name: 'Piezas de platino',
    shortName: 'Platino',
    rateLabel: '1 PPT = 10 PO',
    description: 'Moneda de platino de gran valor: 1 PPT equivale a 10 piezas de oro (1.000 PC).',
    goldFactor: 10,
  },
  {
    key: 'gp',
    code: 'PO',
    name: 'Piezas de oro',
    shortName: 'Oro',
    rateLabel: '1 PO (base)',
    description: 'Moneda estándar de referencia: 1 PO equivale a 2 PE, 10 PP o 100 PC.',
    goldFactor: 1,
  },
  {
    key: 'ep',
    code: 'PE',
    name: 'Piezas de electro',
    shortName: 'Electro',
    rateLabel: '2 PE = 1 PO',
    description: 'Aleación antigua de oro y plata: 1 PE equivale a 0,5 piezas de oro (5 PP).',
    goldFactor: 0.5,
  },
  {
    key: 'sp',
    code: 'PP',
    name: 'Piezas de plata',
    shortName: 'Plata',
    rateLabel: '10 PP = 1 PO',
    description: 'Moneda cotidiana común: 10 PP equivalen a 1 pieza de oro (1 PP = 10 PC).',
    goldFactor: 0.1,
  },
  {
    key: 'cp',
    code: 'PC',
    name: 'Piezas de cobre',
    shortName: 'Cobre',
    rateLabel: '100 PC = 1 PO',
    description: 'Moneda fraccionaria básica: 100 PC equivalen a 1 pieza de oro.',
    goldFactor: 0.01,
  },
];

export function calculateTotalGoldEquivalent(currency: Currency): number {
  const total =
    currency.pp * 10 +
    currency.gp +
    currency.ep * 0.5 +
    currency.sp * 0.1 +
    currency.cp * 0.01;
  return Math.round(total * 100) / 100;
}

export function calculateCoinsWeightLb(currency: Currency): number {
  const totalCoins =
    currency.pp + currency.gp + currency.ep + currency.sp + currency.cp;
  return Math.round((totalCoins / 50) * 100) / 100;
}

export const InventoryItemSchema = z.object({
  id: NonEmptyIdSchema,
  name: z.string().min(1).max(160),
  quantity: z.number().int().min(0),
  weight: z.number().min(0).optional(),
  isMagical: z.boolean().default(false),
  rarity: z
    .enum(['common', 'uncommon', 'rare', 'very_rare', 'legendary', 'artifact'])
    .optional(),
  attuned: z.boolean().optional(),
  description: z.string().max(4000),
  visibility: VisibilitySchema,
});
export type InventoryItem = z.infer<typeof InventoryItemSchema>;

export const PublicInventoryItemSchema = InventoryItemSchema.extend({
  visibility: z.literal('public'),
}).strict();
export type PublicInventoryItem = z.infer<typeof PublicInventoryItemSchema>;

export const TimelineEventSchema = z.object({
  id: NonEmptyIdSchema,
  inGameDate: z.string().min(1).max(100),
  title: z.string().min(1).max(160),
  description: z.string().max(4000),
  visibility: VisibilitySchema,
});
export type TimelineEvent = z.infer<typeof TimelineEventSchema>;

export const PublicTimelineEventSchema = TimelineEventSchema.extend({
  visibility: z.literal('public'),
}).strict();
export type PublicTimelineEvent = z.infer<typeof PublicTimelineEventSchema>;

export const QuestDocSchema = z.object({
  id: NonEmptyIdSchema,
  title: z.string().min(1).max(180),
  status: QuestStatusSchema,
  summary: z.string().max(4000),
  reward: z.string().max(600).optional(),
  visibility: VisibilitySchema,
  dmNotes: z.string().max(8000).optional(),
});
export type QuestDoc = z.infer<typeof QuestDocSchema>;

export const PublicQuestSchema = z
  .object({
    id: NonEmptyIdSchema,
    title: z.string().min(1).max(180),
    status: QuestStatusSchema,
    summary: z.string().max(4000),
    reward: z.string().max(600).optional(),
    visibility: z.literal('public'),
  })
  .strict();
export type PublicQuest = z.infer<typeof PublicQuestSchema>;

export const WorldMapPinSchema = z.object({
  id: NonEmptyIdSchema,
  xPct: z.number().min(0).max(100),
  yPct: z.number().min(0).max(100),
  title: z.string().min(1).max(140),
  category: LoreCategorySchema,
  linkedLoreId: NonEmptyIdSchema.optional(),
  note: z.string().max(1000).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  visibility: VisibilitySchema,
});
export type WorldMapPin = z.infer<typeof WorldMapPinSchema>;

export const PublicWorldMapPinSchema = WorldMapPinSchema.extend({
  visibility: z.literal('public'),
}).strict();
export type PublicWorldMapPin = z.infer<typeof PublicWorldMapPinSchema>;

export const WorldMapDataSchema = z.object({
  imageDataUrl: z.string().max(3_500_000).optional(),
  pins: z.array(WorldMapPinSchema),
});
export type WorldMapData = z.infer<typeof WorldMapDataSchema>;

export const PublicWorldMapDataSchema = z
  .object({
    imageDataUrl: z.string().max(3_500_000).optional(),
    pins: z.array(PublicWorldMapPinSchema),
  })
  .strict();
export type PublicWorldMapData = z.infer<typeof PublicWorldMapDataSchema>;

export const WorldMapEntrySchema = z.object({
  id: NonEmptyIdSchema,
  title: z.string().min(1).max(160),
  description: z.string().max(2000).optional(),
  imageDataUrl: z.string().max(3_500_000).optional(),
  pins: z.array(WorldMapPinSchema),
  visibility: VisibilitySchema,
});
export type WorldMapEntry = z.infer<typeof WorldMapEntrySchema>;

export const PublicWorldMapEntrySchema = z
  .object({
    id: NonEmptyIdSchema,
    title: z.string().min(1).max(160),
    description: z.string().max(2000).optional(),
    imageDataUrl: z.string().max(3_500_000).optional(),
    pins: z.array(PublicWorldMapPinSchema),
    visibility: z.literal('public'),
  })
  .strict();
export type PublicWorldMapEntry = z.infer<typeof PublicWorldMapEntrySchema>;

export const LoreAttitudeSchema = z.enum([
  'allied',
  'friendly',
  'neutral',
  'suspicious',
  'hostile',
]);
export type LoreAttitude = z.infer<typeof LoreAttitudeSchema>;

export const SpellSchoolSchema = z.enum([
  'abjuration',
  'conjuration',
  'divination',
  'enchantment',
  'evocation',
  'illusion',
  'necromancy',
  'transmutation',
]);
export type SpellSchool = z.infer<typeof SpellSchoolSchema>;

export const CharacterSpellSchema = z.object({
  id: NonEmptyIdSchema,
  compendiumId: z.string().max(80).optional(),
  name: z.string().min(1).max(140),
  level: z.number().int().min(0).max(9),
  school: SpellSchoolSchema,
  castingTime: z.string().max(80),
  range: z.string().max(80),
  duration: z.string().max(80),
  concentration: z.boolean(),
  ritual: z.boolean(),
  prepared: z.boolean(),
  damageDice: z.string().max(40).optional(),
  damageType: z.string().max(60).optional(),
  summary: z.string().max(2000),
});
export type CharacterSpell = z.infer<typeof CharacterSpellSchema>;

export const ClassResourceSchema = z.object({
  id: NonEmptyIdSchema,
  name: z.string().min(1).max(120),
  current: z.number().int().min(0).max(100),
  max: z.number().int().min(1).max(100),
  rechargeOn: z.enum(['short_rest', 'long_rest']),
});
export type ClassResource = z.infer<typeof ClassResourceSchema>;

export const CampaignDocSchema = z.object({
  id: NonEmptyIdSchema,
  title: z.string().min(1).max(160),
  setting: z.string().max(160),
  systemEdition: SystemEditionSchema,
  role: CampaignRoleSchema,
  dmName: z.string().max(120).optional(),
  inGameDate: z.string().max(120),
  synopsis: z.string().max(10000),
  sharedNotes: z.string().max(20000),
  timeline: z.array(TimelineEventSchema),
  quests: z.array(QuestDocSchema),
  partyCurrency: CurrencySchema,
  partyInventory: z.array(InventoryItemSchema),
  worldMap: WorldMapDataSchema.optional(),
  worldMaps: z.array(WorldMapEntrySchema).optional(),
  dmPrivateNotes: z.string().max(30000).optional(),
  syncRevision: z.number().int().min(1),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type CampaignDoc = z.infer<typeof CampaignDocSchema>;

export const PublicCampaignPayloadSchema = z
  .object({
    id: NonEmptyIdSchema,
    title: z.string().min(1).max(160),
    setting: z.string().max(160),
    systemEdition: SystemEditionSchema,
    dmName: z.string().max(120).optional(),
    inGameDate: z.string().max(120),
    synopsis: z.string().max(10000),
    sharedNotes: z.string().max(20000),
    timeline: z.array(PublicTimelineEventSchema),
    quests: z.array(PublicQuestSchema),
    partyCurrency: CurrencySchema.strict(),
    partyInventory: z.array(PublicInventoryItemSchema),
    worldMap: PublicWorldMapDataSchema.optional(),
    worldMaps: z.array(PublicWorldMapEntrySchema).optional(),
    syncRevision: z.number().int().min(1),
    createdAt: IsoDateTimeSchema,
    updatedAt: IsoDateTimeSchema,
  })
  .strict();
export type PublicCampaignPayload = z.infer<typeof PublicCampaignPayloadSchema>;

export const SessionDocSchema = z.object({
  id: NonEmptyIdSchema,
  campaignId: NonEmptyIdSchema,
  sessionNumber: z.number().int().min(1),
  title: z.string().min(1).max(180),
  playedAt: z.string().max(40).optional(),
  summary: z.string().max(15000),
  highlights: z.array(z.string().max(500)),
  lootAwarded: z.array(z.string().max(300)),
  xpOrMilestone: z.string().max(200).optional(),
  visibility: VisibilitySchema,
  dmNotes: z.string().max(20000).optional(),
  updatedAt: IsoDateTimeSchema,
});
export type SessionDoc = z.infer<typeof SessionDocSchema>;

export const PublicSessionPayloadSchema = z
  .object({
    id: NonEmptyIdSchema,
    campaignId: NonEmptyIdSchema,
    sessionNumber: z.number().int().min(1),
    title: z.string().min(1).max(180),
    playedAt: z.string().max(40).optional(),
    summary: z.string().max(15000),
    highlights: z.array(z.string().max(500)),
    lootAwarded: z.array(z.string().max(300)),
    xpOrMilestone: z.string().max(200).optional(),
    visibility: z.literal('public'),
    updatedAt: IsoDateTimeSchema,
  })
  .strict();
export type PublicSessionPayload = z.infer<typeof PublicSessionPayloadSchema>;

export const LoreBlockSchema = z.object({
  id: NonEmptyIdSchema,
  heading: z.string().max(160).optional(),
  markdown: z.string().max(15000),
  visibility: VisibilitySchema,
});
export type LoreBlock = z.infer<typeof LoreBlockSchema>;

export const PublicLoreBlockSchema = LoreBlockSchema.extend({
  visibility: z.literal('public'),
}).strict();
export type PublicLoreBlock = z.infer<typeof PublicLoreBlockSchema>;

export const LoreDocSchema = z.object({
  id: NonEmptyIdSchema,
  campaignId: NonEmptyIdSchema,
  category: LoreCategorySchema,
  title: z.string().min(1).max(180),
  slug: z.string().min(1).max(180),
  summary: z.string().max(2000),
  blocks: z.array(LoreBlockSchema),
  tags: z.array(z.string().max(60)),
  linkedEntityIds: z.array(NonEmptyIdSchema),
  attitude: LoreAttitudeSchema.optional(),
  factionAffinity: z.number().int().min(-5).max(5).optional(),
  visibility: VisibilitySchema,
  dmNotes: z.string().max(15000).optional(),
  updatedAt: IsoDateTimeSchema,
});
export type LoreDoc = z.infer<typeof LoreDocSchema>;

export const PublicLorePayloadSchema = z
  .object({
    id: NonEmptyIdSchema,
    campaignId: NonEmptyIdSchema,
    category: LoreCategorySchema,
    title: z.string().min(1).max(180),
    slug: z.string().min(1).max(180),
    summary: z.string().max(2000),
    blocks: z.array(PublicLoreBlockSchema),
    tags: z.array(z.string().max(60)),
    linkedEntityIds: z.array(NonEmptyIdSchema),
    attitude: LoreAttitudeSchema.optional(),
    factionAffinity: z.number().int().min(-5).max(5).optional(),
    visibility: z.literal('public'),
    updatedAt: IsoDateTimeSchema,
  })
  .strict();
export type PublicLorePayload = z.infer<typeof PublicLorePayloadSchema>;

export const AbilityScoresSchema = z.object({
  str: z.number().int().min(1).max(30),
  dex: z.number().int().min(1).max(30),
  con: z.number().int().min(1).max(30),
  int: z.number().int().min(1).max(30),
  wis: z.number().int().min(1).max(30),
  cha: z.number().int().min(1).max(30),
});
export type AbilityScores = z.infer<typeof AbilityScoresSchema>;

export const SpellSlotSchema = z.object({
  level: z.number().int().min(1).max(9),
  max: z.number().int().min(0).max(10),
  used: z.number().int().min(0).max(10),
});
export type SpellSlot = z.infer<typeof SpellSlotSchema>;

export const CharacterFeatureSchema = z.object({
  id: NonEmptyIdSchema,
  name: z.string().min(1).max(140),
  source: z.string().max(120).optional(),
  description: z.string().max(4000),
});
export type CharacterFeature = z.infer<typeof CharacterFeatureSchema>;

export const CharacterWeaponSchema = z.object({
  id: NonEmptyIdSchema,
  compendiumId: z.string().max(80).optional(),
  name: z.string().min(1).max(140),
  category: WeaponCategorySchema,
  damageDice: z.string().min(1).max(40),
  damageType: z.string().min(1).max(60),
  properties: z.array(z.string().max(120)),
  mastery: z.string().max(60).optional(),
  weightLb: z.number().min(0),
  abilityUsed: z.enum(['str', 'dex']),
  isProficient: z.boolean(),
  attackBonusExtra: z.number().int().min(-10).max(20).default(0),
});
export type CharacterWeapon = z.infer<typeof CharacterWeaponSchema>;

export const CharacterArmorSchema = z.object({
  id: NonEmptyIdSchema,
  compendiumId: z.string().max(80).optional(),
  name: z.string().min(1).max(140),
  category: ArmorCategorySchema,
  baseAc: z.number().int().min(0).max(30),
  dexCap: z.number().int().min(0).max(10).nullable(),
  strRequirement: z.number().int().min(0).max(30).optional(),
  stealthDisadvantage: z.boolean(),
  weightLb: z.number().min(0),
  equipped: z.boolean(),
  isProficient: z.boolean(),
});
export type CharacterArmor = z.infer<typeof CharacterArmorSchema>;

export const CharacterDocSchema = z.object({
  id: NonEmptyIdSchema,
  campaignId: NonEmptyIdSchema,
  kind: CharacterKindSchema,
  name: z.string().min(1).max(140),
  title: z.string().max(140).optional(),
  playerName: z.string().max(120).optional(),
  species: z.string().max(100),
  className: z.string().max(100),
  subclass: z.string().max(100).optional(),
  background: z.string().max(100).optional(),
  alignment: z.string().max(60).optional(),
  originFeat: z.string().max(120).optional(),
  creatureType: CreatureTypeSchema.optional(),
  size: CharacterSizeSchema.optional(),
  languages: z.array(z.string().max(60)).optional(),
  toolProficiencies: z.array(z.string().max(100)).optional(),
  classSource: ClassSourceSchema.optional(),
  spellcastingAbility: AbilityKeySchema.optional(),
  activeCrimsonRite: z.string().max(100).optional(),
  tokenColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  tokenIcon: z
    .enum([
      'initials',
      'sword',
      'shield',
      'wand',
      'bow',
      'crown',
      'flame',
      'skull',
      'music',
      'leaf',
      'sun',
      'moon',
      'book',
      'axe',
      'eye',
      'feather',
      'paw',
      'zap',
      'ghost',
      'compass',
    ])
    .optional(),
  level: z.number().int().min(1).max(20),
  proficiencyBonus: z.number().int().min(2).max(6),
  armorClass: z.number().int().min(1).max(40),
  speed: z.number().int().min(0).max(200),
  heroicInspiration: z.boolean().default(false),
  hitPoints: z.object({
    current: z.number().int().min(0),
    max: z.number().int().min(1),
    temp: z.number().int().min(0),
    hitDice: z.string().max(40),
  }),
  abilities: AbilityScoresSchema,
  savingThrowProficiencies: z.array(AbilityKeySchema),
  skillProficiencies: z.record(SkillKeySchema, ProficiencyLevelSchema),
  spellSlots: z.array(SpellSlotSchema),
  knownSpells: z.array(CharacterSpellSchema).optional(),
  classResources: z.array(ClassResourceSchema).optional(),
  avatarDataUrl: z.string().max(500_000).optional(),
  features: z.array(CharacterFeatureSchema),
  weapons: z.array(CharacterWeaponSchema).optional(),
  armors: z.array(CharacterArmorSchema).optional(),
  inventory: z.array(InventoryItemSchema),
  currency: CurrencySchema,
  conditions: z.array(ConditionSchema),
  isLocalPlayerCharacter: z.boolean(),
  visibility: VisibilitySchema,
  dmNotes: z.string().max(15000).optional(),
  updatedAt: IsoDateTimeSchema,
});
export type CharacterDoc = z.infer<typeof CharacterDocSchema>;

export const PublicCharacterPayloadSchema = z
  .object({
    id: NonEmptyIdSchema,
    campaignId: NonEmptyIdSchema,
    kind: CharacterKindSchema,
    name: z.string().min(1).max(140),
    title: z.string().max(140).optional(),
    playerName: z.string().max(120).optional(),
    species: z.string().max(100),
    className: z.string().max(100),
    subclass: z.string().max(100).optional(),
    background: z.string().max(100).optional(),
    alignment: z.string().max(60).optional(),
    originFeat: z.string().max(120).optional(),
    creatureType: CreatureTypeSchema.optional(),
    size: CharacterSizeSchema.optional(),
    languages: z.array(z.string().max(60)).optional(),
    toolProficiencies: z.array(z.string().max(100)).optional(),
    classSource: ClassSourceSchema.optional(),
    spellcastingAbility: AbilityKeySchema.optional(),
    activeCrimsonRite: z.string().max(100).optional(),
    tokenColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    tokenIcon: z
      .enum([
        'initials',
        'sword',
        'shield',
        'wand',
        'bow',
        'crown',
        'flame',
        'skull',
        'music',
        'leaf',
        'sun',
        'moon',
        'book',
        'axe',
        'eye',
        'feather',
        'paw',
        'zap',
        'ghost',
        'compass',
      ])
      .optional(),
    level: z.number().int().min(1).max(20),
    proficiencyBonus: z.number().int().min(2).max(6),
    armorClass: z.number().int().min(1).max(40),
    speed: z.number().int().min(0).max(200),
    heroicInspiration: z.boolean(),
    hitPoints: z
      .object({
        current: z.number().int().min(0),
        max: z.number().int().min(1),
        temp: z.number().int().min(0),
        hitDice: z.string().max(40),
      })
      .strict(),
    abilities: AbilityScoresSchema.strict(),
    savingThrowProficiencies: z.array(AbilityKeySchema),
    skillProficiencies: z.record(SkillKeySchema, ProficiencyLevelSchema),
    spellSlots: z.array(SpellSlotSchema.strict()),
    knownSpells: z.array(CharacterSpellSchema.strict()).optional(),
    classResources: z.array(ClassResourceSchema.strict()).optional(),
    avatarDataUrl: z.string().max(500_000).optional(),
    features: z.array(CharacterFeatureSchema.strict()),
    weapons: z.array(CharacterWeaponSchema.strict()).optional(),
    armors: z.array(CharacterArmorSchema.strict()).optional(),
    inventory: z.array(PublicInventoryItemSchema),
    currency: CurrencySchema.strict(),
    conditions: z.array(ConditionSchema),
    visibility: z.literal('public'),
    updatedAt: IsoDateTimeSchema,
  })
  .strict();
export type PublicCharacterPayload = z.infer<typeof PublicCharacterPayloadSchema>;

/**
 * Colección 100% local del jugador. Nunca es sobrescrita ni borrada por un player_sync.
 */
export const PlayerNoteDocSchema = z.object({
  id: NonEmptyIdSchema,
  campaignId: NonEmptyIdSchema,
  title: z.string().min(1).max(180),
  content: z.string().max(25000),
  tags: z.array(z.string().max(60)),
  linkedEntityId: NonEmptyIdSchema.optional(),
  pinned: z.boolean().default(false),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type PlayerNoteDoc = z.infer<typeof PlayerNoteDocSchema>;

/**
 * Colecciones de Combate Táctico en Cuadrícula (Fase 3 · D&D 5e / 2024).
 * Todos los campos nuevos llevan .default() u .optional() para retrocompatibilidad total.
 */
export const CreatureGridSizeSchema = z.enum([
  'Tiny',
  'Small',
  'Medium',
  'Large',
  'Huge',
  'Gargantuan',
]);
export type CreatureGridSize = z.infer<typeof CreatureGridSizeSchema>;

export const CoverLevelSchema = z.enum(['none', 'half', 'three_quarters', 'total']);
export type CoverLevel = z.infer<typeof CoverLevelSchema>;

export const InitiativeRollModeSchema = z.enum(['normal', 'advantage', 'disadvantage']);
export type InitiativeRollMode = z.infer<typeof InitiativeRollModeSchema>;

export const MapThemeSchema = z.enum(['dungeon', 'forest', 'cavern', 'tavern', 'arcane']);
export type MapTheme = z.infer<typeof MapThemeSchema>;

export const TerrainShapeSchema = z.enum(['single', 'rect', 'circle', 'line', 'cone']);
export type TerrainShape = z.infer<typeof TerrainShapeSchema>;

export const TerrainKindSchema = z.enum([
  'ground',
  'building',
  'obstacle',
  'object',
  'difficult_terrain',
  'hazard',
]);
export type TerrainKind = z.infer<typeof TerrainKindSchema>;

export const TerrainDirectionSchema = z.enum(['north', 'south', 'east', 'west']);
export type TerrainDirection = z.infer<typeof TerrainDirectionSchema>;

export const TerrainColorToneSchema = z.enum([
  'stone',
  'wood',
  'arcane',
  'fire',
  'water',
  'nature',
]);
export type TerrainColorTone = z.infer<typeof TerrainColorToneSchema>;

export const HexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const PcTokenIconSchema = z.enum([
  'initials',
  'sword',
  'shield',
  'wand',
  'bow',
  'crown',
  'flame',
  'skull',
  'music',
  'leaf',
  'sun',
  'moon',
  'book',
  'axe',
  'eye',
  'feather',
  'paw',
  'zap',
  'ghost',
  'compass',
]);
export type PcTokenIcon = z.infer<typeof PcTokenIconSchema>;

export const TerrainTextureSchema = z.enum([
  'solid',
  'stone',
  'brick',
  'wood',
  'water',
  'grass',
  'lava',
  'sand',
  'ice',
  'arcane_runes',
  'mud',
  'metal',
  'roof_tile',
  'roof_thatch',
  'wood_floor',
  'cobblestone',
  'house_wall',
  'carpet',
]);
export type TerrainTexture = z.infer<typeof TerrainTextureSchema>;

export const TerrainElementIconSchema = z.enum([
  'none',
  'door',
  'window',
  'table',
  'chair',
  'bar_counter',
  'bed',
  'chest',
  'bookshelf',
  'fireplace',
  'stairs',
  'trapdoor',
  'barrel',
  'alchemy',
  'altar',
  'throne',
  'weapon_rack',
  'torch',
]);
export type TerrainElementIcon = z.infer<typeof TerrainElementIconSchema>;

export const CombatantAttackSchema = z.object({
  id: NonEmptyIdSchema,
  name: z.string().min(1).max(120),
  attackBonus: z.number().int().min(-5).max(30),
  reachOrRange: z.string().min(1).max(60),
  damageDice: z.string().min(1).max(40),
  damageModifier: z.number().int().min(-10).max(30),
  damageType: z.string().min(1).max(60),
  extraDamageDice: z.string().max(40).optional(),
  extraDamageType: z.string().max(60).optional(),
  notes: z.string().max(300).optional(),
});
export type CombatantAttack = z.infer<typeof CombatantAttackSchema>;

export const DeathSavesSchema = z.object({
  successes: z.number().int().min(0).max(3),
  failures: z.number().int().min(0).max(3),
});
export type DeathSaves = z.infer<typeof DeathSavesSchema>;

export const EncounterTerrainItemSchema = z.object({
  id: NonEmptyIdSchema,
  name: z.string().max(140).default(''),
  kind: TerrainKindSchema,
  shape: TerrainShapeSchema,
  x: z.number().int().min(0).max(60),
  y: z.number().int().min(0).max(60),
  width: z.number().int().min(1).max(30).default(1),
  height: z.number().int().min(1).max(30).default(1),
  radius: z.number().int().min(1).max(15).default(1),
  endX: z.number().int().min(0).max(60).optional(),
  endY: z.number().int().min(0).max(60).optional(),
  length: z.number().int().min(1).max(20).default(3),
  direction: TerrainDirectionSchema.default('east'),
  description: z.string().max(4000),
  dmNotes: z.string().max(4000).optional(),
  cover: CoverLevelSchema.default('none'),
  blocksMovement: z.boolean().default(true),
  isDifficultTerrain: z.boolean().default(false),
  colorTone: TerrainColorToneSchema.default('stone'),
  customColor: HexColorSchema.optional(),
  texture: TerrainTextureSchema.default('solid'),
  icon: TerrainElementIconSchema.optional(),
  hasInterior: z.boolean().default(false),
  linkedEncounterId: NonEmptyIdSchema.optional(),
  visibility: VisibilitySchema,
});
export type EncounterTerrainItem = z.infer<typeof EncounterTerrainItemSchema>;

export const PublicEncounterTerrainItemSchema = EncounterTerrainItemSchema.omit({
  dmNotes: true,
})
  .extend({
    visibility: z.literal('public'),
  })
  .strict();
export type PublicEncounterTerrainItem = z.infer<typeof PublicEncounterTerrainItemSchema>;

export const EncounterWaveMonsterSchema = z.object({
  id: NonEmptyIdSchema,
  name: z.string().min(1).max(140),
  monsterTemplateId: z.string().max(80).optional(),
  creatureTypeLabel: z.string().max(80).optional(),
  size: CreatureGridSizeSchema.default('Medium'),
  hpMax: z.number().int().min(1),
  armorClass: z.number().int().min(1).max(40),
  speedFt: z.number().int().min(0).max(240).default(30),
  initiativeMod: z.number().int().min(-10).max(20).default(0),
  challengeRating: z.string().max(16).optional(),
  xpValue: z.number().int().min(0).optional(),
  quantity: z.number().int().min(1).max(20).default(1),
  spawnX: z.number().int().min(0).max(60).optional(),
  spawnY: z.number().int().min(0).max(60).optional(),
  tokenColor: HexColorSchema.optional(),
  visibility: VisibilitySchema.default('public'),
  attacks: z.array(CombatantAttackSchema).default([]),
});
export type EncounterWaveMonster = z.infer<typeof EncounterWaveMonsterSchema>;

export const EncounterWaveSchema = z.object({
  id: NonEmptyIdSchema,
  name: z.string().min(1).max(140),
  order: z.number().int().min(1),
  triggerNote: z.string().max(500).default(''),
  deployed: z.boolean().default(false),
  deployedAtRound: z.number().int().min(1).optional(),
  monsters: z.array(EncounterWaveMonsterSchema).default([]),
});
export type EncounterWave = z.infer<typeof EncounterWaveSchema>;

export const AoeShapeSchema = z.enum(['sphere', 'cube', 'cone', 'line']);
export type AoeShape = z.infer<typeof AoeShapeSchema>;

export const CombatLogEntrySchema = z.object({
  id: NonEmptyIdSchema,
  round: z.number().int().min(1),
  timestamp: IsoDateTimeSchema,
  text: z.string().max(600),
  kind: z.enum(['turn', 'hp', 'condition', 'wave', 'concentration', 'info']),
});
export type CombatLogEntry = z.infer<typeof CombatLogEntrySchema>;

export const EncounterCombatantSchema = z.object({
  id: NonEmptyIdSchema,
  name: z.string().min(1).max(140),
  kind: z.enum(['pc', 'ally', 'monster']),
  initiative: z.number().int(),
  hpCurrent: z.number().int().min(0),
  hpMax: z.number().int().min(1),
  hpTemp: z.number().int().min(0).default(0),
  armorClass: z.number().int().min(1).max(40),
  conditions: z.array(ConditionSchema),
  conditionDurations: z.record(ConditionSchema, z.number().int().min(1).max(100)).optional(),
  isConcentrating: z.boolean().default(false),
  visibility: VisibilitySchema,
  sourceCharacterId: NonEmptyIdSchema.optional(),
  monsterTemplateId: z.string().max(80).optional(),
  creatureTypeLabel: z.string().max(80).optional(),
  size: CreatureGridSizeSchema.default('Medium'),
  speedFt: z.number().int().min(0).max(240).default(30),
  initiativeMod: z.number().int().min(-10).max(20).default(0),
  initiativeRollMode: InitiativeRollModeSchema.default('normal'),
  challengeRating: z.string().max(16).optional(),
  xpValue: z.number().int().min(0).optional(),
  gridX: z.number().int().min(0).max(60).optional(),
  gridY: z.number().int().min(0).max(60).optional(),
  cover: CoverLevelSchema.default('none'),
  attacks: z.array(CombatantAttackSchema).default([]),
  deathSaves: DeathSavesSchema.optional(),
  waveId: NonEmptyIdSchema.optional(),
  tokenColor: HexColorSchema.optional(),
  tokenIcon: PcTokenIconSchema.optional(),
  avatarDataUrl: z.string().max(500_000).optional(),
  dmNotes: z.string().max(4000).optional(),
});
export type EncounterCombatant = z.infer<typeof EncounterCombatantSchema>;

export const PublicEncounterCombatantSchema = EncounterCombatantSchema.omit({
  dmNotes: true,
})
  .extend({
    visibility: z.literal('public'),
    attacks: z.array(CombatantAttackSchema.strict()),
    deathSaves: DeathSavesSchema.strict().optional(),
  })
  .strict();
export type PublicEncounterCombatant = z.infer<typeof PublicEncounterCombatantSchema>;

export const EncounterDocSchema = z.object({
  id: NonEmptyIdSchema,
  campaignId: NonEmptyIdSchema,
  name: z.string().min(1).max(160),
  summary: z.string().max(4000).default(''),
  round: z.number().int().min(1),
  turnIndex: z.number().int().min(0),
  status: z.enum(['draft', 'active', 'resolved']),
  gridCols: z.number().int().min(6).max(40).default(16),
  gridRows: z.number().int().min(6).max(30).default(12),
  cellSizeFt: z.number().int().min(5).max(30).default(5),
  mapTheme: MapThemeSchema.default('dungeon'),
  fogEnabled: z.boolean().default(false),
  fogCells: z.array(z.string().max(12)).default([]),
  terrain: z.array(EncounterTerrainItemSchema).default([]),
  waves: z.array(EncounterWaveSchema).default([]),
  combatants: z.array(EncounterCombatantSchema),
  parentEncounterId: NonEmptyIdSchema.optional(),
  parentTerrainId: NonEmptyIdSchema.optional(),
  isInterior: z.boolean().default(false),
  floorLabel: z.string().max(60).optional(),
  backgroundImageDataUrl: z.string().max(3_500_000).optional(),
  backgroundOpacity: z.number().min(0.1).max(1).optional(),
  combatLog: z.array(CombatLogEntrySchema).optional(),
  visibility: VisibilitySchema,
  dmNotes: z.string().max(15000).optional(),
  updatedAt: IsoDateTimeSchema,
});
export type EncounterDoc = z.infer<typeof EncounterDocSchema>;

export const PublicEncounterPayloadSchema = z
  .object({
    id: NonEmptyIdSchema,
    campaignId: NonEmptyIdSchema,
    name: z.string().min(1).max(160),
    summary: z.string().max(4000),
    round: z.number().int().min(1),
    turnIndex: z.number().int().min(0),
    status: z.enum(['draft', 'active', 'resolved']),
    gridCols: z.number().int().min(6).max(40),
    gridRows: z.number().int().min(6).max(30),
    cellSizeFt: z.number().int().min(5).max(30),
    mapTheme: MapThemeSchema,
    fogEnabled: z.boolean(),
    fogCells: z.array(z.string().max(12)),
    terrain: z.array(PublicEncounterTerrainItemSchema),
    combatants: z.array(PublicEncounterCombatantSchema),
    parentEncounterId: NonEmptyIdSchema.optional(),
    parentTerrainId: NonEmptyIdSchema.optional(),
    isInterior: z.boolean().default(false),
    floorLabel: z.string().max(60).optional(),
    backgroundImageDataUrl: z.string().max(3_500_000).optional(),
    backgroundOpacity: z.number().min(0.1).max(1).optional(),
    visibility: z.literal('public'),
    updatedAt: IsoDateTimeSchema,
  })
  .strict();
export type PublicEncounterPayload = z.infer<typeof PublicEncounterPayloadSchema>;

export const DiceRollDocSchema = z.object({
  id: NonEmptyIdSchema,
  campaignId: NonEmptyIdSchema,
  label: z.string().max(140),
  expression: z.string().min(1).max(80),
  mode: z.enum(['normal', 'advantage', 'disadvantage']),
  rolls: z.array(z.number().int()),
  modifier: z.number().int(),
  total: z.number().int(),
  isSecretDmRoll: z.boolean(),
  createdAt: IsoDateTimeSchema,
});
export type DiceRollDoc = z.infer<typeof DiceRollDocSchema>;

/* ==========================================================================
 * Paquetes JSON portátiles (Unión discriminada con schemaVersion)
 * ========================================================================== */

export const DmFullBackupBundleSchema = z
  .object({
    schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
    bundleType: z.literal('dm_full_backup'),
    exportedAt: IsoDateTimeSchema,
    appName: z.literal('arcana-vault'),
    campaign: CampaignDocSchema,
    sessions: z.array(SessionDocSchema),
    lore: z.array(LoreDocSchema),
    characters: z.array(CharacterDocSchema),
    playerNotes: z.array(PlayerNoteDocSchema),
    encounters: z.array(EncounterDocSchema),
    diceLogs: z.array(DiceRollDocSchema),
  })
  .strict();
export type DmFullBackupBundle = z.infer<typeof DmFullBackupBundleSchema>;

export const PlayerSyncBundleSchema = z
  .object({
    schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
    bundleType: z.literal('player_sync'),
    exportedAt: IsoDateTimeSchema,
    appName: z.literal('arcana-vault'),
    syncRevision: z.number().int().min(1),
    campaign: PublicCampaignPayloadSchema,
    sessions: z.array(PublicSessionPayloadSchema),
    lore: z.array(PublicLorePayloadSchema),
    characters: z.array(PublicCharacterPayloadSchema),
    encounters: z.array(PublicEncounterPayloadSchema).optional(),
  })
  .strict();
export type PlayerSyncBundle = z.infer<typeof PlayerSyncBundleSchema>;

export const PlayerCharacterReturnBundleSchema = z
  .object({
    schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
    bundleType: z.literal('player_character_return'),
    exportedAt: IsoDateTimeSchema,
    appName: z.literal('arcana-vault'),
    campaignId: NonEmptyIdSchema,
    campaignTitle: z.string().min(1).max(160),
    playerName: z.string().max(120).optional(),
    character: PublicCharacterPayloadSchema,
    sharedNotes: z.array(PlayerNoteDocSchema),
  })
  .strict();
export type PlayerCharacterReturnBundle = z.infer<typeof PlayerCharacterReturnBundleSchema>;

export const StandaloneCharacterBundleSchema = z
  .object({
    schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
    bundleType: z.literal('standalone_character'),
    exportedAt: IsoDateTimeSchema,
    appName: z.literal('arcana-vault'),
    character: PublicCharacterPayloadSchema,
  })
  .strict();
export type StandaloneCharacterBundle = z.infer<typeof StandaloneCharacterBundleSchema>;

export const MapPrefabSchema = z
  .object({
    name: z.string().min(1).max(160),
    gridCols: z.number().int().min(6).max(40),
    gridRows: z.number().int().min(6).max(30),
    cellSizeFt: z.number().int().min(5).max(30),
    mapTheme: MapThemeSchema,
    terrain: z.array(PublicEncounterTerrainItemSchema),
  })
  .strict();
export type MapPrefab = z.infer<typeof MapPrefabSchema>;

export const GranularExportBundleSchema = z
  .object({
    schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
    bundleType: z.literal('granular_export'),
    exportedAt: IsoDateTimeSchema,
    appName: z.literal('arcana-vault'),
    entityType: z.enum(['encounter', 'map_prefab', 'lore']),
    encounter: PublicEncounterPayloadSchema.optional(),
    mapPrefab: MapPrefabSchema.optional(),
    loreEntry: PublicLorePayloadSchema.optional(),
  })
  .strict();
export type GranularExportBundle = z.infer<typeof GranularExportBundleSchema>;

export interface SnapshotDoc {
  id: string;
  campaignId: string;
  campaignTitle: string;
  reason: string;
  createdAt: string;
  payloadJson: string;
}

export const PortableJsonBundleSchema = z.discriminatedUnion('bundleType', [
  DmFullBackupBundleSchema,
  PlayerSyncBundleSchema,
  PlayerCharacterReturnBundleSchema,
  StandaloneCharacterBundleSchema,
  GranularExportBundleSchema,
]);
export type PortableJsonBundle = z.infer<typeof PortableJsonBundleSchema>;

/* ==========================================================================
 * Utilidades de reglas D&D 5e / 2024 y etiquetas en español
 * ========================================================================== */

export function abilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function formatModifier(mod: number): string {
  return mod >= 0 ? `+${mod}` : `${mod}`;
}

export function proficiencyBonusForLevel(level: number): number {
  const clamped = Math.max(1, Math.min(20, Math.floor(level)));
  return Math.ceil(clamped / 4) + 1;
}

export function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'entrada';
}

export const LORE_CATEGORY_LABELS: Readonly<Record<LoreCategory, string>> = {
  npc: 'PNJ',
  faction: 'Facción',
  location: 'Lugar',
  deity: 'Deidad',
  item: 'Objeto',
  lore: 'Lore',
};

export const QUEST_STATUS_LABELS: Readonly<Record<QuestStatus, string>> = {
  active: 'Activa',
  completed: 'Completada',
  failed: 'Fallida',
};

export const EDITION_LABELS: Readonly<Record<SystemEdition, string>> = {
  '5e-2024': 'D&D 5e (2024)',
  '5e-2014': 'D&D 5e (2014)',
};

export const ABILITY_LABELS: Readonly<Record<AbilityKey, string>> = {
  str: 'FUE',
  dex: 'DES',
  con: 'CON',
  int: 'INT',
  wis: 'SAB',
  cha: 'CAR',
};

export const BUNDLE_TYPE_LABELS: Readonly<
  Record<PortableJsonBundle['bundleType'], string>
> = {
  dm_full_backup: 'Respaldo Completo (Solo DM)',
  player_sync: 'Paquete Público para Jugadores',
  player_character_return: 'Retorno de Personaje y Notas del Jugador',
  standalone_character: 'Ficha de Personaje Portátil',
  granular_export: 'Elemento Individual Portátil (Combate / Prefab / Lore)',
};

export const LORE_ATTITUDE_LABELS: Readonly<Record<LoreAttitude, string>> = {
  allied: 'Aliado',
  friendly: 'Amistoso',
  neutral: 'Neutral',
  suspicious: 'Receloso',
  hostile: 'Hostil',
};

export const SPELL_SCHOOL_LABELS: Readonly<Record<SpellSchool, string>> = {
  abjuration: 'Abjuración',
  conjuration: 'Conjuración',
  divination: 'Adivinación',
  enchantment: 'Encantamiento',
  evocation: 'Evocación',
  illusion: 'Ilusión',
  necromancy: 'Nigromancia',
  transmutation: 'Transmutación',
};

export const AOE_SHAPE_LABELS: Readonly<Record<AoeShape, string>> = {
  sphere: 'Esfera / Círculo',
  cube: 'Cubo / Cuadrado',
  cone: 'Cono',
  line: 'Línea',
};

export interface SkillDefinition {
  key: SkillKey;
  label: string;
  ability: AbilityKey;
}

export const SKILL_DEFINITIONS: ReadonlyArray<SkillDefinition> = [
  { key: 'acrobatics', label: 'Acrobacias', ability: 'dex' },
  { key: 'arcana', label: 'Conocimiento arcano', ability: 'int' },
  { key: 'athletics', label: 'Atletismo', ability: 'str' },
  { key: 'deception', label: 'Engaño', ability: 'cha' },
  { key: 'history', label: 'Historia', ability: 'int' },
  { key: 'performance', label: 'Interpretación', ability: 'cha' },
  { key: 'intimidation', label: 'Intimidación', ability: 'cha' },
  { key: 'investigation', label: 'Investigación', ability: 'int' },
  { key: 'sleightOfHand', label: 'Juego de manos', ability: 'dex' },
  { key: 'medicine', label: 'Medicina', ability: 'wis' },
  { key: 'nature', label: 'Naturaleza', ability: 'int' },
  { key: 'perception', label: 'Percepción', ability: 'wis' },
  { key: 'insight', label: 'Perspicacia', ability: 'wis' },
  { key: 'persuasion', label: 'Persuasión', ability: 'cha' },
  { key: 'religion', label: 'Religión', ability: 'int' },
  { key: 'stealth', label: 'Sigilo', ability: 'dex' },
  { key: 'survival', label: 'Supervivencia', ability: 'wis' },
  { key: 'animalHandling', label: 'Trato con animales', ability: 'wis' },
];

export const CONDITION_LABELS: Readonly<Record<Condition, string>> = {
  blinded: 'Cegado',
  charmed: 'Hechizado',
  deafened: 'Ensordecido',
  exhaustion: 'Cansancio',
  frightened: 'Asustado',
  grappled: 'Agarrado',
  incapacitated: 'Incapacitado',
  invisible: 'Invisible',
  paralyzed: 'Paralizado',
  petrified: 'Petrificado',
  poisoned: 'Envenenado',
  prone: 'Derribado',
  restrained: 'Apresado',
  stunned: 'Aturdido',
  unconscious: 'Inconsciente',
  concentrating: 'Concentración',
};

export const CLASS_SOURCE_LABELS: Readonly<Record<ClassSource, string>> = {
  phb2024: 'Oficial 2024',
  expansion_2024: 'Expansión / UA 2024',
  partnered_blood_hunter: 'Blood Hunter (Destacada)',
  featured_third_party: 'Destacada 3rd Party',
  third_party: '3rd Party',
  custom: 'Personalizada',
};

export const CREATURE_TYPE_LABELS: Readonly<Record<CreatureType, string>> = {
  humanoid: 'Humanoide',
  construct: 'Constructo',
  fey: 'Feérico',
  aberration: 'Aberración',
  ooze: 'Cieno',
  monstrosity: 'Monstruosidad',
  undead: 'Muerto viviente',
};

export const WEAPON_CATEGORY_LABELS: Readonly<Record<WeaponCategory, string>> = {
  simple_melee: 'Cuerpo a cuerpo sencilla',
  simple_ranged: 'A distancia sencilla',
  martial_melee: 'Cuerpo a cuerpo marcial',
  martial_ranged: 'A distancia marcial',
};

export const ARMOR_CATEGORY_LABELS: Readonly<Record<ArmorCategory, string>> = {
  light: 'Ligera',
  medium: 'Media',
  heavy: 'Pesada',
  shield: 'Escudo',
};

export const SIZE_LABELS: Readonly<Record<CharacterSize, string>> = {
  Small: 'Pequeño',
  Medium: 'Mediano',
};

export const CREATURE_GRID_SIZE_LABELS: Readonly<Record<CreatureGridSize, string>> = {
  Tiny: 'Diminuto',
  Small: 'Pequeño',
  Medium: 'Mediano',
  Large: 'Grande (2×2)',
  Huge: 'Enorme (3×3)',
  Gargantuan: 'Gargantuesco (4×4)',
};

export const GRID_CELLS_BY_SIZE: Readonly<Record<CreatureGridSize, number>> = {
  Tiny: 1,
  Small: 1,
  Medium: 1,
  Large: 2,
  Huge: 3,
  Gargantuan: 4,
};

export const COVER_LEVEL_LABELS: Readonly<Record<CoverLevel, string>> = {
  none: 'Sin cobertura',
  half: 'Cobertura media (+2 CA)',
  three_quarters: 'Tres cuartos (+5 CA)',
  total: 'Cobertura total',
};

export const COVER_AC_BONUS: Readonly<Record<CoverLevel, number>> = {
  none: 0,
  half: 2,
  three_quarters: 5,
  total: 0,
};

export const TERRAIN_SHAPE_LABELS: Readonly<Record<TerrainShape, string>> = {
  single: 'Casilla (1×1)',
  rect: 'Rectángulo',
  circle: 'Círculo',
  line: 'Línea',
  cone: 'Cono',
};

export const TERRAIN_KIND_LABELS: Readonly<Record<TerrainKind, string>> = {
  ground: 'Suelo / Mapa',
  building: 'Casa / Edificio',
  obstacle: 'Obstáculo sólido',
  object: 'Objeto interactivo',
  difficult_terrain: 'Terreno difícil',
  hazard: 'Peligro / Zona mágica',
};

export const TERRAIN_DIRECTION_LABELS: Readonly<Record<TerrainDirection, string>> = {
  north: 'Norte (↑)',
  south: 'Sur (↓)',
  east: 'Este (→)',
  west: 'Oeste (←)',
};

export const MAP_THEME_LABELS: Readonly<Record<MapTheme, string>> = {
  dungeon: 'Mazmorra de piedra',
  forest: 'Bosque y claro',
  cavern: 'Caverna subterránea',
  tavern: 'Taberna / Interior',
  arcane: 'Santuario arcano',
};

export const PC_TOKEN_ICON_LABELS: Readonly<Record<PcTokenIcon, string>> = {
  initials: 'Iniciales',
  sword: 'Espada',
  shield: 'Escudo',
  wand: 'Varita',
  bow: 'Arco',
  crown: 'Corona',
  flame: 'Llama',
  skull: 'Calavera',
  music: 'Música',
  leaf: 'Hoja',
  sun: 'Sol',
  moon: 'Luna',
  book: 'Grimorio',
  axe: 'Hacha',
  eye: 'Ojo',
  feather: 'Pluma',
  paw: 'Garra',
  zap: 'Rayo',
  ghost: 'Espectro',
  compass: 'Brújula',
};

export const TERRAIN_TEXTURE_LABELS: Readonly<Record<TerrainTexture, string>> = {
  solid: 'Sólido',
  stone: 'Piedra',
  brick: 'Ladrillo',
  wood: 'Madera',
  water: 'Agua',
  grass: 'Hierba',
  lava: 'Lava',
  sand: 'Arena',
  ice: 'Hielo',
  arcane_runes: 'Runas arcanas',
  mud: 'Barro',
  metal: 'Metal',
  roof_tile: 'Tejado (tejas)',
  roof_thatch: 'Tejado de paja',
  wood_floor: 'Suelo de madera',
  cobblestone: 'Adoquín',
  house_wall: 'Fachada entramada',
  carpet: 'Alfombra / Tapiz',
};

export const TERRAIN_ELEMENT_ICON_LABELS: Readonly<Record<TerrainElementIcon, string>> = {
  none: 'Ninguno',
  door: 'Puerta',
  window: 'Ventana',
  table: 'Mesa',
  chair: 'Silla / Sillón',
  bar_counter: 'Barra',
  bed: 'Cama',
  chest: 'Cofre',
  bookshelf: 'Estantería',
  fireplace: 'Chimenea',
  stairs: 'Escaleras',
  trapdoor: 'Trampilla',
  barrel: 'Barril / Cajas',
  alchemy: 'Alquimia',
  altar: 'Altar',
  throne: 'Trono',
  weapon_rack: 'Armero',
  torch: 'Antorcha',
};
