import { useMemo, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import {
  BookOpen,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Lock,
  Map as MapIcon,
  MapPin,
  Plus,
  Trash2,
} from './icons.tsx';
import {
  type CampaignDoc,
  type LoreCategory,
  type LoreDoc,
  type Visibility,
  type WorldMapEntry,
  type WorldMapPin,
  LORE_CATEGORY_LABELS,
} from '../domain/schemas.ts';
import { createId, db } from '../db/database.ts';
import { resizeImageFileToDataUrl } from '../utils/imageUtils.ts';
import { ColorSwatchPicker, getContrastTextColor } from './combatVisuals.tsx';

interface WorldMapsViewProps {
  campaign: CampaignDoc;
  lore: LoreDoc[];
  isDm: boolean;
  hideDmSecrets: boolean;
  onNavigateLore: () => void;
  onNotify: (msg: string) => void;
}

function resolveCampaignMaps(campaign: CampaignDoc): WorldMapEntry[] {
  if (campaign.worldMaps !== undefined) {
    return campaign.worldMaps;
  }
  if (
    campaign.worldMap &&
    (campaign.worldMap.imageDataUrl !== undefined || campaign.worldMap.pins.length > 0)
  ) {
    return [
      {
        id: 'map_legacy',
        title: 'Mapa principal',
        imageDataUrl: campaign.worldMap.imageDataUrl,
        pins: campaign.worldMap.pins,
        visibility: 'public',
      },
    ];
  }
  return [];
}

export function WorldMapsView({
  campaign,
  lore,
  isDm,
  hideDmSecrets,
  onNavigateLore,
  onNotify,
}: WorldMapsViewProps) {
  const canEdit = isDm && !hideDmSecrets;
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const newMapImageRef = useRef<HTMLInputElement>(null);

  const allMaps = useMemo(() => resolveCampaignMaps(campaign), [campaign]);
  const visibleMaps = useMemo(
    () => allMaps.filter((m) => !hideDmSecrets || m.visibility === 'public'),
    [allMaps, hideDmSecrets],
  );

  const [selectedMapId, setSelectedMapId] = useState<string | null>(null);
  const activeMap =
    visibleMaps.find((m) => m.id === selectedMapId) ?? visibleMaps[0] ?? null;

  // Formulario nuevo mapa
  const [showNewForm, setShowNewForm] = useState(false);
  const [newMapTitle, setNewMapTitle] = useState('');
  const [newMapDesc, setNewMapDesc] = useState('');
  const [newMapVis, setNewMapVis] = useState<Visibility>('public');
  const [newMapImageUrl, setNewMapImageUrl] = useState<string | undefined>(undefined);

  // Estado pines del mapa activo
  const [pinTitle, setPinTitle] = useState('');
  const [pinCategory, setPinCategory] = useState<LoreCategory>('location');
  const [pinLinkedLoreId, setPinLinkedLoreId] = useState('');
  const [pinNote, setPinNote] = useState('');
  const [pinVisibility, setPinVisibility] = useState<Visibility>('public');
  const [pinColor, setPinColor] = useState('#8b5cf6');
  const [pendingCoords, setPendingCoords] = useState<{ xPct: number; yPct: number }>({
    xPct: 50,
    yPct: 50,
  });
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);

  const visiblePins = useMemo(
    () => (activeMap?.pins ?? []).filter((p) => !hideDmSecrets || p.visibility === 'public'),
    [activeMap?.pins, hideDmSecrets],
  );
  const selectedPin = visiblePins.find((p) => p.id === selectedPinId) ?? null;

  const persistMaps = async (nextMaps: WorldMapEntry[]) => {
    await db.campaigns.update(campaign.id, {
      worldMaps: nextMaps,
      worldMap: undefined,
      updatedAt: new Date().toISOString(),
      syncRevision: campaign.syncRevision + 1,
    });
  };

  const handleSelectNewMapImage = async (file: File | undefined) => {
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 1600, 0.8);
      setNewMapImageUrl(dataUrl);
      onNotify('Imagen lista para el nuevo mapa.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'No se pudo cargar la imagen.');
    }
  };

  const handleCreateMap = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit || !newMapTitle.trim()) return;
    const entry: WorldMapEntry = {
      id: createId('map'),
      title: newMapTitle.trim(),
      description: newMapDesc.trim() || undefined,
      imageDataUrl: newMapImageUrl,
      pins: [],
      visibility: newMapVis,
    };
    await persistMaps([...allMaps, entry]);
    setSelectedMapId(entry.id);
    setSelectedPinId(null);
    setNewMapTitle('');
    setNewMapDesc('');
    setNewMapVis('public');
    setNewMapImageUrl(undefined);
    setShowNewForm(false);
    onNotify(`Mapa "${entry.title}" creado y guardado en IndexedDB.`);
  };

  const handleReplaceActiveImage = async (file: File | undefined) => {
    if (!file || !canEdit || !activeMap) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 1600, 0.8);
      const nextMaps = allMaps.map((m) =>
        m.id === activeMap.id ? { ...m, imageDataUrl: dataUrl } : m,
      );
      await persistMaps(nextMaps);
      onNotify(`Imagen del mapa "${activeMap.title}" actualizada.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'No se pudo cargar la imagen.');
    }
  };

  const handleToggleMapVisibility = async () => {
    if (!canEdit || !activeMap) return;
    const nextVis: Visibility = activeMap.visibility === 'public' ? 'dm_only' : 'public';
    const nextMaps = allMaps.map((m) =>
      m.id === activeMap.id ? { ...m, visibility: nextVis } : m,
    );
    await persistMaps(nextMaps);
    onNotify(
      nextVis === 'public'
        ? `Mapa "${activeMap.title}" marcado como Visible para jugadores.`
        : `Mapa "${activeMap.title}" oculto (Solo DM).`,
    );
  };

  const handleDeleteMap = async () => {
    if (!canEdit || !activeMap) return;
    const ok = window.confirm(
      `¿Eliminar el mapa "${activeMap.title}" y todos sus pines (${activeMap.pins.length})?`,
    );
    if (!ok) return;
    const nextMaps = allMaps.filter((m) => m.id !== activeMap.id);
    await persistMaps(nextMaps);
    setSelectedMapId(nextMaps[0]?.id ?? null);
    setSelectedPinId(null);
    onNotify(`Mapa "${activeMap.title}" eliminado.`);
  };

  const handleMapClick = (e: MouseEvent<HTMLDivElement>) => {
    if (!canEdit) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10;
    const yPct = Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10;
    setPendingCoords({
      xPct: Math.max(0, Math.min(100, xPct)),
      yPct: Math.max(0, Math.min(100, yPct)),
    });
  };

  const handleAddPin = async () => {
    if (!canEdit || !activeMap || !pinTitle.trim()) return;
    const newPin: WorldMapPin = {
      id: createId('pin'),
      xPct: pendingCoords.xPct,
      yPct: pendingCoords.yPct,
      title: pinTitle.trim(),
      category: pinCategory,
      linkedLoreId: pinLinkedLoreId || undefined,
      note: pinNote.trim() || undefined,
      color: pinColor,
      visibility: pinVisibility,
    };
    const nextMaps = allMaps.map((m) =>
      m.id === activeMap.id ? { ...m, pins: [...m.pins, newPin] } : m,
    );
    await persistMaps(nextMaps);
    setPinTitle('');
    setPinNote('');
    setSelectedPinId(newPin.id);
    onNotify(`Pin "${newPin.title}" colocado en "${activeMap.title}".`);
  };

  const handleDeletePin = async (pinId: string) => {
    if (!canEdit || !activeMap) return;
    const nextMaps = allMaps.map((m) =>
      m.id === activeMap.id
        ? { ...m, pins: m.pins.filter((p) => p.id !== pinId) }
        : m,
    );
    await persistMaps(nextMaps);
    if (selectedPinId === pinId) setSelectedPinId(null);
  };

  const handleTogglePinVisibility = async (pinId: string) => {
    if (!canEdit || !activeMap) return;
    const nextMaps = allMaps.map((m) =>
      m.id === activeMap.id
        ? {
            ...m,
            pins: m.pins.map((p) =>
              p.id === pinId
                ? { ...p, visibility: p.visibility === 'public' ? ('dm_only' as const) : ('public' as const) }
                : p,
            ),
          }
        : m,
    );
    await persistMaps(nextMaps);
  };

  const handleUpdatePinColor = async (pinId: string, color: string) => {
    if (!canEdit || !activeMap) return;
    const nextMaps = allMaps.map((m) =>
      m.id === activeMap.id
        ? {
            ...m,
            pins: m.pins.map((p) => (p.id === pinId ? { ...p, color } : p)),
          }
        : m,
    );
    await persistMaps(nextMaps);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-text-primary">
            Mapas de Campaña
          </h1>
          <p className="mt-1 text-sm text-text-muted">
            Sube múltiples mapas por campaña (mundo, regiones, ciudades, mazmorras) con pines interactivos vinculados a la Enciclopedia y visibilidad independiente.
          </p>
        </div>
        {canEdit ? (
          <button
            type="button"
            onClick={() => setShowNewForm((prev) => !prev)}
            className="inline-flex min-h-10 items-center gap-2 rounded-sm bg-gold px-4 text-sm font-semibold text-white hover:opacity-90"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nuevo Mapa
          </button>
        ) : null}
      </div>

      {/* Formulario para crear un nuevo mapa */}
      {showNewForm && canEdit ? (
        <form
          onSubmit={(e) => void handleCreateMap(e)}
          className="space-y-3 rounded-sm border border-gold/40 bg-surface p-4 text-xs"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="new-map-title" className="mb-1 block font-medium">
                Nombre del mapa
              </label>
              <input
                id="new-map-title"
                type="text"
                required
                value={newMapTitle}
                onChange={(e) => setNewMapTitle(e.target.value)}
                placeholder="Ej. Costa de la Espada, Ciudad de Phandalin, Nivel 1 de la Cripta..."
                className="min-h-10 w-full rounded-sm border border-subtle bg-canvas px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="new-map-vis" className="mb-1 block font-medium">
                Visibilidad
              </label>
              <select
                id="new-map-vis"
                value={newMapVis}
                onChange={(e) => setNewMapVis(e.target.value as Visibility)}
                className="min-h-10 w-full rounded-sm border border-subtle bg-canvas px-3 text-sm"
              >
                <option value="public">Visible (al exportar a jugadores)</option>
                <option value="dm_only">Oculto · Solo DM</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="new-map-desc" className="mb-1 block font-medium">
              Descripción breve (opcional)
            </label>
            <textarea
              id="new-map-desc"
              rows={2}
              value={newMapDesc}
              onChange={(e) => setNewMapDesc(e.target.value)}
              placeholder="Notas sobre la escala, región o contexto del mapa..."
              className="w-full rounded-sm border border-subtle bg-canvas p-2.5 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <input
                ref={newMapImageRef}
                type="file"
                accept="image/*"
                onChange={(e) => {
                  void handleSelectNewMapImage(e.target.files?.[0]);
                  e.target.value = '';
                }}
                className="visually-hidden"
              />
              <button
                type="button"
                onClick={() => newMapImageRef.current?.click()}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-sm border border-gold/50 bg-gold/15 px-3 font-semibold text-gold hover:bg-gold/25"
              >
                <ImageIcon className="h-4 w-4" aria-hidden="true" />
                {newMapImageUrl ? 'Cambiar imagen seleccionada' : 'Subir imagen (opcional)'}
              </button>
              {newMapImageUrl ? (
                <span className="text-emerald font-medium">Imagen lista ✓</span>
              ) : null}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowNewForm(false);
                  setNewMapImageUrl(undefined);
                }}
                className="min-h-9 rounded-sm border border-subtle px-3 text-text-muted hover:text-text-primary"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-9 rounded-sm bg-gold px-4 font-semibold text-white"
              >
                Guardar Mapa
              </button>
            </div>
          </div>
        </form>
      ) : null}

      {/* Selector de mapas de la campaña */}
      {visibleMaps.length === 0 ? (
        <div className="rounded-sm border border-subtle border-l-2 border-l-gold bg-surface p-6">
          <p className="font-mono text-[11px] uppercase tracking-wider text-crimson">
            Sin mapas cargados
          </p>
          <p className="mt-1.5 text-sm text-text-muted">
            {canEdit
              ? 'Aún no hay mapas en esta campaña. Pulsa "Nuevo Mapa" para subir planos del mundo, ciudades o regiones.'
              : 'El Dungeon Master todavía no ha compartido ningún mapa público.'}
          </p>
        </div>
      ) : activeMap ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {visibleMaps.map((m) => {
              const selected = m.id === activeMap.id;
              const pinsCount = m.pins.filter(
                (p) => !hideDmSecrets || p.visibility === 'public',
              ).length;
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setSelectedMapId(m.id);
                    setSelectedPinId(null);
                  }}
                  className={`inline-flex min-h-9 items-center gap-2 rounded-sm border px-3 text-xs font-medium transition-colors ${
                    selected
                      ? 'border-gold bg-gold/15 text-gold'
                      : 'border-subtle bg-surface text-text-muted hover:text-text-primary'
                  }`}
                >
                  <span>{m.title}</span>
                  <span className="rounded bg-elevated px-1.5 py-0.5 font-mono text-[10px]">
                    {pinsCount} pines
                  </span>
                  {m.visibility === 'dm_only' ? (
                    <Lock className="h-3 w-3 text-crimson" aria-hidden="true" />
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Barra del mapa activo */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-subtle bg-surface p-3 text-xs">
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-text-primary">{activeMap.title}</h2>
              {activeMap.description ? (
                <p className="text-text-muted">{activeMap.description}</p>
              ) : null}
            </div>

            {canEdit ? (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={uploadInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    void handleReplaceActiveImage(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                  className="visually-hidden"
                />
                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-sm bg-gold px-3.5 font-semibold text-white"
                >
                  <ImageIcon className="h-4 w-4" aria-hidden="true" />
                  {activeMap.imageDataUrl ? 'Cambiar imagen' : 'Subir imagen'}
                </button>
                <button
                  type="button"
                  aria-label="Cambiar visibilidad del mapa"
                  onClick={() => void handleToggleMapVisibility()}
                  className={`inline-flex min-h-9 items-center gap-1 rounded-sm px-2.5 font-medium ${
                    activeMap.visibility === 'dm_only'
                      ? 'bg-crimson/20 text-crimson'
                      : 'bg-emerald/15 text-emerald'
                  }`}
                >
                  {activeMap.visibility === 'dm_only' ? (
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {activeMap.visibility === 'dm_only' ? 'Solo DM' : 'Visible'}
                </button>
                <button
                  type="button"
                  aria-label={`Eliminar mapa ${activeMap.title}`}
                  onClick={() => void handleDeleteMap()}
                  className="inline-flex min-h-9 items-center rounded-sm border border-crimson/40 bg-crimson/10 px-2.5 text-crimson hover:bg-crimson/20"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : null}
          </div>

          <div className="grid gap-4 xl:grid-cols-12">
            <div className="xl:col-span-8">
              <div
                onClick={handleMapClick}
                className={`relative aspect-[16/10] w-full overflow-hidden rounded-sm border border-subtle bg-canvas ${
                  canEdit ? 'cursor-crosshair' : ''
                }`}
              >
                {activeMap.imageDataUrl ? (
                  <img
                    src={activeMap.imageDataUrl}
                    alt={`Mapa: ${activeMap.title}`}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center p-6 text-center text-sm text-text-muted">
                    <MapIcon className="mb-2 h-10 w-10 text-gold/50" aria-hidden="true" />
                    <p>
                      {canEdit
                        ? 'Pulsa "Subir imagen" para añadir una ilustración a este mapa.'
                        : 'Este mapa aún no tiene imagen cargada.'}
                    </p>
                  </div>
                )}

                {canEdit ? (
                  <span
                    aria-hidden="true"
                    style={{ left: `${pendingCoords.xPct}%`, top: `${pendingCoords.yPct}%` }}
                    className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-gold bg-gold/25 p-1"
                  />
                ) : null}

                {visiblePins.map((pin) => {
                  const isSecret = pin.visibility === 'dm_only';
                  const isSel = selectedPinId === pin.id;
                  const pinBg = pin.color ?? (isSecret ? '#ef4444' : '#8b5cf6');
                  const pinFg = getContrastTextColor(pinBg);
                  return (
                    <button
                      key={pin.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedPinId(pin.id);
                      }}
                      aria-label={`Pin ${pin.title}${isSecret ? ' (Solo DM)' : ''}`}
                      style={{
                        left: `${pin.xPct}%`,
                        top: `${pin.yPct}%`,
                        backgroundColor: pinBg,
                        color: pinFg,
                      }}
                      className={`absolute -translate-x-1/2 -translate-y-full rounded-full border p-1 transition-transform hover:scale-110 ${
                        isSel
                          ? 'z-20 scale-125 border-white ring-2 ring-gold'
                          : isSecret
                            ? 'z-10 border-white/70 ring-1 ring-crimson'
                            : 'z-10 border-white/70'
                      }`}
                    >
                      <MapPin className="h-4 w-4" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
              {canEdit ? (
                <p className="mt-1.5 text-xs text-text-muted">
                  Haz clic en cualquier punto del mapa para elegir coordenadas ({pendingCoords.xPct}%, {pendingCoords.yPct}%) antes de añadir un pin.
                </p>
              ) : null}
            </div>

            <aside className="space-y-4 text-xs xl:col-span-4">
              {selectedPin ? (
                <div className="space-y-2 rounded-sm border border-gold/40 bg-surface p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="rounded bg-elevated px-1.5 py-0.5 text-[10px] text-gold">
                        {LORE_CATEGORY_LABELS[selectedPin.category]}
                      </span>
                      <h3 className="mt-1 text-base font-bold text-text-primary">{selectedPin.title}</h3>
                    </div>
                    {canEdit ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label="Cambiar visibilidad del pin"
                          onClick={() => void handleTogglePinVisibility(selectedPin.id)}
                          className="rounded border border-subtle p-1 hover:border-gold"
                        >
                          {selectedPin.visibility === 'dm_only' ? (
                            <EyeOff className="h-3.5 w-3.5 text-crimson" aria-hidden="true" />
                          ) : (
                            <Eye className="h-3.5 w-3.5 text-emerald" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          aria-label={`Eliminar pin ${selectedPin.title}`}
                          onClick={() => void handleDeletePin(selectedPin.id)}
                          className="rounded border border-subtle p-1 text-text-muted hover:text-crimson"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ) : null}
                  </div>
                  {selectedPin.note ? (
                    <p className="text-text-muted">{selectedPin.note}</p>
                  ) : null}
                  {canEdit ? (
                    <div className="border-t border-subtle pt-2">
                      <ColorSwatchPicker
                        id={`wmap-edit-pin-color-${selectedPin.id}`}
                        label="Color del pin"
                        value={
                          selectedPin.color ??
                          (selectedPin.visibility === 'dm_only' ? '#ef4444' : '#8b5cf6')
                        }
                        onChange={(hex) => void handleUpdatePinColor(selectedPin.id, hex)}
                      />
                    </div>
                  ) : null}
                  {selectedPin.linkedLoreId ? (
                    <button
                      type="button"
                      onClick={onNavigateLore}
                      className="inline-flex min-h-8 items-center gap-1 rounded-sm border border-arcane/50 bg-arcane/15 px-3 font-semibold text-arcane"
                    >
                      <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      Ver entrada en Enciclopedia
                    </button>
                  ) : null}
                </div>
              ) : null}

              {canEdit ? (
                <div className="space-y-2 rounded-sm border border-subtle bg-surface p-4">
                  <h3 className="font-semibold text-gold">Añadir Pin en &quot;{activeMap.title}&quot;</h3>
                  <label htmlFor="wmap-pin-title" className="visually-hidden">Título del pin</label>
                  <input
                    id="wmap-pin-title"
                    type="text"
                    placeholder="Nombre del lugar..."
                    value={pinTitle}
                    onChange={(e) => setPinTitle(e.target.value)}
                    className="min-h-8 w-full rounded-sm border border-subtle bg-canvas px-2"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <label htmlFor="wmap-pin-cat" className="visually-hidden">Categoría</label>
                    <select
                      id="wmap-pin-cat"
                      value={pinCategory}
                      onChange={(e) => setPinCategory(e.target.value as LoreCategory)}
                      className="min-h-8 rounded-sm border border-subtle bg-canvas px-2"
                    >
                      {(Object.keys(LORE_CATEGORY_LABELS) as LoreCategory[]).map((cat) => (
                        <option key={cat} value={cat}>{LORE_CATEGORY_LABELS[cat]}</option>
                      ))}
                    </select>
                    <label htmlFor="wmap-pin-vis" className="visually-hidden">Visibilidad</label>
                    <select
                      id="wmap-pin-vis"
                      value={pinVisibility}
                      onChange={(e) => setPinVisibility(e.target.value as Visibility)}
                      className="min-h-8 rounded-sm border border-subtle bg-canvas px-2"
                    >
                      <option value="public">Visible</option>
                      <option value="dm_only">Solo DM</option>
                    </select>
                  </div>
                  <label htmlFor="wmap-pin-lore" className="visually-hidden">Vincular a entrada de lore</label>
                  <select
                    id="wmap-pin-lore"
                    value={pinLinkedLoreId}
                    onChange={(e) => setPinLinkedLoreId(e.target.value)}
                    className="min-h-8 w-full rounded-sm border border-subtle bg-canvas px-2"
                  >
                    <option value="">Sin vínculo a Enciclopedia</option>
                    {lore.map((entry) => (
                      <option key={entry.id} value={entry.id}>{entry.title}</option>
                    ))}
                  </select>
                  <label htmlFor="wmap-pin-note" className="visually-hidden">Nota breve</label>
                  <textarea
                    id="wmap-pin-note"
                    rows={2}
                    placeholder="Nota breve..."
                    value={pinNote}
                    onChange={(e) => setPinNote(e.target.value)}
                    className="w-full rounded-sm border border-subtle bg-canvas p-2"
                  />
                  <ColorSwatchPicker
                    id="wmap-pin-color"
                    label="Color del pin"
                    value={pinColor}
                    onChange={setPinColor}
                  />
                  <button
                    type="button"
                    disabled={!pinTitle.trim()}
                    onClick={() => void handleAddPin()}
                    className="min-h-9 w-full rounded-sm bg-gold font-semibold text-white disabled:opacity-40"
                  >
                    Colocar Pin ({pendingCoords.xPct}%, {pendingCoords.yPct}%)
                  </button>
                </div>
              ) : null}
            </aside>
          </div>
        </>
      ) : null}
    </div>
  );
}
