import { useId, useMemo, useState } from 'react';
import { BookOpen, ScrollText, Search, StickyNote, Target, UserRound } from 'lucide-react';
import type {
  CampaignDoc,
  CharacterDoc,
  LoreDoc,
  PlayerNoteDoc,
  SessionDoc,
} from '../domain/schemas.ts';
import { LORE_CATEGORY_LABELS } from '../domain/schemas.ts';
import { ModalDialog } from './ModalDialog.tsx';

export type AppSection = 'overview' | 'sessions' | 'lore' | 'party' | 'characters';

interface SearchResultItem {
  id: string;
  section: AppSection;
  kindLabel: string;
  title: string;
  snippet: string;
  isSecret: boolean;
  icon: typeof BookOpen;
}

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (section: AppSection, focusId?: string) => void;
  campaign: CampaignDoc | null;
  sessions: SessionDoc[];
  lore: LoreDoc[];
  characters: CharacterDoc[];
  playerNotes: PlayerNoteDoc[];
  hideDmSecrets: boolean;
}

export function GlobalSearchModal({
  open,
  onClose,
  onNavigate,
  campaign,
  sessions,
  lore,
  characters,
  playerNotes,
  hideDmSecrets,
}: GlobalSearchModalProps) {
  const titleId = useId();
  const [query, setQuery] = useState('');

  const results = useMemo<SearchResultItem[]>(() => {
    const q = query.trim().toLowerCase();
    const all: SearchResultItem[] = [];

    if (campaign) {
      for (const quest of campaign.quests) {
        if (hideDmSecrets && quest.visibility === 'dm_only') continue;
        all.push({
          id: quest.id,
          section: 'overview',
          kindLabel: 'Misión',
          title: quest.title,
          snippet: quest.summary,
          isSecret: quest.visibility === 'dm_only',
          icon: Target,
        });
      }
    }

    for (const s of sessions) {
      if (hideDmSecrets && s.visibility === 'dm_only') continue;
      all.push({
        id: s.id,
        section: 'sessions',
        kindLabel: `Sesión #${s.sessionNumber}`,
        title: s.title,
        snippet: s.summary,
        isSecret: s.visibility === 'dm_only',
        icon: ScrollText,
      });
    }

    for (const l of lore) {
      if (hideDmSecrets && l.visibility === 'dm_only') continue;
      const visibleText = l.blocks
        .filter((b) => !hideDmSecrets || b.visibility === 'public')
        .map((b) => b.markdown)
        .join(' ');
      all.push({
        id: l.id,
        section: 'lore',
        kindLabel: LORE_CATEGORY_LABELS[l.category],
        title: l.title,
        snippet: `${l.summary} ${visibleText}`.trim(),
        isSecret: l.visibility === 'dm_only',
        icon: BookOpen,
      });
    }

    for (const c of characters) {
      if (hideDmSecrets && c.visibility === 'dm_only') continue;
      all.push({
        id: c.id,
        section: 'party',
        kindLabel: `Personaje · Nv. ${c.level}`,
        title: c.title ? `${c.name} — ${c.title}` : c.name,
        snippet: `${c.species} ${c.className}${c.playerName ? ` (${c.playerName})` : ''}`,
        isSecret: c.visibility === 'dm_only',
        icon: UserRound,
      });
    }

    for (const note of playerNotes) {
      all.push({
        id: note.id,
        section: 'party',
        kindLabel: 'Nota local',
        title: note.title,
        snippet: note.content,
        isSecret: false,
        icon: StickyNote,
      });
    }

    if (!q) {
      return all.slice(0, 12);
    }

    return all
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.snippet.toLowerCase().includes(q) ||
          item.kindLabel.toLowerCase().includes(q),
      )
      .slice(0, 20);
  }, [campaign, sessions, lore, characters, playerNotes, query, hideDmSecrets]);

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      titleId={titleId}
      title="Búsqueda Rápida"
      subtitle="Consulta al instante sesiones, PNJs, misiones, personajes o notas locales (Ctrl+K / Cmd+K)."
      maxWidthClass="min(38rem, calc(100dvw - 2rem))"
    >
      <search>
        <form onSubmit={(e) => e.preventDefault()} className="mb-4">
          <label htmlFor="global-search-input" className="visually-hidden">
            Buscar en la campaña local
          </label>
          <div className="relative flex items-center">
            <Search
              className="pointer-events-none absolute left-3 h-4 w-4 text-text-muted"
              aria-hidden="true"
            />
            <input
              id="global-search-input"
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ej. Sildar, Phandalin, Cragmaw, Halia..."
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              className="min-h-12 w-full rounded-xl border border-subtle bg-canvas py-2.5 pl-10 pr-4 text-text-primary placeholder:text-text-muted focus:border-gold"
            />
          </div>
        </form>
      </search>

      {results.length === 0 ? (
        <p className="rounded-lg border border-subtle bg-elevated p-4 text-center text-sm text-text-muted">
          Sin resultados para &quot;{query}&quot;.
        </p>
      ) : (
        <ul className="space-y-2">
          {results.map((item) => {
            const Icon = item.icon;
            return (
              <li key={`${item.section}-${item.id}`}>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate(item.section, item.id);
                    onClose();
                  }}
                  className="flex w-full items-start gap-3 rounded-xl border border-subtle bg-elevated/70 p-3 text-left transition-colors hover:border-gold hover:bg-elevated"
                >
                  <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface text-gold">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-text-primary">{item.title}</span>
                      <span className="rounded-md bg-surface px-1.5 py-0.5 text-xs text-text-muted">
                        {item.kindLabel}
                      </span>
                      {item.isSecret ? (
                        <span className="rounded-md bg-crimson/15 px-1.5 py-0.5 text-xs font-medium text-crimson">
                          Solo DM
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-0.5 line-clamp-1 block text-xs text-text-muted">
                      {item.snippet}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </ModalDialog>
  );
}
