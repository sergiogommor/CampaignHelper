import { useMemo, useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, Network, Plus, Search } from './icons.tsx';
import type { LoreAttitude, LoreCategory, LoreDoc, Visibility } from '../domain/schemas.ts';
import { LORE_ATTITUDE_LABELS, LORE_CATEGORY_LABELS } from '../domain/schemas.ts';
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
  const [showGraph, setShowGraph] = useState(false);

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

  const graphData = useMemo(() => {
    const entries = lore.filter((l) => !hideDmSecrets || l.visibility === 'public');
    const count = entries.length;
    const cx = 260;
    const cy = 150;
    const r = count <= 1 ? 0 : 108;
    const nodes = entries.map((entry, idx) => {
      const angle = (idx / Math.max(1, count)) * Math.PI * 2 - Math.PI / 2;
      return {
        id: entry.id,
        title: entry.title,
        x: cx + r * Math.cos(angle),
        y: cy + r * Math.sin(angle),
        attitude: entry.attitude,
      };
    });
    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    const edges: Array<{ key: string; fromX: number; fromY: number; toX: number; toY: number }> = [];
    const seen = new Set<string>();

    for (const entry of entries) {
      const from = nodeById.get(entry.id);
      if (!from) continue;
      const text = `${entry.summary} ${entry.blocks.map((b) => b.markdown).join(' ')}`.toLowerCase();
      for (const target of entries) {
        if (target.id === entry.id) continue;
        const linked =
          entry.linkedEntityIds.includes(target.id) ||
          text.includes(`@${target.title.split(' ')[0].toLowerCase()}`);
        if (!linked) continue;
        const edgeKey = [entry.id, target.id].toSorted().join('--');
        if (seen.has(edgeKey)) continue;
        seen.add(edgeKey);
        const to = nodeById.get(target.id);
        if (to) {
          edges.push({ key: edgeKey, fromX: from.x, fromY: from.y, toX: to.x, toY: to.y });
        }
      }
    }
    return { nodes, edges };
  }, [lore, hideDmSecrets]);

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
          <h1 className="font-display text-2xl font-semibold text-text-primary">
            Enciclopedia del Mundo
          </h1>
          <p className="mt-1 text-sm text-text-muted">
            Visibilidad granular por documento y por bloque. Las menciones <code>@nombre</code> se resaltan automáticamente.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={showGraph}
            onClick={() => setShowGraph((prev) => !prev)}
            className={`inline-flex min-h-10 items-center gap-2 rounded-sm border px-3.5 text-sm font-medium ${
              showGraph
                ? 'border-arcane bg-arcane/20 text-arcane'
                : 'border-subtle bg-surface text-text-primary hover:border-gold'
            }`}
          >
            <Network className="h-4 w-4" aria-hidden="true" />
            Grafo de relaciones
          </button>
          {isDm && !hideDmSecrets ? (
            <button
              type="button"
              onClick={() => setShowForm((prev) => !prev)}
              className="inline-flex min-h-10 items-center gap-2 rounded-sm bg-gold px-4 text-sm font-semibold text-white hover:opacity-90"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Nueva entrada
            </button>
          ) : null}
        </div>
      </div>

      {showGraph && graphData.nodes.length > 0 ? (
        <figure className="rounded-sm border border-arcane/40 bg-surface p-4">
          <figcaption className="mb-2 text-xs font-semibold text-arcane">
            Grafo de vínculos y menciones @nombre (pulsa un nodo para filtrar)
          </figcaption>
          <svg
            role="img"
            aria-label="Grafo de relaciones entre entradas de la enciclopedia"
            viewBox="0 0 520 300"
            className="h-auto max-h-72 w-full rounded-sm border border-subtle bg-canvas"
          >
            {graphData.edges.map((edge) => (
              <line
                key={edge.key}
                x1={edge.fromX}
                y1={edge.fromY}
                x2={edge.toX}
                y2={edge.toY}
                stroke="rgba(167, 139, 250, 0.55)"
                strokeWidth="1.8"
              />
            ))}
            {graphData.nodes.map((node) => {
              const fill =
                node.attitude === 'hostile'
                  ? '#ef4444'
                  : node.attitude === 'allied'
                    ? '#10b981'
                    : node.attitude === 'friendly'
                      ? '#38bdf8'
                      : '#d4af37';
              return (
                <g
                  key={node.id}
                  className="cursor-pointer"
                  onClick={() => setFilterText(node.title.split(' ')[0])}
                >
                  <circle cx={node.x} cy={node.y} r="10" fill={fill} stroke="#ffffff" strokeWidth="1.5" />
                  <text
                    x={node.x}
                    y={node.y + 22}
                    textAnchor="middle"
                    fill="#e2e8f0"
                    fontSize="10"
                    fontWeight="600"
                  >
                    {node.title.slice(0, 18)}
                  </text>
                </g>
              );
            })}
          </svg>
        </figure>
      ) : null}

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
              className="min-h-11 w-full rounded-sm border border-subtle bg-surface pl-10 pr-3 text-sm"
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
              className="min-h-11 rounded-sm border border-subtle bg-surface px-3 text-sm"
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
          className="space-y-4 rounded-sm border border-gold/40 bg-surface p-5"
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
                className="min-h-11 w-full rounded-sm border border-subtle bg-canvas px-3"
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
                className="min-h-11 w-full rounded-sm border border-subtle bg-canvas px-3"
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
                className="min-h-11 w-full rounded-sm border border-subtle bg-canvas px-3"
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
              className="min-h-11 w-full rounded-sm border border-subtle bg-canvas px-3"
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
              className="w-full rounded-sm border border-subtle bg-canvas p-3"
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
                className="w-full rounded-sm border border-crimson/40 bg-canvas p-2.5"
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
                className="min-h-11 w-full rounded-sm border border-subtle bg-canvas px-3"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="min-h-10 rounded-sm border border-subtle px-4 text-sm text-text-muted"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-10 rounded-sm bg-gold px-5 text-sm font-semibold text-white"
            >
              Guardar entrada
            </button>
          </div>
        </form>
      ) : null}

      {visibleLore.length === 0 ? (
        <p className="rounded-sm border border-subtle bg-surface p-6 text-center text-sm text-text-muted">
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
                className={`rounded-sm border p-5 ${
                  isDocSecret
                    ? 'border-crimson/40 bg-crimson/5'
                    : 'border-subtle bg-surface'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="rounded-sm bg-elevated px-2 py-0.5 text-xs font-medium text-gold">
                      {LORE_CATEGORY_LABELS[entry.category]}
                    </span>
                    {entry.attitude ? (
                      <span className="ml-1.5 rounded-sm bg-elevated px-2 py-0.5 text-xs text-text-muted">
                        {LORE_ATTITUDE_LABELS[entry.attitude]}
                        {entry.factionAffinity !== undefined
                          ? ` (${entry.factionAffinity > 0 ? `+${entry.factionAffinity}` : entry.factionAffinity})`
                          : ''}
                      </span>
                    ) : null}
                    <h2 className="mt-1.5 font-display text-xl font-semibold text-text-primary">
                      {entry.title}
                    </h2>
                  </div>
                  {isDm && !hideDmSecrets ? (
                    <button
                      type="button"
                      onClick={() => void toggleLoreVisibility(db, entry.id)}
                      className={`inline-flex min-h-8 items-center gap-1 rounded-sm px-3 text-xs font-medium ${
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
                        className={`rounded-sm border p-3 text-sm ${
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

                {isDm && !hideDmSecrets ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-subtle/60 pt-2.5 text-xs">
                    <label htmlFor={`att-${entry.id}`} className="text-text-muted">
                      Actitud:
                    </label>
                    <select
                      id={`att-${entry.id}`}
                      value={entry.attitude ?? 'neutral'}
                      onChange={(e) =>
                        void db.lore.update(entry.id, {
                          attitude: e.target.value as LoreAttitude,
                          updatedAt: new Date().toISOString(),
                        })
                      }
                      className="min-h-7 rounded border border-subtle bg-canvas px-2 text-xs"
                    >
                      {(Object.keys(LORE_ATTITUDE_LABELS) as LoreAttitude[]).map((att) => (
                        <option key={att} value={att}>{LORE_ATTITUDE_LABELS[att]}</option>
                      ))}
                    </select>
                    <label htmlFor={`aff-${entry.id}`} className="text-text-muted">
                      Afinidad:
                    </label>
                    <input
                      id={`aff-${entry.id}`}
                      type="number"
                      min={-5}
                      max={5}
                      value={entry.factionAffinity ?? 0}
                      onChange={(e) =>
                        void db.lore.update(entry.id, {
                          factionAffinity: Math.max(-5, Math.min(5, Number(e.target.value) || 0)),
                          updatedAt: new Date().toISOString(),
                        })
                      }
                      className="min-h-7 w-14 rounded border border-subtle bg-canvas text-center font-mono text-xs"
                    />
                  </div>
                ) : null}

                {entry.tags.length > 0 ? (
                  <ul className="mt-3 flex flex-wrap gap-1.5">
                    {entry.tags.map((tag) => (
                      <li
                        key={tag}
                        className="rounded-sm bg-elevated px-2 py-0.5 text-xs text-text-muted"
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
