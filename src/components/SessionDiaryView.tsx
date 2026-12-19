import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, Plus, ScrollText } from 'lucide-react';
import type { SessionDoc, Visibility } from '../domain/schemas.ts';
import { createSession, db, toggleSessionVisibility } from '../db/database.ts';

interface SessionDiaryViewProps {
  campaignId: string;
  sessions: SessionDoc[];
  isDm: boolean;
  hideDmSecrets: boolean;
  onNotify: (msg: string) => void;
}

export function SessionDiaryView({
  campaignId,
  sessions,
  isDm,
  hideDmSecrets,
  onNotify,
}: SessionDiaryViewProps) {
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [lootText, setLootText] = useState('');
  const [milestone, setMilestone] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('public');
  const [dmNotes, setDmNotes] = useState('');

  const visibleSessions = sessions
    .filter((s) => !hideDmSecrets || s.visibility === 'public')
    .toSorted((a, b) => b.sessionNumber - a.sessionNumber);

  const nextSessionNumber =
    sessions.reduce((max, s) => Math.max(max, s.sessionNumber), 0) + 1;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await createSession(db, {
      campaignId,
      sessionNumber: nextSessionNumber,
      title,
      summary,
      highlights: [],
      lootAwarded: lootText.split(',').map((item) => item.trim()).filter(Boolean),
      xpOrMilestone: milestone,
      visibility,
      dmNotes: isDm ? dmNotes : undefined,
      playedAt: new Date().toISOString().slice(0, 10),
    });
    setTitle('');
    setSummary('');
    setLootText('');
    setMilestone('');
    setDmNotes('');
    setShowForm(false);
    onNotify(`Sesión #${nextSessionNumber} guardada localmente.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-text-primary">
            <ScrollText className="h-6 w-6 text-gold" aria-hidden="true" />
            Diario de Sesiones
          </h1>
          <p className="mt-1 text-sm text-text-muted">
            Resúmenes, hitos y botín de cada partida. Los borradores marcados como &quot;Solo DM&quot; no se exportan.
          </p>
        </div>
        {isDm && !hideDmSecrets ? (
          <button
            type="button"
            onClick={() => setShowForm((prev) => !prev)}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-gold px-4 text-sm font-semibold text-[#11131a] hover:opacity-90"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nueva sesión (#{nextSessionNumber})
          </button>
        ) : null}
      </div>

      {showForm && isDm && !hideDmSecrets ? (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="space-y-4 rounded-2xl border border-gold/40 bg-surface p-5"
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="sess-title" className="mb-1 block text-sm font-medium text-text-primary">
                Título de la sesión
              </label>
              <input
                id="sess-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. El Asedio de la Torre Gris"
                className="min-h-11 w-full rounded-lg border border-subtle bg-canvas px-3"
              />
            </div>
            <div>
              <label htmlFor="sess-vis" className="mb-1 block text-sm font-medium text-text-primary">
                Visibilidad
              </label>
              <select
                id="sess-vis"
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as Visibility)}
                className="min-h-11 w-full rounded-lg border border-subtle bg-canvas px-3"
              >
                <option value="public">Visible para jugadores</option>
                <option value="dm_only">Oculto · Solo DM</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="sess-summary" className="mb-1 block text-sm font-medium text-text-primary">
              Resumen público
            </label>
            <textarea
              id="sess-summary"
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Qué ocurrió durante la sesión..."
              className="w-full rounded-lg border border-subtle bg-canvas p-3"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sess-loot" className="mb-1 block text-sm font-medium text-text-primary">
                Botín (separado por comas)
              </label>
              <input
                id="sess-loot"
                type="text"
                value={lootText}
                onChange={(e) => setLootText(e.target.value)}
                placeholder="150 po, Pergamino de telaraña"
                className="min-h-11 w-full rounded-lg border border-subtle bg-canvas px-3"
              />
            </div>
            <div>
              <label htmlFor="sess-milestone" className="mb-1 block text-sm font-medium text-text-primary">
                Hito o experiencia
              </label>
              <input
                id="sess-milestone"
                type="text"
                value={milestone}
                onChange={(e) => setMilestone(e.target.value)}
                placeholder="Nivel 4"
                className="min-h-11 w-full rounded-lg border border-subtle bg-canvas px-3"
              />
            </div>
          </div>

          <div>
            <label htmlFor="sess-dm" className="mb-1 block text-sm font-medium text-crimson">
              Notas privadas del DM (nunca se exportan a jugadores)
            </label>
            <textarea
              id="sess-dm"
              rows={2}
              value={dmNotes}
              onChange={(e) => setDmNotes(e.target.value)}
              className="w-full rounded-lg border border-crimson/40 bg-canvas p-3"
            />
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
              Guardar sesión
            </button>
          </div>
        </form>
      ) : null}

      {visibleSessions.length === 0 ? (
        <p className="rounded-xl border border-subtle bg-surface p-6 text-center text-sm text-text-muted">
          No hay sesiones visibles en esta campaña todavía.
        </p>
      ) : (
        <ol className="space-y-4">
          {visibleSessions.map((session) => {
            const isSecret = session.visibility === 'dm_only';
            return (
              <li
                key={session.id}
                className={`rounded-2xl border p-5 ${
                  isSecret
                    ? 'border-crimson/40 bg-crimson/5'
                    : 'border-subtle bg-surface'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs text-gold">
                      SESIÓN #{session.sessionNumber}
                      {session.playedAt ? ` · ${session.playedAt}` : ''}
                    </p>
                    <h2 className="mt-0.5 font-display text-xl font-semibold text-text-primary">
                      {session.title}
                    </h2>
                  </div>

                  {isDm && !hideDmSecrets ? (
                    <button
                      type="button"
                      onClick={() => void toggleSessionVisibility(db, session.id)}
                      className={`inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium ${
                        isSecret
                          ? 'bg-crimson/20 text-crimson hover:bg-crimson/30'
                          : 'bg-emerald/15 text-emerald hover:bg-emerald/25'
                      }`}
                    >
                      {isSecret ? (
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {isSecret ? 'Oculto · Solo DM' : 'Visible'}
                    </button>
                  ) : null}
                </div>

                <p className="mt-3 text-sm leading-relaxed text-text-primary">
                  {session.summary}
                </p>

                {session.highlights.length > 0 ? (
                  <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-text-muted">
                    {session.highlights.map((h) => (
                      <li key={h}>{h}</li>
                    ))}
                  </ul>
                ) : null}

                <div className="mt-4 flex flex-wrap gap-2">
                  {session.xpOrMilestone ? (
                    <span className="rounded-lg border border-gold/40 bg-gold/10 px-2.5 py-1 text-xs font-medium text-gold">
                      {session.xpOrMilestone}
                    </span>
                  ) : null}
                  {session.lootAwarded.map((loot) => (
                    <span
                      key={loot}
                      className="rounded-lg border border-subtle bg-elevated px-2.5 py-1 text-xs text-text-muted"
                    >
                      {loot}
                    </span>
                  ))}
                </div>

                {isDm && !hideDmSecrets && session.dmNotes ? (
                  <div className="mt-4 rounded-xl border border-crimson/35 bg-crimson/10 p-3 text-xs text-crimson">
                    <p className="flex items-center gap-1.5 font-semibold">
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      Notas privadas del DM
                    </p>
                    <p className="mt-1">{session.dmNotes}</p>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
