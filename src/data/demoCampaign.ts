import type {
  CampaignDoc,
  CharacterDoc,
  LoreDoc,
  PlayerNoteDoc,
  SessionDoc,
} from '../domain/schemas.ts';
import type { ArcanaVaultDB } from '../db/database.ts';

export const DEMO_CAMPAIGN_ID = 'camp_corona_quebrada';

export interface DemoDataset {
  campaign: CampaignDoc;
  sessions: SessionDoc[];
  lore: LoreDoc[];
  characters: CharacterDoc[];
  playerNotes: PlayerNoteDoc[];
}

export function buildDemoDataset(): DemoDataset {
  const now = '2026-12-18T20:00:00.000Z';

  const campaign: CampaignDoc = {
    id: DEMO_CAMPAIGN_ID,
    title: 'La Corona Quebrada de Phandalin',
    setting: 'Reinos Olvidados · Costa de la Espada',
    systemEdition: '5e-2024',
    role: 'dm',
    dmName: 'Elena (DM)',
    inGameDate: '14 de Mirtul, 1492 CV',
    synopsis:
      'Una antigua reliquia enana ha empezado a fragmentarse bajo las colinas de Phandalin. Entre caravanas desaparecidas, gremios rivales y susurros de la Marca Oscura, el grupo debe decidir quién merece heredar la Forja del Eco.',
    sharedNotes:
      'Acuerdos del grupo:\n- La carreta de provisiones de Gundren se guarda en la Posada Stonehill.\n- El código de la bolsa común se reparte después de cada expedición.\n- Sildar prometió cartas de recomendación para la Alianza de los Lores.',
    dmPrivateNotes:
      'SECRETO DM: La Araña Negra no es un simple saqueador drow; trabaja con un emisario infiltrado dentro del Consejo de Phandalin. El alcaldesaco oculta el sello en su escritorio falso.',
    timeline: [
      {
        id: 'tl_01',
        inGameDate: '2 de Mirtul, 1492 CV',
        title: 'Emboscada en el Camino Triboar',
        description:
          'El grupo rescató a Sildar Hallwinter de la cueva Cragmaw y recuperó los mapas de suministros.',
        visibility: 'public',
      },
      {
        id: 'tl_02',
        inGameDate: '9 de Mirtul, 1492 CV',
        title: 'Llegada a Phandalin y pacto con los Leones',
        description:
          'La posada Stonehill se convirtió en el cuartel del grupo tras devolver el cargamento a Linene.',
        visibility: 'public',
      },
      {
        id: 'tl_03',
        inGameDate: '16 de Mirtul, 1492 CV',
        title: 'Traición planeada en el Ayuntamiento',
        description:
          'SECRETO DM: Los mensajeros de Nezznar intentarán robar el mapa de la cueva mientras el grupo explora la mansión Tresendar.',
        visibility: 'dm_only',
      },
    ],
    quests: [
      {
        id: 'quest_01',
        title: 'Encontrar a Gundren Rockseeker',
        status: 'active',
        summary:
          'Averiguar el paradero del enano mercader y del mapa original de la Mina del Eco.',
        reward: '150 po y participación del 10% en la forja',
        visibility: 'public',
        dmNotes: 'Gundren sigue vivo en el Castillo Cragmaw bajo custodia de King Grol.',
      },
      {
        id: 'quest_02',
        title: 'Desalojar a los Marcas Rojas',
        status: 'completed',
        summary:
          'Expulsar a la banda que intimida a los granjeros y comerciantes de @Phandalin.',
        reward: 'Gratitud del pueblo y 100 po del fondo común',
        visibility: 'public',
      },
      {
        id: 'quest_03',
        title: 'El Espía de la Alianza',
        status: 'active',
        summary:
          'SECRETO DM: Descubrir quién filtra los movimientos de @Sildar Hallwinter antes de la sesión 5.',
        reward: 'Favor secreto de los Arpistas',
        visibility: 'dm_only',
        dmNotes: 'Pista clave escondida en el anillo de lacre de @Halia Thornton.',
      },
    ],
    partyCurrency: { cp: 45, sp: 180, ep: 0, gp: 340, pp: 2 },
    partyInventory: [
      {
        id: 'item_01',
        name: 'Espada larga +1 "Alba de Plata"',
        quantity: 1,
        weight: 3,
        isMagical: true,
        rarity: 'uncommon',
        attuned: false,
        description:
          'Brilla tenuemente cuando hay muertos vivientes a menos de 9 metros. Hallada en la cripta bajo la mansión.',
        visibility: 'public',
      },
      {
        id: 'item_02',
        name: 'Botas de salto y zancada',
        quantity: 1,
        weight: 1,
        isMagical: true,
        rarity: 'uncommon',
        attuned: true,
        description: 'Tu velocidad al caminar no se reduce por carga ni armadura pesada.',
        visibility: 'public',
      },
      {
        id: 'item_03',
        name: 'Sello cifrado de la Araña Negra',
        quantity: 1,
        weight: 0.1,
        isMagical: true,
        rarity: 'rare',
        attuned: false,
        description:
          'SECRETO DM: Abre el pasadizo astral escondido tras el trono de la Forja del Eco.',
        visibility: 'dm_only',
      },
    ],
    syncRevision: 2,
    createdAt: '2026-12-01T18:00:00.000Z',
    updatedAt: now,
  };

  const sessions: SessionDoc[] = [
    {
      id: 'sess_01',
      campaignId: DEMO_CAMPAIGN_ID,
      sessionNumber: 1,
      title: 'Goblins en el Camino Triboar',
      playedAt: '2026-12-05',
      summary:
        'El grupo escoltaba suministros hacia @Phandalin cuando descubrió los caballos de Gundren emboscados. Tras seguir el rastro hasta el escondite Cragmaw, liberaron a @Sildar Hallwinter.',
      highlights: [
        'Lyra negoció la rendición de un goblin guía con un discurso impecable.',
        'Thrain aguantó la línea del río con solo 2 PG restantes.',
      ],
      lootAwarded: ['120 po en monedas sueltas', 'Caja sellada con emblema de los Leones', '2 pociones de curación'],
      xpOrMilestone: 'Hito alcanzado: Nivel 2',
      visibility: 'public',
      dmNotes: 'El lobo de la entrada escapó herido hacia el norte; podría avisar al castillo.',
      updatedAt: '2026-12-05T23:30:00.000Z',
    },
    {
      id: 'sess_02',
      campaignId: DEMO_CAMPAIGN_ID,
      sessionNumber: 2,
      title: 'Sombras bajo la Mansión Tresendar',
      playedAt: '2026-12-12',
      summary:
        'Al investigar los sótanos de la mansión en ruinas, el grupo derrotó a los lugartenientes de los Marcas Rojas y descubrió una carta dirigida a un tal "Bastón de Cristal".',
      highlights: [
        'Descubrimiento de la cripta sellada y recuperación de la espada "Alba de Plata".',
        'Primer encuentro sospechoso con @Halia Thornton en el Gremio de Mineros.',
      ],
      lootAwarded: ['Espada larga +1 "Alba de Plata"', 'Carta lacrada sin destinatario', '220 po'],
      xpOrMilestone: 'Hito alcanzado: Nivel 3',
      visibility: 'public',
      dmNotes: 'El jugador de Lyra sospecha de Halia pero aún no ha visto su tatuaje de los Zhentarim.',
      updatedAt: '2026-12-12T23:45:00.000Z',
    },
    {
      id: 'sess_03_prep',
      campaignId: DEMO_CAMPAIGN_ID,
      sessionNumber: 3,
      title: 'La Trampa del Castillo Cragmaw (Preparación)',
      playedAt: '2026-12-22',
      summary:
        'SECRETO DM: Emboscada doppelganger en la torre norte si el grupo entra de día sin reconocimiento.',
      highlights: ['Refuerzos hobgoblin llegan en la ronda 3 si suena el cuerno.'],
      lootAwarded: ['Mapa verdadero de la Cueva del Eco', 'Anillo de protección'],
      xpOrMilestone: 'Hito planeado: Nivel 4',
      visibility: 'dm_only',
      dmNotes: 'Si salvan a Gundren en menos de 4 turnos, revelar la cámara secreta de la corona.',
      updatedAt: now,
    },
  ];

  const lore: LoreDoc[] = [
    {
      id: 'lore_phandalin',
      campaignId: DEMO_CAMPAIGN_ID,
      category: 'location',
      title: 'Phandalin',
      slug: 'phandalin',
      summary: 'Pueblo fronterizo de mineros y comerciantes levantado sobre ruinas antiguas.',
      blocks: [
        {
          id: 'blk_ph_1',
          heading: 'Descripción general',
          markdown:
            'Situado a los pies de las Montañas Espada, Phandalin bulle con rumores de plata y viejas leyendas. La Posada Stonehill y el Puesto de @Sildar Hallwinter sirven como punto de encuentro.',
          visibility: 'public',
        },
        {
          id: 'blk_ph_2',
          heading: 'Túneles ocultos (Solo DM)',
          markdown:
            'SECRETO DM: Existe una galería derrumbada bajo el pozo central que conecta directamente con el santuario de la Corona Quebrada.',
          visibility: 'dm_only',
        },
      ],
      tags: ['pueblo', 'costa-de-la-espada', 'base'],
      linkedEntityIds: ['lore_sildar'],
      visibility: 'public',
      dmNotes: 'Aumentar la tensión entre mineros y comerciantes tras la sesión 3.',
      updatedAt: now,
    },
    {
      id: 'lore_sildar',
      campaignId: DEMO_CAMPAIGN_ID,
      category: 'npc',
      title: 'Sildar Hallwinter',
      slug: 'sildar-hallwinter',
      summary: 'Veterano caballero y agente de la Alianza de los Lores en @Phandalin.',
      blocks: [
        {
          id: 'blk_sil_1',
          heading: 'Apariencia y trato',
          markdown:
            'Un guerrero de gesto firme pero honorable, marcado por el cautiverio Cragmaw. Busca restaurar el orden en la región y hallar a su amigo Gundren.',
          visibility: 'public',
        },
        {
          id: 'blk_sil_2',
          heading: 'Motivación secreta',
          markdown:
            'SECRETO DM: Sildar teme que su superior Iarno Albrek haya traicionado a la Alianza y oculta su sospecha para no desmoralizar a la milicia local.',
          visibility: 'dm_only',
        },
      ],
      tags: ['pnj', 'alianza-de-los-lores', 'aliado'],
      linkedEntityIds: ['lore_phandalin'],
      visibility: 'public',
      updatedAt: now,
    },
    {
      id: 'lore_halia',
      campaignId: DEMO_CAMPAIGN_ID,
      category: 'faction',
      title: 'Halia Thornton',
      slug: 'halia-thornton',
      summary: 'Maestra ambiciosa del Gremio de Mineros de @Phandalin.',
      blocks: [
        {
          id: 'blk_hal_1',
          heading: 'Papel en el pueblo',
          markdown:
            'Organiza las concesiones mineras y posee más influencia práctica que el propio alcalde. Paga bien por información sobre rutas seguras.',
          visibility: 'public',
        },
        {
          id: 'blk_hal_2',
          heading: 'Afiliación oculta',
          markdown:
            'SECRETO DM: Halia es agente de alto rango de los Zhentarim y quiere eliminar a los Marcas Rojas para quedarse con la mina.',
          visibility: 'dm_only',
        },
      ],
      tags: ['faccion', 'gremio', 'comercio'],
      linkedEntityIds: ['lore_phandalin'],
      visibility: 'public',
      updatedAt: now,
    },
    {
      id: 'lore_nezznar',
      campaignId: DEMO_CAMPAIGN_ID,
      category: 'npc',
      title: 'Nezznar, la Araña Negra',
      slug: 'nezznar-la-arana-negra',
      summary: 'SECRETO DM: Antagonista drow que busca despertar la Forja del Eco.',
      blocks: [
        {
          id: 'blk_nez_1',
          heading: 'Plan maestro',
          markdown:
            'SECRETO DM: Planea utilizar el fragmento de la Corona Quebrada para vincular a la Forja del Eco con un nexo en la Infraoscuridad.',
          visibility: 'dm_only',
        },
      ],
      tags: ['villano', 'drow', 'arana-negra'],
      linkedEntityIds: [],
      visibility: 'dm_only',
      dmNotes: 'No revelar su nombre completo hasta que el grupo encuentre su diario cifrado.',
      updatedAt: now,
    },
  ];

  const characters: CharacterDoc[] = [
    {
      id: 'char_thrain',
      campaignId: DEMO_CAMPAIGN_ID,
      kind: 'pc',
      name: 'Thrain Escudoférreo',
      playerName: 'Mateo',
      species: 'Enano de las Colinas',
      className: 'Guerrero',
      subclass: 'Maestro de Batalla',
      background: 'Soldado',
      level: 3,
      proficiencyBonus: 2,
      armorClass: 18,
      speed: 25,
      heroicInspiration: true,
      hitPoints: { current: 26, max: 31, temp: 4, hitDice: '3d10' },
      abilities: { str: 16, dex: 12, con: 16, int: 10, wis: 13, cha: 8 },
      savingThrowProficiencies: ['str', 'con'],
      skillProficiencies: {
        athletics: 'proficient',
        intimidation: 'proficient',
        perception: 'proficient',
        survival: 'proficient',
      },
      spellSlots: [],
      features: [
        {
          id: 'feat_01',
          name: 'Toma de Aliento',
          source: 'Guerrero',
          description: 'Como acción adicional recuperas 1d10 + nivel PG.',
        },
      ],
      inventory: [
        {
          id: 'cinv_01',
          name: 'Hacha de batalla enana',
          quantity: 1,
          weight: 4,
          isMagical: false,
          description: 'Arma heredada de la clan Escudoférreo.',
          visibility: 'public',
        },
      ],
      currency: { cp: 10, sp: 24, ep: 0, gp: 55, pp: 0 },
      conditions: [],
      isLocalPlayerCharacter: true,
      visibility: 'public',
      dmNotes: 'SECRETO DM: El abuelo de Thrain forjó uno de los remaches de la Corona Quebrada.',
      updatedAt: now,
    },
    {
      id: 'char_lyra',
      campaignId: DEMO_CAMPAIGN_ID,
      kind: 'pc',
      name: 'Lyra Vientonoche',
      playerName: 'Sofía',
      species: 'Elfa del Bosque',
      className: 'Maga',
      subclass: 'Evocación',
      background: 'Erudita',
      level: 3,
      proficiencyBonus: 2,
      armorClass: 13,
      speed: 35,
      heroicInspiration: false,
      hitPoints: { current: 18, max: 20, temp: 0, hitDice: '3d6' },
      abilities: { str: 8, dex: 14, con: 12, int: 17, wis: 13, cha: 12 },
      savingThrowProficiencies: ['int', 'wis'],
      skillProficiencies: {
        arcana: 'proficient',
        history: 'proficient',
        investigation: 'expertise',
        persuasion: 'proficient',
      },
      spellSlots: [
        { level: 1, max: 4, used: 1 },
        { level: 2, max: 2, used: 0 },
      ],
      features: [
        {
          id: 'feat_02',
          name: 'Esculpir Conjuros',
          source: 'Maga · Evocación',
          description: 'Protege aliados dentro del área de tus conjuros de evocación.',
        },
      ],
      inventory: [
        {
          id: 'cinv_02',
          name: 'Grimorio con cierre de latón',
          quantity: 1,
          weight: 3,
          isMagical: false,
          description: 'Contiene conjuros de nivel 1 y 2 anotados en élfico.',
          visibility: 'public',
        },
      ],
      currency: { cp: 0, sp: 18, ep: 0, gp: 42, pp: 0 },
      conditions: ['concentrating'],
      isLocalPlayerCharacter: false,
      visibility: 'public',
      dmNotes: 'SECRETO DM: Detecta magia residual si toca el sello de Nezznar.',
      updatedAt: now,
    },
    {
      id: 'char_dm_spy',
      campaignId: DEMO_CAMPAIGN_ID,
      kind: 'npc_sheet',
      name: 'Iarno "Bastón de Cristal"',
      species: 'Humano',
      className: 'Mago',
      level: 4,
      proficiencyBonus: 2,
      armorClass: 12,
      speed: 30,
      heroicInspiration: false,
      hitPoints: { current: 24, max: 24, temp: 0, hitDice: '4d8' },
      abilities: { str: 9, dex: 14, con: 12, int: 17, wis: 12, cha: 11 },
      savingThrowProficiencies: ['int', 'wis'],
      skillProficiencies: { arcana: 'proficient', deception: 'proficient' },
      spellSlots: [
        { level: 1, max: 4, used: 0 },
        { level: 2, max: 3, used: 0 },
      ],
      features: [],
      inventory: [],
      currency: { cp: 0, sp: 0, ep: 0, gp: 130, pp: 0 },
      conditions: [],
      isLocalPlayerCharacter: false,
      visibility: 'dm_only',
      dmNotes: 'SECRETO DM: Ficha reservada para el enfrentamiento o juicio posterior.',
      updatedAt: now,
    },
  ];

  const playerNotes: PlayerNoteDoc[] = [
    {
      id: 'note_demo_01',
      campaignId: DEMO_CAMPAIGN_ID,
      title: 'Sospechas sobre el Gremio de Mineros',
      content:
        'Halia preguntó demasiado rápido por la carta de la mansión Tresendar. No mostrarle el mapa completo hasta hablar en privado con Sildar.',
      tags: ['pista', 'halia'],
      linkedEntityId: 'lore_halia',
      pinned: true,
      createdAt: '2026-12-13T10:00:00.000Z',
      updatedAt: '2026-12-13T10:00:00.000Z',
    },
  ];

  return { campaign, sessions, lore, characters, playerNotes };
}

export async function seedDemoCampaign(targetDb: ArcanaVaultDB): Promise<CampaignDoc> {
  const dataset = buildDemoDataset();
  await targetDb.transaction(
    'rw',
    [
      targetDb.campaigns,
      targetDb.sessions,
      targetDb.lore,
      targetDb.characters,
      targetDb.playerNotes,
    ],
    async () => {
      await targetDb.campaigns.put(dataset.campaign);
      await targetDb.sessions.bulkPut(dataset.sessions);
      await targetDb.lore.bulkPut(dataset.lore);
      await targetDb.characters.bulkPut(dataset.characters);
      await targetDb.playerNotes.bulkPut(dataset.playerNotes);
    },
  );
  return dataset.campaign;
}
