import { useState, type FormEvent } from 'react';
import {
  Backpack,
  Clock,
  Coins,
  Eye,
  EyeOff,
  Lock,
  Plus,
  Sparkles,
  Target,
} from './icons.tsx';
import type { CampaignDoc, QuestStatus, Visibility } from '../domain/schemas.ts';
import {
  CURRENCY_METADATA,
  EDITION_LABELS,
  QUEST_STATUS_LABELS,
  calculateTotalGoldEquivalent,
} from '../domain/schemas.ts';
import {
  addQuest,
  addTimelineEvent,
  db,
  togglePartyItemVisibility,
  toggleQuestVisibility,
  toggleTimelineVisibility,
  updateCampaignNotes,
  updateQuestStatus,
} from '../db/database.ts';

interface CampaignOverviewViewProps {
  campaign: CampaignDoc;
  isDm: boolean;
  hideDmSecrets: boolean;
  onNotify: (msg: string) => void;
  onOpenNotes: () => void;
  sessionsCount: number;
  loreCount: number;
  notesCount: number;
}

export function CampaignOverviewView({
  campaign,
  isDm,
  hideDmSecrets,
  onNotify,
  onOpenNotes,
  sessionsCount,
  loreCount,
  notesCount,
}: CampaignOverviewViewProps) {
  const [sharedDraft, setSharedDraft] = useState(campaign.sharedNotes);
  const [dmDraft, setDmDraft] = useState(campaign.dmPrivateNotes ?? '');
  const [showQuestForm, setShowQuestForm] = useState(false);
  const [questTitle, setQuestTitle] = useState('');
  const [questSummary, setQuestSummary] = useState('');
  const [questReward, setQuestReward] = useState('');
  const [questVisibility, setQuestVisibility] = useState<Visibility>('public');

  const [showEventForm, setShowEventForm] = useState(false);
  const [eventDate, setEventDate] = useState(campaign.inGameDate);
  const [eventTitle, setEventTitle] = useState('');
  const [eventDesc, setEventDesc] = useState('');
  const [eventVisibility, setEventVisibility] = useState<Visibility>('public');

  const visibleQuests = hideDmSecrets
    ? campaign.quests.filter((q) => q.visibility === 'public')
    : campaign.quests;

  const visibleTimeline = hideDmSecrets
    ? campaign.timeline.filter((ev) => ev.visibility === 'public')
    : campaign.timeline;

  const visibleInventory = hideDmSecrets
    ? campaign.partyInventory.filter((i) => i.visibility === 'public')
    : campaign.partyInventory;

  const handleSaveNotes = async () => {
    await updateCampaignNotes(db, campaign.id, {
      sharedNotes: sharedDraft,
      ...(isDm ? { dmPrivateNotes: dmDraft } : {}),
    });
    onNotify('Notas de campaña guardadas en IndexedDB.');
  };

  const handleAddQuest = async (e: FormEvent) => {
    e.preventDefault();
    if (!questTitle.trim()) return;
    await addQuest(db, campaign.id, {
      title: questTitle,
      summary: questSummary,
      reward: questReward,
      visibility: questVisibility,
    });
    setQuestTitle('');
    setQuestSummary('');
    setQuestReward('');
    setShowQuestForm(false);
    onNotify('Misión añadida a la campaña.');
  };

  const handleAddEvent = async (e: FormEvent) => {
    e.preventDefault();
    if (!eventTitle.trim()) return;
    await addTimelineEvent(db, campaign.id, {
      inGameDate: eventDate,
      title: eventTitle,
      description: eventDesc,
      visibility: eventVisibility,
    });
    setEventTitle('');
    setEventDesc('');
    setShowEventForm(false);
    onNotify('Evento añadido a la línea temporal.');
  };

  return (
    <div className="space-y-6">
      <section className="rounded-sm border border-subtle border-t-2 border-t-gold bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
          <span className="rounded-sm border border-gold/40 bg-gold/15 px-2.5 py-0.5 text-gold">
            {EDITION_LABELS[campaign.systemEdition]}
          </span>
          <span className="rounded-sm border border-subtle bg-elevated px-2.5 py-0.5 text-text-muted">
            {campaign.setting}
          </span>
          <span className="rounded-sm border border-subtle bg-elevated px-2.5 py-0.5 text-text-muted">
            Rev. JSON #{campaign.syncRevision}
          </span>
        </div>

        <h1 className="mt-3 font-display text-2xl font-bold tracking-wide text-text-primary sm:text-3xl">
          {campaign.title}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-text-muted sm:text-base">
          {campaign.synopsis || 'Sin sinopsis todavía. Añade una descripción para situar al grupo.'}
        </p>

        <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-sm border border-subtle bg-canvas/60 p-3">
            <dt className="font-mono text-[11px] uppercase tracking-wider text-text-muted">Fecha del mundo</dt>
            <dd className="mt-0.5 text-sm font-semibold tabular-nums text-gold">{campaign.inGameDate}</dd>
          </div>
          <div className="rounded-sm border border-subtle bg-canvas/60 p-3">
            <dt className="font-mono text-[11px] uppercase tracking-wider text-text-muted">Sesiones</dt>
            <dd className="mt-0.5 text-lg font-bold tabular-nums text-text-primary">{sessionsCount}</dd>
          </div>
          <div className="rounded-sm border border-subtle bg-canvas/60 p-3">
            <dt className="font-mono text-[11px] uppercase tracking-wider text-text-muted">Enciclopedia</dt>
            <dd className="mt-0.5 text-lg font-bold tabular-nums text-text-primary">{loreCount}</dd>
          </div>
          <div className="rounded-sm border border-subtle bg-canvas/60 p-3">
            <dt className="font-mono text-[11px] uppercase tracking-wider text-text-muted">Notas locales</dt>
            <dd className="mt-0.5 text-lg font-bold tabular-nums text-text-primary">{notesCount}</dd>
          </div>
        </dl>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Misiones */}
        <section className="rounded-sm border border-subtle bg-surface p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-text-primary">
              <Target className="h-5 w-5 text-gold" aria-hidden="true" />
              Misiones
            </h2>
            {isDm && !hideDmSecrets ? (
              <button
                type="button"
                onClick={() => setShowQuestForm((prev) => !prev)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-sm border border-subtle bg-elevated px-3 text-xs font-medium text-text-primary hover:border-gold"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Añadir
              </button>
            ) : null}
          </div>

          {showQuestForm && isDm && !hideDmSecrets ? (
            <form onSubmit={(e) => void handleAddQuest(e)} className="mb-4 space-y-2.5 rounded-sm border border-subtle bg-elevated p-3">
              <div>
                <label htmlFor="quest-title" className="mb-1 block text-xs font-medium">
                  Título
                </label>
                <input
                  id="quest-title"
                  type="text"
                  required
                  value={questTitle}
                  onChange={(e) => setQuestTitle(e.target.value)}
                  className="min-h-10 w-full rounded-sm border border-subtle bg-canvas px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="quest-summary" className="mb-1 block text-xs font-medium">
                  Descripción
                </label>
                <textarea
                  id="quest-summary"
                  rows={2}
                  value={questSummary}
                  onChange={(e) => setQuestSummary(e.target.value)}
                  className="w-full rounded-sm border border-subtle bg-canvas p-2 text-sm"
                />
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label htmlFor="quest-reward" className="mb-1 block text-xs font-medium">
                    Recompensa
                  </label>
                  <input
                    id="quest-reward"
                    type="text"
                    value={questReward}
                    onChange={(e) => setQuestReward(e.target.value)}
                    className="min-h-10 w-full rounded-sm border border-subtle bg-canvas px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="quest-vis" className="mb-1 block text-xs font-medium">
                    Visibilidad
                  </label>
                  <select
                    id="quest-vis"
                    value={questVisibility}
                    onChange={(e) => setQuestVisibility(e.target.value as Visibility)}
                    className="min-h-10 w-full rounded-sm border border-subtle bg-canvas px-3 text-sm"
                  >
                    <option value="public">Visible para jugadores</option>
                    <option value="dm_only">Oculto · Solo DM</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowQuestForm(false)}
                  className="min-h-9 rounded-sm border border-subtle px-3 text-xs text-text-muted"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-9 rounded-sm bg-gold px-3.5 text-xs font-semibold text-white"
                >
                  Guardar misión
                </button>
              </div>
            </form>
          ) : null}

          {visibleQuests.length === 0 ? (
            <p className="text-sm text-text-muted">No hay misiones visibles registradas.</p>
          ) : (
            <ul className="space-y-3">
              {visibleQuests.map((quest) => {
                const isSecret = quest.visibility === 'dm_only';
                return (
                  <li
                    key={quest.id}
                    className={`rounded-sm border p-3.5 ${
                      isSecret
                        ? 'border-crimson/40 bg-crimson/5'
                        : 'border-subtle bg-elevated/50'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="font-semibold text-text-primary">{quest.title}</h3>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isDm && !hideDmSecrets ? (
                          <button
                            type="button"
                            onClick={() => void toggleQuestVisibility(db, campaign.id, quest.id)}
                            className={`inline-flex min-h-7 items-center gap-1 rounded-sm px-2.5 text-xs font-medium transition-colors ${
                              isSecret
                                ? 'bg-crimson/20 text-crimson hover:bg-crimson/30'
                                : 'bg-emerald/15 text-emerald hover:bg-emerald/25'
                            }`}
                          >
                            {isSecret ? (
                              <EyeOff className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <Eye className="h-3 w-3" aria-hidden="true" />
                            )}
                            {isSecret ? 'Solo DM' : 'Visible'}
                          </button>
                        ) : null}
                        {isDm && !hideDmSecrets ? (
                          <select
                            aria-label={`Estado de la misión ${quest.title}`}
                            value={quest.status}
                            onChange={(e) =>
                              void updateQuestStatus(
                                db,
                                campaign.id,
                                quest.id,
                                e.target.value as QuestStatus,
                              )
                            }
                            className="min-h-7 rounded-sm border border-subtle bg-surface px-2 text-xs text-text-primary"
                          >
                            <option value="active">Activa</option>
                            <option value="completed">Completada</option>
                            <option value="failed">Fallida</option>
                          </select>
                        ) : (
                          <span className="rounded-sm bg-surface px-2 py-0.5 text-xs text-text-muted">
                            {QUEST_STATUS_LABELS[quest.status]}
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="mt-1.5 text-sm text-text-muted">{quest.summary}</p>
                    {quest.reward ? (
                      <p className="mt-1.5 text-xs text-gold">Recompensa: {quest.reward}</p>
                    ) : null}
                    {isDm && !hideDmSecrets && quest.dmNotes ? (
                      <p className="mt-2 rounded-sm border border-crimson/30 bg-crimson/10 p-2 text-xs text-crimson">
                        <strong>Nota DM:</strong> {quest.dmNotes}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Línea Temporal */}
        <section className="rounded-sm border border-subtle bg-surface p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-text-primary">
              <Clock className="h-5 w-5 text-arcane" aria-hidden="true" />
              Línea Temporal
            </h2>
            {isDm && !hideDmSecrets ? (
              <button
                type="button"
                onClick={() => setShowEventForm((prev) => !prev)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-sm border border-subtle bg-elevated px-3 text-xs font-medium text-text-primary hover:border-gold"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Hito
              </button>
            ) : null}
          </div>

          {showEventForm && isDm && !hideDmSecrets ? (
            <form onSubmit={(e) => void handleAddEvent(e)} className="mb-4 space-y-2.5 rounded-sm border border-subtle bg-elevated p-3">
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label htmlFor="ev-date" className="mb-1 block text-xs font-medium">
                    Fecha en el mundo
                  </label>
                  <input
                    id="ev-date"
                    type="text"
                    required
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="min-h-10 w-full rounded-sm border border-subtle bg-canvas px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="ev-vis" className="mb-1 block text-xs font-medium">
                    Visibilidad
                  </label>
                  <select
                    id="ev-vis"
                    value={eventVisibility}
                    onChange={(e) => setEventVisibility(e.target.value as Visibility)}
                    className="min-h-10 w-full rounded-sm border border-subtle bg-canvas px-3 text-sm"
                  >
                    <option value="public">Visible para jugadores</option>
                    <option value="dm_only">Oculto · Solo DM</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="ev-title" className="mb-1 block text-xs font-medium">
                  Título del acontecimiento
                </label>
                <input
                  id="ev-title"
                  type="text"
                  required
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  className="min-h-10 w-full rounded-sm border border-subtle bg-canvas px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="ev-desc" className="mb-1 block text-xs font-medium">
                  Detalle
                </label>
                <textarea
                  id="ev-desc"
                  rows={2}
                  value={eventDesc}
                  onChange={(e) => setEventDesc(e.target.value)}
                  className="w-full rounded-sm border border-subtle bg-canvas p-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowEventForm(false)}
                  className="min-h-9 rounded-sm border border-subtle px-3 text-xs text-text-muted"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-9 rounded-sm bg-gold px-3.5 text-xs font-semibold text-white"
                >
                  Guardar hito
                </button>
              </div>
            </form>
          ) : null}

          {visibleTimeline.length === 0 ? (
            <p className="text-sm text-text-muted">Aún no hay acontecimientos registrados.</p>
          ) : (
            <ol className="relative space-y-4 border-l-2 border-subtle pl-5">
              {visibleTimeline.map((ev) => {
                const isSecret = ev.visibility === 'dm_only';
                return (
                  <li key={ev.id} className="relative">
                    <span
                      aria-hidden="true"
                      className={`absolute -left-[1.6rem] top-1.5 h-3 w-3 rounded-none border-2 border-surface ${
                        isSecret ? 'bg-crimson' : 'bg-gold'
                      }`}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs text-gold">{ev.inGameDate}</span>
                      {isDm && !hideDmSecrets ? (
                        <button
                          type="button"
                          onClick={() => void toggleTimelineVisibility(db, campaign.id, ev.id)}
                          className={`inline-flex min-h-7 items-center gap-1 rounded-sm px-2.5 text-xs font-medium ${
                            isSecret
                              ? 'bg-crimson/20 text-crimson'
                              : 'bg-emerald/15 text-emerald'
                          }`}
                        >
                          {isSecret ? (
                            <EyeOff className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <Eye className="h-3 w-3" aria-hidden="true" />
                          )}
                          {isSecret ? 'Solo DM' : 'Visible'}
                        </button>
                      ) : null}
                    </div>
                    <h3 className="mt-0.5 font-semibold text-text-primary">{ev.title}</h3>
                    <p className="mt-0.5 text-sm text-text-muted">{ev.description}</p>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>

      {/* Bolsa común e inventario compartido */}
      <section className="rounded-sm border border-subtle bg-surface p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-text-primary">
            <Backpack className="h-5 w-5 text-gold" aria-hidden="true" />
            Bolsa Común e Inventario del Grupo
          </h2>
          <div className="space-y-1 text-right">
            <div className="flex flex-wrap items-center justify-end gap-2 rounded-sm border border-subtle bg-elevated px-3 py-2 text-xs">
              <Coins className="h-4 w-4 shrink-0 text-gold" aria-hidden="true" />
              {CURRENCY_METADATA.filter((m) => m.key !== 'ep' || campaign.partyCurrency.ep > 0).map(
                (meta) => (
                  <span
                    key={meta.key}
                    title={meta.description}
                    className={`inline-flex items-baseline gap-1 rounded bg-surface px-2 py-0.5 ${
                      meta.key === 'gp' ? 'font-semibold text-gold' : 'text-text-primary'
                    }`}
                  >
                    <span className="font-mono font-bold">{campaign.partyCurrency[meta.key]}</span>
                    <abbr title={meta.description} className="cursor-help no-underline font-medium">
                      {meta.code}
                    </abbr>
                    <span className="text-[10px] text-text-muted">({meta.shortName})</span>
                  </span>
                ),
              )}
              <span className="text-[11px] text-text-muted">
                ≈ {calculateTotalGoldEquivalent(campaign.partyCurrency)} PO
              </span>
            </div>
            <p className="text-[11px] text-text-muted">
              PPT: Platino (10 PO) · PO: Oro (base) · PE: Electro (0,5 PO) · PP: Plata (0,1 PO) · PC: Cobre (0,01 PO)
            </p>
          </div>
        </div>

        {visibleInventory.length === 0 ? (
          <p className="text-sm text-text-muted">No hay objetos registrados en la bolsa común.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleInventory.map((item) => {
              const isSecret = item.visibility === 'dm_only';
              return (
                <li
                  key={item.id}
                  className={`rounded-sm border p-3.5 ${
                    isSecret
                      ? 'border-crimson/40 bg-crimson/5'
                      : 'border-subtle bg-elevated/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="flex items-center gap-1.5 font-semibold text-text-primary">
                      {item.isMagical ? (
                        <Sparkles className="h-3.5 w-3.5 shrink-0 text-arcane" aria-hidden="true" />
                      ) : null}
                      <span>{item.name}</span>
                    </h3>
                    {isDm && !hideDmSecrets ? (
                      <button
                        type="button"
                        onClick={() => void togglePartyItemVisibility(db, campaign.id, item.id)}
                        className={`inline-flex min-h-7 shrink-0 items-center gap-1 rounded-sm px-2 text-xs ${
                          isSecret ? 'bg-crimson/20 text-crimson' : 'bg-emerald/15 text-emerald'
                        }`}
                      >
                        {isSecret ? 'Solo DM' : 'Visible'}
                      </button>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs text-text-muted">
                    Cant.: {item.quantity}
                    {item.rarity ? ` · ${item.rarity}` : ''}
                    {item.attuned ? ' · Sintonizado' : ''}
                  </p>
                  <p className="mt-1.5 text-sm text-text-muted">{item.description}</p>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Notas compartidas vs privadas DM */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-sm border border-subtle bg-surface p-5">
          <label htmlFor="shared-notes" className="block font-display text-lg font-semibold text-text-primary">
            Notas Compartidas del Grupo
          </label>
          <p className="mt-0.5 text-xs text-text-muted">
            {isDm
              ? 'Se incluyen automáticamente en el JSON exportado para jugadores.'
              : 'Provenientes del último JSON enviado por tu Dungeon Master.'}
          </p>
          <textarea
            id="shared-notes"
            rows={5}
            readOnly={!isDm}
            value={isDm ? sharedDraft : campaign.sharedNotes}
            onChange={(e) => setSharedDraft(e.target.value)}
            className="mt-3 w-full rounded-sm border border-subtle bg-canvas p-3 text-sm text-text-primary read-only:opacity-85"
          />
          {isDm ? (
            <button
              type="button"
              onClick={() => void handleSaveNotes()}
              className="mt-3 min-h-10 rounded-sm bg-gold px-4 text-sm font-semibold text-white hover:opacity-90"
            >
              Guardar notas
            </button>
          ) : null}
        </section>

        {isDm && !hideDmSecrets ? (
          <section className="rounded-sm border border-crimson/40 bg-surface p-5">
            <label
              htmlFor="dm-private-notes"
              className="flex items-center gap-2 font-display text-lg font-semibold text-crimson"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              Notas Privadas (Solo DM)
            </label>
            <p className="mt-0.5 text-xs text-text-muted">
              Jamás se incluyen en paquetes <code>player_sync</code>. Protegidas por <code>PlayerSyncBundleSchema.strict()</code>.
            </p>
            <textarea
              id="dm-private-notes"
              rows={5}
              value={dmDraft}
              onChange={(e) => setDmDraft(e.target.value)}
              className="mt-3 w-full rounded-sm border border-crimson/40 bg-canvas p-3 text-sm text-text-primary"
            />
            <button
              type="button"
              onClick={() => void handleSaveNotes()}
              className="mt-3 min-h-10 rounded-sm border border-crimson bg-crimson/15 px-4 text-sm font-semibold text-crimson hover:bg-crimson/25"
            >
              Guardar secreto DM
            </button>
          </section>
        ) : (
          <section className="flex flex-col justify-between rounded-sm border border-emerald/40 bg-surface p-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-emerald">
                Notas Personales Protegidas
              </h2>
              <p className="mt-1.5 text-sm text-text-muted">
                Tienes <strong>{notesCount}</strong> nota(s) guardada(s) en la colección local <code>playerNotes</code> de tu navegador. Aunque tu DM te envíe actualizaciones de campaña tras cada sesión, tus notas y cambios de personaje jamás se borran.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenNotes}
              className="mt-4 inline-flex min-h-10 items-center justify-center rounded-sm border border-emerald bg-emerald/15 px-4 text-sm font-semibold text-emerald hover:bg-emerald/25"
            >
              Abrir mis notas y grupo
            </button>
          </section>
        )}
      </div>
    </div>
  );
}
