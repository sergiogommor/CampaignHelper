import { useState, type FormEvent } from 'react';
import {
  Heart,
  Pin,
  Plus,
  Shield,
  StickyNote,
  Trash2,
  UserRound,
  Users,
} from 'lucide-react';
import type { AbilityKey, CharacterDoc, PlayerNoteDoc } from '../domain/schemas.ts';
import { ABILITY_LABELS, abilityModifier, formatModifier } from '../domain/schemas.ts';
import {
  adjustCharacterHp,
  createPlayerNote,
  db,
  deletePlayerNote,
  toggleLocalPlayerCharacter,
  togglePlayerNotePinned,
} from '../db/database.ts';

interface PartyAndNotesViewProps {
  campaignId: string;
  characters: CharacterDoc[];
  playerNotes: PlayerNoteDoc[];
  hideDmSecrets: boolean;
  onNotify: (msg: string) => void;
  onOpenCreator: () => void;
  onOpenSheet: (characterId: string) => void;
  onOpenHub: () => void;
}

const ABILITY_ORDER: AbilityKey[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

export function PartyAndNotesView({
  campaignId,
  characters,
  playerNotes,
  hideDmSecrets,
  onNotify,
  onOpenCreator,
  onOpenSheet,
  onOpenHub,
}: PartyAndNotesViewProps) {
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteTags, setNoteTags] = useState('');

  const visibleCharacters = characters.filter(
    (c) => !hideDmSecrets || c.visibility === 'public',
  );

  const sortedNotes = playerNotes.toSorted((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  const handleAddNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteContent.trim()) return;
    await createPlayerNote(db, {
      campaignId,
      title: noteTitle,
      content: noteContent,
      tags: noteTags.split(','),
    });
    setNoteTitle('');
    setNoteContent('');
    setNoteTags('');
    onNotify('Nota personal guardada en playerNotes (protegida ante Merge).');
  };

  return (
    <div className="space-y-8">
      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-text-primary">
              <UserRound className="h-6 w-6 text-gold" aria-hidden="true" />
              Grupo y Personajes
            </h1>
            <p className="mt-1 text-sm text-text-muted">
              Vista rápida de PG, CA y modificadores automáticos 5e/2024. Los personajes marcados como &quot;Local&quot; se protegen durante los Merge del DM.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onOpenHub}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-subtle bg-elevated px-3 text-xs font-medium text-text-primary hover:border-gold"
            >
              <Users className="h-4 w-4" aria-hidden="true" />
              Ver Bóveda Global
            </button>
            <button
              type="button"
              onClick={onOpenCreator}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-gold px-4 text-xs font-semibold text-[#11131a] hover:opacity-90"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Crear Personaje
            </button>
          </div>
        </div>

        {visibleCharacters.length === 0 ? (
          <p className="rounded-xl border border-subtle bg-surface p-6 text-center text-sm text-text-muted">
            No hay personajes visibles en esta campaña.
          </p>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {visibleCharacters.map((char) => {
              const hpPct = Math.round((char.hitPoints.current / char.hitPoints.max) * 100);
              return (
                <article
                  key={char.id}
                  className={`rounded-2xl border p-5 ${
                    char.visibility === 'dm_only'
                      ? 'border-crimson/40 bg-crimson/5'
                      : 'border-subtle bg-surface'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="font-display text-xl font-semibold text-text-primary">
                        {char.name}
                        {char.title ? (
                          <span className="block text-sm font-normal text-gold">{char.title}</span>
                        ) : null}
                      </h2>
                      <p className="text-xs text-text-muted">
                        {char.species} · {char.className} Nv. {char.level}
                        {char.playerName ? ` · Jugador: ${char.playerName}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-lg border border-subtle bg-elevated px-2.5 py-1 text-xs font-semibold text-text-primary">
                        <Shield className="h-3.5 w-3.5 text-gold" aria-hidden="true" />
                        CA {char.armorClass}
                      </span>
                      {char.visibility === 'dm_only' ? (
                        <span className="rounded-full bg-crimson/20 px-2.5 py-0.5 text-xs font-medium text-crimson">
                          Solo DM
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* HP tracker */}
                  <div className="mt-4 rounded-xl border border-subtle bg-elevated/60 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-text-primary">
                        <Heart className="h-4 w-4 text-crimson" aria-hidden="true" />
                        PG {char.hitPoints.current} / {char.hitPoints.max}
                        {char.hitPoints.temp > 0 ? (
                          <span className="ml-1 rounded bg-arcane/20 px-1.5 py-0.5 text-xs text-arcane">
                            +{char.hitPoints.temp} temp
                          </span>
                        ) : null}
                      </span>
                      <div className="flex items-center gap-1">
                        {[-5, -1, 1, 5].map((delta) => (
                          <button
                            key={delta}
                            type="button"
                            aria-label={`${delta > 0 ? 'Sumar' : 'Restar'} ${Math.abs(delta)} PG a ${char.name}`}
                            onClick={() => void adjustCharacterHp(db, char.id, delta, 'current')}
                            className="min-h-8 min-w-9 rounded-md border border-subtle bg-surface px-2 font-mono text-xs font-semibold hover:border-gold"
                          >
                            {delta > 0 ? `+${delta}` : delta}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-canvas">
                      <div
                        className="h-full rounded-full bg-emerald transition-all"
                        style={{ width: `${Math.max(0, Math.min(100, hpPct))}%` }}
                      />
                    </div>
                  </div>

                  {/* Ability scores */}
                  <dl className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
                    {ABILITY_ORDER.map((ab) => {
                      const score = char.abilities[ab];
                      const mod = abilityModifier(score);
                      return (
                        <div
                          key={ab}
                          className="rounded-lg border border-subtle bg-canvas/70 px-2 py-1.5 text-center"
                        >
                          <dt className="text-[11px] font-medium text-text-muted">
                            {ABILITY_LABELS[ab]}
                          </dt>
                          <dd className="font-mono text-sm font-bold text-gold">
                            {formatModifier(mod)}
                          </dd>
                          <dd className="font-mono text-[11px] text-text-muted">{score}</dd>
                        </div>
                      );
                    })}
                  </dl>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-subtle pt-3">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-text-primary">
                      <input
                        type="checkbox"
                        checked={char.isLocalPlayerCharacter}
                        onChange={() => void toggleLocalPlayerCharacter(db, char.id)}
                        className="h-4 w-4 rounded border-subtle"
                      />
                      <span>Personaje local (proteger en Merge)</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => onOpenSheet(char.id)}
                      className="min-h-8 rounded-lg bg-gold px-3 text-xs font-semibold text-[#11131a] hover:opacity-90"
                    >
                      Abrir Hoja Completa
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Notas Personales del Jugador */}
      <section className="space-y-4 border-t border-subtle pt-6">
        <div>
          <h2 className="flex items-center gap-2 font-display text-xl font-bold text-emerald">
            <StickyNote className="h-5 w-5" aria-hidden="true" />
            Notas Personales Locales (<code>playerNotes</code>)
          </h2>
          <p className="mt-0.5 text-sm text-text-muted">
            Guardadas únicamente en tu navegador. Inmunes a las actualizaciones <code>player_sync</code> que envíe el DM.
          </p>
        </div>

        <form
          onSubmit={(e) => void handleAddNote(e)}
          className="space-y-3 rounded-2xl border border-emerald/40 bg-surface p-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="pnote-title" className="mb-1 block text-xs font-medium">
                Título
              </label>
              <input
                id="pnote-title"
                type="text"
                required
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Ej. Pista del símbolo en el anillo"
                className="min-h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="pnote-tags" className="mb-1 block text-xs font-medium">
                Etiquetas (comas)
              </label>
              <input
                id="pnote-tags"
                type="text"
                value={noteTags}
                onChange={(e) => setNoteTags(e.target.value)}
                placeholder="pista, sospecha, botin"
                className="min-h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-sm"
              />
            </div>
          </div>
          <div>
            <label htmlFor="pnote-content" className="mb-1 block text-xs font-medium">
              Contenido
            </label>
            <textarea
              id="pnote-content"
              rows={3}
              required
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              placeholder="Escribe tus apuntes personales de sesión..."
              className="w-full rounded-lg border border-subtle bg-canvas p-3 text-sm"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-emerald px-4 text-sm font-semibold text-[#0d1412] hover:opacity-90"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Guardar nota local
            </button>
          </div>
        </form>

        {sortedNotes.length === 0 ? (
          <p className="rounded-xl border border-subtle bg-surface p-5 text-center text-sm text-text-muted">
            Aún no tienes notas personales locales.
          </p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {sortedNotes.map((note) => (
              <li
                key={note.id}
                className={`rounded-xl border p-4 ${
                  note.pinned
                    ? 'border-gold/50 bg-surface'
                    : 'border-subtle bg-surface'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold text-text-primary">{note.title}</h3>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={note.pinned ? `Desfijar ${note.title}` : `Fijar ${note.title}`}
                      aria-pressed={note.pinned}
                      onClick={() => void togglePlayerNotePinned(db, note.id)}
                      className={`inline-flex min-h-8 min-w-8 items-center justify-center rounded-md border ${
                        note.pinned
                          ? 'border-gold bg-gold/15 text-gold'
                          : 'border-subtle bg-elevated text-text-muted hover:text-text-primary'
                      }`}
                    >
                      <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Eliminar nota ${note.title}`}
                      onClick={() => void deletePlayerNote(db, note.id)}
                      className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-md border border-subtle bg-elevated text-text-muted hover:border-crimson hover:text-crimson"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm text-text-muted">
                  {note.content}
                </p>
                {note.tags.length > 0 ? (
                  <ul className="mt-3 flex flex-wrap gap-1.5">
                    {note.tags.map((tag) => (
                      <li
                        key={tag}
                        className="rounded bg-emerald/15 px-2 py-0.5 text-xs text-emerald"
                      >
                        #{tag}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
