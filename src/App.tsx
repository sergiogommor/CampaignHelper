import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeftRight,
  BookOpen,
  Compass,
  Crown,
  Database,
  Eye,
  Map as MapIcon,
  Plus,
  ScrollText,
  Search,
  ShieldAlert,
  Swords,
  Trash2,
  UserRound,
  Users,
} from './components/icons.tsx';
import { db, deleteCampaignCascade } from './db/database.ts';
import type {
  CharacterDoc,
  DiceRollDoc,
  EncounterDoc,
  LoreDoc,
  PlayerNoteDoc,
  SessionDoc,
} from './domain/schemas.ts';
import { seedDemoCampaign } from './data/demoCampaign.ts';
import { ThemeSelector } from './components/ThemeSelector.tsx';
import { ImportExportModal } from './components/ImportExportModal.tsx';
import { GlobalSearchModal, type AppSection } from './components/GlobalSearchModal.tsx';
import { NewCampaignModal } from './components/NewCampaignModal.tsx';
import { CampaignOverviewView } from './components/CampaignOverviewView.tsx';
import { SessionDiaryView } from './components/SessionDiaryView.tsx';
import { LorePreviewView } from './components/LorePreviewView.tsx';
import { PartyAndNotesView } from './components/PartyAndNotesView.tsx';
import { CharactersHubView } from './components/CharactersHubView.tsx';
import { CombatView } from './components/CombatView.tsx';
import { DmToolkitView } from './components/DmToolkitView.tsx';
import { WorldMapsView } from './components/WorldMapsView.tsx';
import { CharacterCreatorModal } from './components/CharacterCreatorModal.tsx';
import { CharacterSheetModal } from './components/CharacterSheetModal.tsx';
import { VAULT_CAMPAIGN_ID } from './db/database.ts';

const ACTIVE_CAMPAIGN_KEY = 'arcana-active-campaign-id';

