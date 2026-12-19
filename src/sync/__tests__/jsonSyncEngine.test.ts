import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ArcanaVaultDB,
  adjustCharacterHp,
  createLoreEntry,
  createPlayerNote,
  createSession,
  toggleLocalPlayerCharacter,
} from '../../db/database.ts';
import { DEMO_CAMPAIGN_ID, seedDemoCampaign } from '../../data/demoCampaign.ts';
import {
  exportPlayerCharacterReturn,
  exportPlayerSyncBundle,
  importPortableBundle,
  parseAndValidateBundle,
} from '../jsonSyncEngine.ts';

let testCounter = 0;

function makeTestDb(label: string): ArcanaVaultDB {
  testCounter += 1;
  return new ArcanaVaultDB(`ArcanaVaultTest_${label}_${testCounter}_${Date.now()}`);
}

describe('Motor NoSQL (IndexedDB/Dexie) y Sincronización JSON', () => {
  let dmDb: ArcanaVaultDB;
  let playerDb: ArcanaVaultDB;

  beforeEach(() => {
    dmDb = makeTestDb('dm');
    playerDb = makeTestDb('player');
  });

  afterEach(async () => {
    await dmDb.delete();
    await playerDb.delete();
  });

  it('filtra estrictamente todo contenido Oculto/Solo DM al exportar player_sync', async () => {
    await seedDemoCampaign(dmDb);

    const { bundle, stats } = await exportPlayerSyncBundle(dmDb, DEMO_CAMPAIGN_ID);
    const serialized = JSON.stringify(bundle);

    expect(stats.excludedSessions).toBe(1);
    expect(stats.excludedLore).toBe(1);
    expect(stats.excludedLoreBlocks).toBe(3);
    expect(stats.excludedQuests).toBe(1);
    expect(stats.excludedTimelineEvents).toBe(1);
    expect(stats.excludedPartyItems).toBe(1);
    expect(stats.excludedCharacters).toBe(1);
    expect(stats.strippedDmNotesFields).toBeGreaterThanOrEqual(4);

    // Ningún texto secreto ni clave privada puede sobrevivir en el JSON de jugadores
    expect(serialized).not.toContain('SECRETO DM');
    expect(serialized).not.toContain('dmPrivateNotes');
    expect(serialized).not.toContain('dmNotes');
    expect(serialized).not.toContain('isLocalPlayerCharacter');
    expect(serialized).not.toContain('Nezznar');
    expect(serialized).not.toContain('Iarno');
    expect(serialized).not.toContain('Zhentarim');
    expect(serialized).not.toContain('Sello cifrado');
    expect(serialized).not.toContain('sess_03_prep');

    // Lo público sigue intacto (IndexedDB devuelve por orden lexicográfico de id)
    expect(bundle.sessions.map((s) => s.id).toSorted()).toEqual(['sess_01', 'sess_02']);
    expect(bundle.lore.map((l) => l.id).toSorted()).toEqual([
      'lore_halia',
      'lore_phandalin',
      'lore_sildar',
    ]);
    expect(bundle.characters.map((c) => c.id).toSorted()).toEqual(['char_lyra', 'char_thrain']);
  });

  it('realiza Merge sin pérdida de notas personales ni del personaje local del jugador', async () => {
    await seedDemoCampaign(dmDb);

    // Revisión 1 exportada por el DM -> importada por el jugador
    const rev1 = await exportPlayerSyncBundle(dmDb, DEMO_CAMPAIGN_ID);
    const import1 = await importPortableBundle(playerDb, rev1.bundle);
    expect(import1.updatedSessions).toBe(2);

    // El jugador marca su personaje como local, modifica PG/temp y añade una nota privada
    await toggleLocalPlayerCharacter(playerDb, 'char_thrain');
    await adjustCharacterHp(playerDb, 'char_thrain', -11, 'current');
    await adjustCharacterHp(playerDb, 'char_thrain', 6, 'temp');
    const localNote = await createPlayerNote(playerDb, {
      campaignId: DEMO_CAMPAIGN_ID,
      title: 'Mi teoría secreta de jugador',
      content: 'Creo que el alcalde sabe más de lo que dice sobre los goblins.',
      tags: ['teoria', 'sesion-2'],
      pinned: true,
    });

    // Mientras tanto el DM desbloquea una sesión nueva y un nuevo PNJ en revisión 2
    await createSession(dmDb, {
      campaignId: DEMO_CAMPAIGN_ID,
      sessionNumber: 4,
      title: 'El Eco en las Profundidades',
      summary: 'El grupo encuentra el pórtico rúnico de la mina.',
      highlights: ['Descubren el sello enano antiguo.'],
      lootAwarded: ['180 po'],
      visibility: 'public',
      dmNotes: 'SECRETO DM: El pórtico se abrirá con sangre enana.',
    });
    await createLoreEntry(dmDb, {
      campaignId: DEMO_CAMPAIGN_ID,
      category: 'npc',
      title: 'Gundren Rockseeker',
      summary: 'Mercader enano rescatado por el grupo.',
      body: 'Exhausto pero decidido a restaurar la Forja del Eco.',
      dmSecretBlock: 'SECRETO DM: Esconde un segundo mapa cosido en su bota.',
      tags: ['enano', 'rescatado'],
      visibility: 'public',
    });

    // El DM también modifica los PG de Thrain en su propia BD (para probar protección local)
    await adjustCharacterHp(dmDb, 'char_thrain', 5, 'current');

    const rev2 = await exportPlayerSyncBundle(dmDb, DEMO_CAMPAIGN_ID);
    const import2 = await importPortableBundle(playerDb, rev2.bundle);

    expect(import2.preservedPlayerNotes).toBe(1);
    expect(import2.preservedLocalCharacterIds).toContain('char_thrain');

    // Comprobar novedades del DM en BD del jugador
    const playerSessions = await playerDb.sessions.toArray();
    expect(playerSessions.some((s) => s.title === 'El Eco en las Profundidades')).toBe(true);
    const playerLore = await playerDb.lore.toArray();
    expect(playerLore.some((l) => l.title === 'Gundren Rockseeker')).toBe(true);
    expect(JSON.stringify(playerLore)).not.toContain('SECRETO DM');

    // Comprobar preservación exacta de datos locales del jugador
    const preservedNote = await playerDb.playerNotes.get(localNote.id);
    expect(preservedNote?.content).toBe(
      'Creo que el alcalde sabe más de lo que dice sobre los goblins.',
    );
    const preservedChar = await playerDb.characters.get('char_thrain');
    expect(preservedChar?.hitPoints.current).toBe(15); // 26 - 11
    expect(preservedChar?.hitPoints.temp).toBe(10); // 4 + 6
    expect(preservedChar?.isLocalPlayerCharacter).toBe(true);
  });

  it('permite retornar la ficha y notas del jugador al DM sin borrar dmNotes del DM', async () => {
    await seedDemoCampaign(dmDb);
    const sync = await exportPlayerSyncBundle(dmDb, DEMO_CAMPAIGN_ID);
    await importPortableBundle(playerDb, sync.bundle);

    await adjustCharacterHp(playerDb, 'char_thrain', -9, 'current');
    const sharedNote = await createPlayerNote(playerDb, {
      campaignId: DEMO_CAMPAIGN_ID,
      title: 'Diario de Thrain tras el combate',
      content: 'Gasté mi Toma de Aliento antes de cruzar el puente.',
      tags: ['combate'],
    });

    const returnBundle = await exportPlayerCharacterReturn(
      playerDb,
      DEMO_CAMPAIGN_ID,
      'char_thrain',
      [sharedNote.id],
    );
    const validation = parseAndValidateBundle(JSON.stringify(returnBundle));
    expect(validation.ok).toBe(true);
    if (!validation.ok) return;

    await importPortableBundle(dmDb, validation.bundle);

    const updatedInDm = await dmDb.characters.get('char_thrain');
    expect(updatedInDm?.hitPoints.current).toBe(17); // 26 - 9
    expect(updatedInDm?.dmNotes).toContain('SECRETO DM: El abuelo de Thrain');

    const importedNoteInDm = await dmDb.playerNotes.get(sharedNote.id);
    expect(importedNoteInDm?.title).toBe('Diario de Thrain tras el combate');
  });

  it('rechaza JSON corrupto, schemaVersion incompatible o player_sync con campos privados', async () => {
    const broken = parseAndValidateBundle('{ invalid json');
    expect(broken.ok).toBe(false);

    const wrongVersion = parseAndValidateBundle(
      JSON.stringify({ schemaVersion: 99, bundleType: 'player_sync' }),
    );
    expect(wrongVersion.ok).toBe(false);
    if (!wrongVersion.ok) {
      expect(wrongVersion.error).toContain('99');
    }

    await seedDemoCampaign(dmDb);
    const { bundle } = await exportPlayerSyncBundle(dmDb, DEMO_CAMPAIGN_ID);
    const poisoned = {
      ...bundle,
      campaign: {
        ...bundle.campaign,
        dmPrivateNotes: 'Campo colado maliciosamente',
      },
    };
    const rejectedPoison = parseAndValidateBundle(JSON.stringify(poisoned));
    expect(rejectedPoison.ok).toBe(false);
  });
});
