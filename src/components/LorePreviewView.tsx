import { useMemo, useState, type FormEvent } from 'react';
import { BookOpen, Eye, EyeOff, Lock, Plus, Search } from 'lucide-react';
import type { LoreCategory, LoreDoc, Visibility } from '../domain/schemas.ts';
import { LORE_CATEGORY_LABELS } from '../domain/schemas.ts';
import {
  createLoreEntry,
  db,
  toggleLoreBlockVisibility,
  toggleLoreVisibility,
} from '../db/database.ts';

interface LorePreviewViewProps {
  campaignId: string;
  lore: LoreDoc[];
  isDm: boolean;
  hideDmSecrets: boolean;
  onNotify: (msg: string) => void;
}

export function LorePreviewView({
  campaignId,
  lore,
  isDm,
  hideDmSecrets,
  onNotify,
}: LorePreviewViewProps) {
  const [filterText, setFilterText] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | LoreCategory>('all');
  const [showForm, setShowForm] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<LoreCategory>('npc');
  const [newSummary, setNewSummary] = useState('');
  const [newBody, setNewBody] = useState('');
  const [newSecret, setNewSecret] = useState('');
  const [newTags, setNewTags] = useState('');
  const [newVisibility, setNewVisibility] = useState<Visibility>('public');

  const visibleLore = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return lore.filter((entry) => {
      if (hideDmSecrets && entry.visibility === 'dm_only') return false;
      if (categoryFilter !== 'all' && entry.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        entry.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [lore, hideDmSecrets, categoryFilter, filterText]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    await createLoreEntry(db, {
      campaignId,
      category: newCategory,
      title: newTitle,
      summary: newSummary,
      body: newBody,
      dmSecretBlock: isDm ? newSecret : undefined,
      tags: newTags.split(','),
      visibility: newVisibility,
    });
    setNewTitle('');
    setNewSummary('');
    setNewBody('');
    setNewSecret('');
    setNewTags('');
    setShowForm(false);
    onNotify(`Entrada "${newTitle}" añadida a la enciclopedia.`);
  };

  const renderMentions = (text: string) => {
    const parts = text.split(/(@[\p{L}0-9_]+)/gu);
    return parts.map((part, idx) =>
      part.startsWith('@') ? (
        <span
          key={`${part}-${idx}`}
          className="rounded bg-arcane/20 px-1 py-0.5 font-medium text-arcane"
        >
          {part}
        </span>
      ) : (
        <span key={idx}>{part}</span>
      ),
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-text-primary">
            <BookOpen className="h-6 w-6 text-gold" aria-hidden="true" />
            Enciclopedia del Mundo
          </h1>
          <p className="mt-1 text-sm text-text-muted">
            Visibilidad granular por documento y por bloque. Las menciones <code>@nombre</code> se resaltan automáticamente.
          </p>
        </div>
        {isDm && !hideDmSecrets ? (
          <button
            type="button"
            onClick={() => setShowForm((prev) => !prev)}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-gold px-4 text-sm font-semibold text-[#11131a] hover:opacity-90"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nueva entrada
          </button>
        ) : null}
      </div>

      <search>
        <div className="flex flex-wrap gap-3">
          <div className="relative min-w-52 flex-1">
            <label htmlFor="lore-filter-input" className="visually-hidden">
              Filtrar enciclopedia
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
            <input
              id="lore-filter-input"
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filtrar por nombre, resumen o etiqueta..."
              className="min-h-11 w-full rounded-xl border border-subtle bg-surface pl-10 pr-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="lore-cat-select" className="visually-hidden">
              Categoría
            </label>
            <select
              id="lore-cat-select"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | LoreCategory)}
              className="min-h-11 rounded-xl border border-subtle bg-surface px-3 text-sm"
            >
              <option value="all">Todas las categorías</option>
              {(Object.keys(LORE_CATEGORY_LABELS) as LoreCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {LORE_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </search>

      {showForm && isDm && !hideDmSecrets ? (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="space-y-4 rounded-2xl border border-gold/40 bg-surface p-5"
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="lore-title" className="mb-1 block text-sm font-medium">
                Título
              </label>
              <input
                id="lore-title"
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="min-h-11 w-full rounded-lg border border-subtle bg-canvas px-3"
              />
            </div>
            <div>
              <label htmlFor="lore-cat" className="mb-1 block text-sm font-medium">
                Categoría
              </label>
              <select
                id="lore-cat"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as LoreCategory)}
                className="min-h-11 w-full rounded-lg border border-subtle bg-canvas px-3"
              >
                {(Object.keys(LORE_CATEGORY_LABELS) as LoreCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {LORE_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="lore-vis" className="mb-1 block text-sm font-medium">
                Visibilidad del documento
              </label>
              <select
                id="lore-vis"
                value={newVisibility}
                onChange={(e) => setNewVisibility(e.target.value as Visibility)}
                className="min-h-11 w-full rounded-lg border border-subtle bg-canvas px-3"
              >
                <option value="public">Visible para jugadores</option>
                <option value="dm_only">Oculto · Solo DM</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="lore-summary" className="mb-1 block text-sm font-medium">
              Resumen breve
            </label>
            <input
              id="lore-summary"
              type="text"
              value={newSummary}
              onChange={(e) => setNewSummary(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-subtle bg-canvas px-3"
            />
          </div>

          <div>
            <label htmlFor="lore-body" className="mb-1 block text-sm font-medium">
              Bloque público (admite menciones @nombre)
            </label>
            <textarea
              id="lore-body"
              rows={3}
              value={newBody}
              onChange={(e) => setNewBody(e.target.value)}
              className="w-full rounded-lg border border-subtle bg-canvas p-3"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="lore-secret" className="mb-1 block text-sm font-medium text-crimson">
                Bloque secreto Solo DM (opcional)
              </label>
              <textarea
                id="lore-secret"
                rows={2}
                value={newSecret}
                onChange={(e) => setNewSecret(e.target.value)}
                className="w-full rounded-lg border border-crimson/40 bg-canvas p-2.5"
              />
            </div>
            <div>
              <label htmlFor="lore-tags" className="mb-1 block text-sm font-medium">
                Etiquetas (separadas por comas)
              </label>
              <input
                id="lore-tags"
                type="text"
                value={newTags}
                onChange={(e) => setNewTags(e.target.value)}
                placeholder="aliado, faccion, costa-de-la-espada"
                className="min-h-11 w-full rounded-lg border border-subtle bg-canvas px-3"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="min-h-10 rounded-lg border border-subtle px-4 text-sm text-text-muted"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-10 rounded-lg bg-gold px-5 text-sm font-semibold text-[#11131a]"
            >
              Guardar entrada
            </button>
          </div>
        </form>
      ) : null}

      {visibleLore.length === 0 ? (
        <p className="rounded-xl border border-subtle bg-surface p-6 text-center text-sm text-text-muted">
          No hay entradas de enciclopedia que coincidan con el filtro.
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {visibleLore.map((entry) => {
            const isDocSecret = entry.visibility === 'dm_only';
            const visibleBlocks = hideDmSecrets
              ? entry.blocks.filter((b) => b.visibility === 'public')
              : entry.blocks;

            return (
              <article
                key={entry.id}
                className={`rounded-2xl border p-5 ${
                  isDocSecret
                    ? 'border-crimson/40 bg-crimson/5'
                    : 'border-subtle bg-surface'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="rounded-md bg-elevated px-2 py-0.5 text-xs font-medium text-gold">
                      {LORE_CATEGORY_LABELS[entry.category]}
                    </span>
                    <h2 className="mt-1.5 font-display text-xl font-semibold text-text-primary">
                      {entry.title}
                    </h2>
                  </div>
                  {isDm && !hideDmSecrets ? (
                    <button
                      type="button"
                      onClick={() => void toggleLoreVisibility(db, entry.id)}
                      className={`inline-flex min-h-8 items-center gap-1 rounded-full px-3 text-xs font-medium ${
                        isDocSecret
                          ? 'bg-crimson/20 text-crimson'
                          : 'bg-emerald/15 text-emerald'
                      }`}
                    >
                      {isDocSecret ? (
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {isDocSecret ? 'Solo DM' : 'Visible'}
                    </button>
                  ) : null}
                </div>

                <p className="mt-2 text-sm text-text-muted">{renderMentions(entry.summary)}</p>

                <div className="mt-4 space-y-2.5">
                  {visibleBlocks.map((block) => {
                    const isBlockSecret = block.visibility === 'dm_only';
                    return (
                      <div
                        key={block.id}
                        className={`rounded-xl border p-3 text-sm ${
                          isBlockSecret
                            ? 'border-crimson/35 bg-crimson/10'
                            : 'border-subtle bg-elevated/50'
                        }`}
                      >
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span
                            className={`flex items-center gap-1.5 text-xs font-semibold ${
                              isBlockSecret ? 'text-crimson' : 'text-text-primary'
                            }`}
                          >
                            {isBlockSecret ? (
                              <Lock className="h-3 w-3" aria-hidden="true" />
                            ) : null}
                            {block.heading || 'Notas'}
                          </span>
                          {isDm && !hideDmSecrets ? (
                            <button
                              type="button"
                              onClick={() =>
                                void toggleLoreBlockVisibility(db, entry.id, block.id)
                              }
                              className="text-xs underline decoration-dotted text-text-muted hover:text-text-primary"
                            >
                              {isBlockSecret ? 'Hacer visible' : 'Ocultar bloque'}
                            </button>
                          ) : null}
                        </div>
                        <p className="leading-relaxed text-text-primary">
                          {renderMentions(block.markdown)}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {entry.tags.length > 0 ? (
                  <ul className="mt-3 flex flex-wrap gap-1.5">
                    {entry.tags.map((tag) => (
                      <li
                        key={tag}
                        className="rounded-md bg-elevated px-2 py-0.5 text-xs text-text-muted"
                      >
                        #{tag}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