export function App() {
  const campaigns = useLiveQuery(() => db.campaigns.orderBy('updatedAt').reverse().toArray(), []);

  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(ACTIVE_CAMPAIGN_KEY);
    } catch {
      return null;
    }
  });
  const [section, setSection] = useState<AppSection>('overview');
  const [previewAsPlayer, setPreviewAsPlayer] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [newCampaignOpen, setNewCampaignOpen] = useState(false);
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [openSheetCharId, setOpenSheetCharId] = useState<string | null>(null);
  const [ioModalOpen, setIoModalOpen] = useState(false);
  const [ioInitialTab, setIoInitialTab] = useState<'import' | 'export'>('import');
  const [statusMessage, setStatusMessage] = useState('');

  const activeCampaign =
    campaigns?.find((c) => c.id === selectedCampaignId) ?? campaigns?.[0] ?? null;
  const activeId = activeCampaign?.id ?? null;

  useEffect(() => {
    if (activeId) {
      try {
        localStorage.setItem(ACTIVE_CAMPAIGN_KEY, activeId);
      } catch {
        // Ignorar errores de almacenamiento
      }
    }
  }, [activeId]);

  useEffect(() => {
    document.title = activeCampaign
      ? `${activeCampaign.title} | Grimorio Local`
      : 'Grimorio Local — Campañas D&D 5e / 2024';
  }, [activeCampaign]);

  const sessions: SessionDoc[] =
    useLiveQuery(
      async (): Promise<SessionDoc[]> =>
        activeId ? db.sessions.where('campaignId').equals(activeId).toArray() : [],
      [activeId],
    ) ?? [];

  const lore: LoreDoc[] =
    useLiveQuery(
      async (): Promise<LoreDoc[]> =>
        activeId ? db.lore.where('campaignId').equals(activeId).toArray() : [],
      [activeId],
    ) ?? [];

  const allCharacters: CharacterDoc[] =
    useLiveQuery(async (): Promise<CharacterDoc[]> => db.characters.toArray(), []) ?? [];

  const characters: CharacterDoc[] = activeId
    ? allCharacters.filter((c) => c.campaignId === activeId)
    : [];

  const openSheetCharacter = openSheetCharId
    ? (allCharacters.find((c) => c.id === openSheetCharId) ?? null)
    : null;

  const playerNotes: PlayerNoteDoc[] =
    useLiveQuery(
      async (): Promise<PlayerNoteDoc[]> =>
        activeId ? db.playerNotes.where('campaignId').equals(activeId).toArray() : [],
      [activeId],
    ) ?? [];

  const encounters: EncounterDoc[] =
    useLiveQuery(
      async (): Promise<EncounterDoc[]> =>
        activeId ? db.encounters.where('campaignId').equals(activeId).toArray() : [],
      [activeId],
    ) ?? [];

  const diceLogs: DiceRollDoc[] =
    useLiveQuery(
      async (): Promise<DiceRollDoc[]> =>
        activeId ? db.diceLogs.where('campaignId').equals(activeId).toArray() : [],
      [activeId],
    ) ?? [];

  // Atajos globales Ctrl+K / Cmd+K y Alt+D (Pantalla DM)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.altKey && event.key.toLowerCase() === 'd' && activeId) {
        event.preventDefault();
        setSection('dm_toolkit');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeId]);

  const notify = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => {
      setStatusMessage((current) => (current === msg ? '' : current));
    }, 5000);
  };

  const isDm = activeCampaign?.role === 'dm';
  const hideDmSecrets = !isDm || previewAsPlayer;

  const visibleSessionsCount = hideDmSecrets
    ? sessions.filter((s) => s.visibility === 'public').length
    : sessions.length;
  const visibleLoreCount = hideDmSecrets
    ? lore.filter((l) => l.visibility === 'public').length
    : lore.length;

  const handleLoadDemo = async () => {
    const demo = await seedDemoCampaign(db);
    setSelectedCampaignId(demo.id);
    setSection('overview');
    setPreviewAsPlayer(false);
    notify('Campaña demo "La Corona Quebrada de Phandalin" cargada en IndexedDB.');
  };

  const handleDeleteActive = async () => {
    if (!activeCampaign) return;
    const confirmed = window.confirm(
      `¿Eliminar "${activeCampaign.title}" y todos sus documentos locales en este navegador?`,
    );
    if (!confirmed) return;
    const removedTitle = activeCampaign.title;
    await deleteCampaignCascade(db, activeCampaign.id);
    setSelectedCampaignId(null);
    notify(`Campaña "${removedTitle}" eliminada de IndexedDB.`);
  };

  const navItems: Array<{ id: AppSection; label: string; icon: typeof Compass }> = [
    { id: 'overview', label: 'Panel', icon: Compass },
    { id: 'sessions', label: 'Sesiones', icon: ScrollText },
    { id: 'lore', label: 'Enciclopedia', icon: BookOpen },
    { id: 'maps', label: 'Mapas', icon: MapIcon },
    { id: 'party', label: 'Grupo y Notas', icon: Users },
    { id: 'combat', label: 'Combate', icon: Swords },
    { id: 'dm_toolkit', label: 'Pantalla DM', icon: ShieldAlert },
  ];

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-text-primary lg:flex-row">
      <a href="#main-content" className="visually-hidden skip-link">
        Saltar al contenido principal
      </a>

      {/* Barra lateral en escritorio / cabecera adaptable en móvil */}
      <aside className="border-b border-subtle bg-surface lg:flex lg:w-72 lg:shrink-0 lg:flex-col lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between gap-3 px-4 py-4 lg:border-b lg:border-subtle">
          <div className="min-w-0 border-l-2 border-l-gold pl-2.5">
            <p className="truncate font-display text-lg font-semibold tracking-tight text-text-primary">
              Grimorio Local
            </p>
            <p className="font-mono text-[10px] uppercase tracking-wider text-text-muted">
              D&amp;D 5e / 2024 · Offline
            </p>
          </div>
          <ThemeSelector />
        </div>

        <div className="space-y-4 px-4 py-3 lg:flex-1 lg:overflow-y-auto lg:py-4">
          {/* Selector de campañas */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="campaign-switcher" className="text-xs font-medium text-text-muted">
                Campaña activa
              </label>
              <button
                type="button"
                onClick={() => setNewCampaignOpen(true)}
                className="inline-flex items-center gap-1 text-xs font-medium text-gold hover:underline"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Nueva
              </button>
            </div>
            <select
              id="campaign-switcher"
              value={activeCampaign?.id ?? ''}
              onChange={(e) => {
                setSelectedCampaignId(e.target.value || null);
                setPreviewAsPlayer(false);
              }}
              className="min-h-10 w-full rounded-sm border border-subtle bg-canvas px-3 text-sm text-text-primary"
            >
              {!campaigns || campaigns.length === 0 ? (
                <option value="">Sin campañas locales</option>
              ) : (
                campaigns.map((camp) => (
                  <option key={camp.id} value={camp.id}>
                    {camp.title} ({camp.role === 'dm' ? 'DM' : 'Jugador'})
                  </option>
                ))
              )}
            </select>
          </div>

          {/* Navegación principal */}
          <nav aria-label="Principal">
            <ul className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0">
              {activeCampaign
                ? navItems.map((item) => {
                    const Icon = item.icon;
                    const active = section === item.id;
                    return (
                      <li key={item.id} className="shrink-0">
                        <button
                          type="button"
                          aria-current={active ? 'page' : undefined}
                          onClick={() => setSection(item.id)}
                          className={`flex min-h-10 w-full items-center gap-2.5 rounded-sm border-l-2 px-3 text-sm font-medium transition-colors ${
                            active
                              ? 'border-l-gold bg-elevated text-text-primary'
                              : 'border-l-transparent text-text-muted hover:bg-elevated/60 hover:text-text-primary'
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{item.label}</span>
                        </button>
                      </li>
                    );
                  })
                : null}
              <li className="shrink-0">
                <button
                  type="button"
                  aria-current={section === 'characters' ? 'page' : undefined}
                  onClick={() => setSection('characters')}
                  className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-sm border-l-2 px-3 text-sm font-medium transition-colors ${
                    section === 'characters'
                      ? 'border-l-gold bg-elevated text-text-primary'
                      : 'border-l-transparent text-text-muted hover:bg-elevated/60 hover:text-text-primary'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <UserRound className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Mis Personajes</span>
                  </span>
                  <span className="rounded-sm border border-subtle bg-surface px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-gold">
                    {allCharacters.length}
                  </span>
                </button>
              </li>
            </ul>
          </nav>

          {/* Acciones rápidas */}
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="inline-flex min-h-10 items-center justify-between gap-2 rounded-sm border border-subtle bg-elevated px-3 text-sm text-text-muted transition-colors hover:border-gold hover:text-text-primary"
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Buscar</span>
              </span>
              <kbd className="hidden rounded-sm border border-subtle bg-surface px-1.5 py-0.5 font-mono text-[10px] sm:inline">
                Ctrl+K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => {
                setIoInitialTab(activeCampaign ? 'export' : 'import');
                setIoModalOpen(true);
              }}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-sm border border-gold/60 bg-gold/10 px-3 text-sm font-semibold text-gold transition-colors hover:bg-gold/20"
            >
              <ArrowLeftRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>JSON Sync</span>
            </button>
          </div>
        </div>

        {/* Estado inferior local-first */}
        {activeCampaign ? (
          <div className="hidden border-t border-subtle px-4 py-3 text-xs lg:block">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-medium text-text-primary">
                {isDm ? (
                  <Crown className="h-3.5 w-3.5 text-crimson" aria-hidden="true" />
                ) : (
                  <UserRound className="h-3.5 w-3.5 text-emerald" aria-hidden="true" />
                )}
                {isDm ? 'Modo Dungeon Master' : 'Modo Jugador'}
              </span>
              <button
                type="button"
                aria-label={`Eliminar campaña ${activeCampaign.title}`}
                onClick={() => void handleDeleteActive()}
                className="rounded-sm p-1 text-text-muted hover:text-crimson"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-1 flex items-center gap-1.5 text-text-muted">
              <Database className="h-3 w-3 text-emerald" aria-hidden="true" />
              IndexedDB local (Dexie.js)
            </p>
          </div>
        ) : null}
      </aside>

      {/* Área principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-subtle bg-surface px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-sm border border-subtle bg-elevated px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider text-text-muted">
              <Database className="h-3.5 w-3.5 text-emerald" aria-hidden="true" />
              Local · Sin servidor
            </span>
            {activeCampaign ? (
              <span
                className={`rounded-sm border px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider ${
                  isDm
                    ? previewAsPlayer
                      ? 'border-gold/50 bg-gold/10 text-gold'
                      : 'border-crimson/50 bg-crimson/10 text-crimson'
                    : 'border-subtle bg-elevated text-text-primary'
                }`}
              >
                {isDm
                  ? previewAsPlayer
                    ? 'Vista Previa Jugador'
                    : 'Modo DM'
                  : 'Modo Jugador'}
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isDm ? (
              <button
                type="button"
                aria-pressed={previewAsPlayer}
                onClick={() => setPreviewAsPlayer((prev) => !prev)}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-sm border px-3 text-xs font-medium transition-colors ${
                  previewAsPlayer
                    ? 'border-gold bg-gold/15 text-gold'
                    : 'border-subtle bg-elevated text-text-primary hover:border-gold'
                }`}
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                {previewAsPlayer ? 'Salir de vista jugador' : 'Ver como jugador'}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setIoInitialTab('import');
                setIoModalOpen(true);
              }}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-sm border border-subtle bg-elevated px-3 text-xs font-medium text-text-primary hover:border-gold"
            >
              Importar JSON
            </button>
          </div>
        </header>

        <div
          role="status"
          aria-live="polite"
          className={
            statusMessage
              ? 'border-b border-emerald/40 bg-emerald/15 px-4 py-2 text-sm font-medium text-emerald sm:px-6'
              : 'visually-hidden'
          }
        >
          {statusMessage}
        </div>

        <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
          {!campaigns ? (
            <p className="py-12 text-center text-sm text-text-muted">
              Abriendo base de datos local IndexedDB...
            </p>
          ) : section === 'characters' ? (
            <CharactersHubView
              characters={allCharacters}
              campaigns={campaigns}
              onOpenCreator={() => setCreatorOpen(true)}
              onOpenSheet={(charId) => setOpenSheetCharId(charId)}
              onNotify={notify}
            />
          ) : !activeCampaign ? (
            <section className="max-w-3xl rounded-sm border border-subtle border-l-2 border-l-gold bg-surface p-6 sm:p-8">
              <p className="font-mono text-[11px] uppercase tracking-wider text-crimson">
                Almacenamiento local · IndexedDB
              </p>
              <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
                Sin campaña activa
              </h1>
              <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-text-muted">
                Carga la campaña de ejemplo para probar el gestor, crea una nueva desde cero, importa un archivo JSON de tu Dungeon Master o abre un personaje en tu bóveda local.
              </p>

              <div className="mt-6 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleLoadDemo()}
                  className="inline-flex min-h-10 items-center gap-2 rounded-sm bg-gold px-4 text-sm font-semibold text-white hover:opacity-90"
                >
                  <Crown className="h-4 w-4" aria-hidden="true" />
                  Cargar campaña de ejemplo
                </button>
                <button
                  type="button"
                  onClick={() => setNewCampaignOpen(true)}
                  className="inline-flex min-h-10 items-center gap-2 rounded-sm border border-subtle bg-elevated px-4 text-sm font-medium text-text-primary hover:border-gold"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Crear campaña nueva
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIoInitialTab('import');
                    setIoModalOpen(true);
                  }}
                  className="inline-flex min-h-10 items-center gap-2 rounded-sm border border-subtle bg-canvas px-4 text-sm font-medium text-text-primary hover:border-gold"
                >
                  <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                  Importar JSON
                </button>
                <button
                  type="button"
                  onClick={() => setCreatorOpen(true)}
                  className="inline-flex min-h-10 items-center gap-2 rounded-sm border border-subtle bg-canvas px-4 text-sm font-medium text-text-primary hover:border-gold"
                >
                  <UserRound className="h-4 w-4" aria-hidden="true" />
                  Crear personaje
                </button>
              </div>
            </section>
          ) : section === 'overview' ? (
            <CampaignOverviewView
              key={`${activeCampaign.id}-${activeCampaign.updatedAt}`}
              campaign={activeCampaign}
              isDm={isDm}
              hideDmSecrets={hideDmSecrets}
              onNotify={notify}
              onOpenNotes={() => setSection('party')}
              sessionsCount={visibleSessionsCount}
              loreCount={visibleLoreCount}
              notesCount={playerNotes.length}
            />
          ) : section === 'sessions' ? (
            <SessionDiaryView
              campaignId={activeCampaign.id}
              sessions={sessions}
              isDm={isDm}
              hideDmSecrets={hideDmSecrets}
              onNotify={notify}
            />
          ) : section === 'lore' ? (
            <LorePreviewView
              campaignId={activeCampaign.id}
              lore={lore}
              isDm={isDm}
              hideDmSecrets={hideDmSecrets}
              onNotify={notify}
            />
          ) : section === 'maps' ? (
            <WorldMapsView
              campaign={activeCampaign}
              lore={lore}
              isDm={isDm}
              hideDmSecrets={hideDmSecrets}
              onNavigateLore={() => setSection('lore')}
              onNotify={notify}
            />
          ) : section === 'combat' ? (
            <CombatView
              campaignId={activeCampaign.id}
              encounters={encounters}
              characters={characters}
              diceLogs={diceLogs}
              isDm={isDm}
              hideDmSecrets={hideDmSecrets}
              onNotify={notify}
            />
          ) : section === 'dm_toolkit' ? (
            <DmToolkitView
              campaign={activeCampaign}
              characters={characters}
              isDm={isDm}
              hideDmSecrets={hideDmSecrets}
              onNavigateSection={(next) => setSection(next)}
              onNotify={notify}
            />
          ) : (
            <PartyAndNotesView
              campaignId={activeCampaign.id}
              characters={characters}
              playerNotes={playerNotes}
              hideDmSecrets={hideDmSecrets}
              onNotify={notify}
              onOpenCreator={() => setCreatorOpen(true)}
              onOpenSheet={(charId) => setOpenSheetCharId(charId)}
              onOpenHub={() => setSection('characters')}
            />
          )}
        </main>
      </div>

      {/* Modales nativos <dialog> */}
      <ImportExportModal
        open={ioModalOpen}
        initialTab={ioInitialTab}
        onClose={() => setIoModalOpen(false)}
        activeCampaign={activeCampaign}
        campaigns={campaigns ?? []}
        characters={characters}
        playerNotes={playerNotes}
        encounters={encounters}
        lore={lore}
        onImported={(campId, message, bundleType) => {
          if (bundleType === 'standalone_character') {
            setSection('characters');
            if (campId !== VAULT_CAMPAIGN_ID) {
              setSelectedCampaignId(campId);
            }
          } else {
            setSelectedCampaignId(campId);
            setPreviewAsPlayer(false);
          }
          notify(message);
        }}
      />

      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onNavigate={(nextSection) => setSection(nextSection)}
        campaign={activeCampaign}
        sessions={sessions}
        lore={lore}
        characters={characters}
        playerNotes={playerNotes}
        encounters={encounters}
        hideDmSecrets={hideDmSecrets}
      />

      <NewCampaignModal
        open={newCampaignOpen}
        onClose={() => setNewCampaignOpen(false)}
        onCreated={(campId) => {
          setSelectedCampaignId(campId);
          setSection('overview');
          setPreviewAsPlayer(false);
          notify('Nueva campaña creada y guardada en IndexedDB.');
        }}
      />

      <CharacterCreatorModal
        open={creatorOpen}
        onClose={() => setCreatorOpen(false)}
        campaigns={campaigns ?? []}
        defaultCampaignId={section === 'characters' ? VAULT_CAMPAIGN_ID : activeId}
        onCreated={(charId, campId, charName) => {
          notify(`Personaje "${charName}" creado correctamente.`);
          if (campId === VAULT_CAMPAIGN_ID) {
            setSection('characters');
          }
          setOpenSheetCharId(charId);
        }}
      />

      <CharacterSheetModal
        character={openSheetCharacter}
        open={openSheetCharacter !== null}
        onClose={() => setOpenSheetCharId(null)}
        campaigns={campaigns ?? []}
        isDmView={isDm && !hideDmSecrets}
        onNotify={notify}
        onChangedCampaign={(nextCampId) => {
          if (nextCampId === VAULT_CAMPAIGN_ID) {
            setSection('characters');
          } else {
            setSelectedCampaignId(nextCampId);
          }
        }}
      />
    </div>
  );
}
