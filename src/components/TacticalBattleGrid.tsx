import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import {
  Box,
  CloudFog,
  Eraser,
  Eye,
  EyeOff,
  Flame,
  Info,
  MousePointer2,
  Ruler,
  Shield,
  Trash2,
} from 'lucide-react';
import {
  type EncounterCombatant,
  type EncounterDoc,
  type EncounterTerrainItem,
  type MapTheme,
  type TerrainColorTone,
  COVER_LEVEL_LABELS,
  GRID_CELLS_BY_SIZE,
  TERRAIN_KIND_LABELS,
  TERRAIN_SHAPE_LABELS,
} from '../domain/schemas.ts';
import {
  buildAllFogCells,
  calculateMoveCost,
  cellKey,
  columnLabel,
  getBrushCells,
  getCombatantOccupiedCells,
  getTerrainOccupiedCells,
  isBloodied,
  isEntityHiddenByFog,
  measureGridDistanceFt,
} from '../domain/tacticalGrid.ts';

export type GridTool = 'select' | 'place_terrain' | 'fog_paint' | 'fog_reveal' | 'measure';

interface TacticalBattleGridProps {
  encounter: EncounterDoc;
  isDm: boolean;
  hideDmSecrets: boolean;
  activeTool: GridTool;
  onChangeTool: (tool: GridTool) => void;
  fogBrushSize: 1 | 3 | 5;
  onChangeFogBrushSize: (size: 1 | 3 | 5) => void;
  selectedCombatantId: string | null;
  onSelectCombatant: (id: string | null) => void;
  selectedTerrainId: string | null;
  onSelectTerrain: (id: string | null) => void;
  onMoveCombatant: (combatantId: string, x: number, y: number) => void;
  onPlaceTerrainAt: (x: number, y: number) => void;
  onUpdateFogCells: (nextFogCells: string[], nextEnabled?: boolean) => void;
  onDeleteTerrain: (terrainId: string) => void;
  onToggleTerrainVisibility: (terrainId: string) => void;
  onUpdateTerrainDescription: (terrainId: string, description: string, dmNotes?: string) => void;
  onNotify: (msg: string) => void;
}

const THEME_CLASSES: Readonly<Record<MapTheme, string>> = {
  dungeon: 'bg-[#171b24]',
  forest: 'bg-[#162119]',
  cavern: 'bg-[#1c1917]',
  tavern: 'bg-[#231b16]',
  arcane: 'bg-[#191628]',
};

const TONE_CELL_CLASSES: Readonly<Record<TerrainColorTone, string>> = {
  stone: 'bg-slate-600/75 border-slate-400/70',
  wood: 'bg-amber-900/75 border-amber-600/70',
  arcane: 'bg-violet-700/60 border-violet-400/70',
  fire: 'bg-orange-700/65 border-amber-400/80',
  water: 'bg-sky-800/65 border-sky-400/70',
  nature: 'bg-emerald-800/65 border-emerald-400/70',
};

const TONE_BADGE_CLASSES: Readonly<Record<TerrainColorTone, string>> = {
  stone: 'bg-slate-600/40 text-slate-200',
  wood: 'bg-amber-800/40 text-amber-200',
  arcane: 'bg-violet-700/40 text-violet-200',
  fire: 'bg-orange-700/40 text-orange-200',
  water: 'bg-sky-700/40 text-sky-200',
  nature: 'bg-emerald-700/40 text-emerald-200',
};

export function TacticalBattleGrid({
  encounter,
  isDm,
  hideDmSecrets,
  activeTool,
  onChangeTool,
  fogBrushSize,
  onChangeFogBrushSize,
  selectedCombatantId,
  onSelectCombatant,
  selectedTerrainId,
  onSelectTerrain,
  onMoveCombatant,
  onPlaceTerrainAt,
  onUpdateFogCells,
  onDeleteTerrain,
  onToggleTerrainVisibility,
  onUpdateTerrainDescription,
  onNotify,
}: TacticalBattleGridProps) {
  const canEdit = isDm && !hideDmSecrets;
  const cols = encounter.gridCols;
  const rows = encounter.gridRows;

  const gridRef = useRef<HTMLDivElement>(null);
  const isPointerDownRef = useRef(false);
  const fogDraftRef = useRef<Set<string> | null>(null);

  const [focusedCell, setFocusedCell] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [measureOrigin, setMeasureOrigin] = useState<{ x: number; y: number } | null>(null);
  const [measureTarget, setMeasureTarget] = useState<{ x: number; y: number } | null>(null);
  const [localFogPreview, setLocalFogPreview] = useState<Set<string> | null>(null);

  const [editDescDraft, setEditDescDraft] = useState<string>('');
  const [editDmNotesDraft, setEditDmNotesDraft] = useState<string>('');
  const [editingTerrainId, setEditingTerrainId] = useState<string | null>(null);

  const fogSet = useMemo(
    () => localFogPreview ?? new Set(encounter.fogCells),
    [localFogPreview, encounter.fogCells],
  );

  // Calcular mapas rápidos por casilla
  const terrainMaps = useMemo(() => {
    const byCell = new Map<string, EncounterTerrainItem[]>();
    const blockingSet = new Set<string>();
    const difficultSet = new Set<string>();

    for (const item of encounter.terrain) {
      const cells = getTerrainOccupiedCells(item, cols, rows);
      const hiddenByFog = isEntityHiddenByFog(cells, encounter.fogEnabled, fogSet);
      if (hideDmSecrets && (item.visibility !== 'public' || hiddenByFog)) continue;

      for (const p of cells) {
        const k = cellKey(p.x, p.y);
        const existing = byCell.get(k);
        if (existing) {
          existing.push(item);
        } else {
          byCell.set(k, [item]);
        }
        if (item.blocksMovement) blockingSet.add(k);
        if (item.isDifficultTerrain) difficultSet.add(k);
      }
    }

    return { byCell, blockingSet, difficultSet };
  }, [encounter.terrain, encounter.fogEnabled, fogSet, cols, rows, hideDmSecrets]);

  const combatantCellsMap = useMemo(() => {
    const map = new Map<string, EncounterCombatant>();
    const anchorMap = new Map<string, EncounterCombatant>();
    for (const c of encounter.combatants) {
      const cells = getCombatantOccupiedCells(c);
      const hiddenByFog = isEntityHiddenByFog(cells, encounter.fogEnabled, fogSet);
      if (hideDmSecrets && (c.visibility !== 'public' || hiddenByFog)) continue;

      for (let i = 0; i < cells.length; i += 1) {
        const k = cellKey(cells[i].x, cells[i].y);
        map.set(k, c);
        if (i === 0) anchorMap.set(k, c);
      }
    }
    return { map, anchorMap };
  }, [encounter.combatants, encounter.fogEnabled, fogSet, hideDmSecrets]);

  const waveMarkerMap = useMemo(() => {
    const map = new Map<string, string>();
    if (!canEdit) return map;
    for (const wave of encounter.waves) {
      if (wave.deployed) continue;
      for (const m of wave.monsters) {
        if (m.spawnX === undefined || m.spawnY === undefined) continue;
        const k = cellKey(m.spawnX, m.spawnY);
        map.set(k, `O${wave.order}`);
      }
    }
    return map;
  }, [canEdit, encounter.waves]);

  const activeTurnCombatantId = encounter.combatants[encounter.turnIndex]?.id ?? null;

  const selectedTerrain = selectedTerrainId
    ? (encounter.terrain.find((t) => t.id === selectedTerrainId) ?? null)
    : null;
  const selectedCombatant = selectedCombatantId
    ? (encounter.combatants.find((c) => c.id === selectedCombatantId) ?? null)
    : null;

  const applyFogAt = useCallback(
    (x: number, y: number, mode: 'paint' | 'reveal') => {
      if (!canEdit) return;
      const base = fogDraftRef.current ? new Set(fogDraftRef.current) : new Set(encounter.fogCells);
      const brush = getBrushCells(x, y, fogBrushSize, cols, rows);
      for (const k of brush) {
        if (mode === 'paint') {
          base.add(k);
        } else {
          base.delete(k);
        }
      }
      fogDraftRef.current = base;
      setLocalFogPreview(base);
    },
    [canEdit, encounter.fogCells, fogBrushSize, cols, rows],
  );

  const commitFogDraft = useCallback(() => {
    if (!fogDraftRef.current) return;
    const next = Array.from(fogDraftRef.current);
    fogDraftRef.current = null;
    setLocalFogPreview(null);
    onUpdateFogCells(next, encounter.fogEnabled || activeTool === 'fog_paint');
  }, [onUpdateFogCells, encounter.fogEnabled, activeTool]);

  const handleCellAction = (x: number, y: number) => {
    setFocusedCell({ x, y });
    const k = cellKey(x, y);

    if (activeTool === 'fog_paint' && canEdit) {
      applyFogAt(x, y, 'paint');
      commitFogDraft();
      return;
    }
    if (activeTool === 'fog_reveal' && canEdit) {
      applyFogAt(x, y, 'reveal');
      commitFogDraft();
      return;
    }
    if (activeTool === 'place_terrain' && canEdit) {
      onPlaceTerrainAt(x, y);
      return;
    }
    if (activeTool === 'measure') {
      if (!measureOrigin || (measureOrigin && measureTarget)) {
        setMeasureOrigin({ x, y });
        setMeasureTarget(null);
      } else {
        setMeasureTarget({ x, y });
      }
      return;
    }

    // Modo 'select': seleccionar token, mover token seleccionado o inspeccionar obstáculo/objeto
    const occupant = combatantCellsMap.map.get(k);
    if (occupant) {
      if (selectedCombatantId === occupant.id) {
        onSelectCombatant(null);
      } else {
        onSelectCombatant(occupant.id);
        onSelectTerrain(null);
      }
      return;
    }

    if (selectedCombatant && canEdit) {
      const footprint = GRID_CELLS_BY_SIZE[selectedCombatant.size];
      if (selectedCombatant.gridX !== undefined && selectedCombatant.gridY !== undefined) {
        const move = calculateMoveCost({
          from: { x: selectedCombatant.gridX, y: selectedCombatant.gridY },
          to: { x, y },
          footprint,
          cols,
          rows,
          cellSizeFt: encounter.cellSizeFt,
          difficultSet: terrainMaps.difficultSet,
          blockingSet: terrainMaps.blockingSet,
        });
        if (move.blocked) {
          onNotify('No se puede mover allí: obstáculo sólido o fuera del tablero.');
          return;
        }
        onMoveCombatant(selectedCombatant.id, x, y);
        const speedNote =
          move.moveCostFt > selectedCombatant.speedFt
            ? ` (supera velocidad ${selectedCombatant.speedFt} pies — usa Correr)`
            : '';
        onNotify(
          `${selectedCombatant.name} movido a ${columnLabel(x)}${y + 1}: ${move.moveCostFt} pies${
            move.entersDifficult ? ' [terreno difícil]' : ''
          }${speedNote}.`,
        );
      } else {
        onMoveCombatant(selectedCombatant.id, x, y);
      }
      onSelectCombatant(null);
      return;
    }

    const terrainItems = terrainMaps.byCell.get(k);
    if (terrainItems && terrainItems.length > 0) {
      const top = terrainItems[terrainItems.length - 1];
      onSelectTerrain(top.id);
      onSelectCombatant(null);
    } else {
      onSelectTerrain(null);
      onSelectCombatant(null);
    }
  };

  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>, x: number, y: number) => {
    if ((activeTool === 'fog_paint' || activeTool === 'fog_reveal') && canEdit) {
      e.preventDefault();
      isPointerDownRef.current = true;
      applyFogAt(x, y, activeTool === 'fog_paint' ? 'paint' : 'reveal');
    }
  };

  const handlePointerEnter = (x: number, y: number) => {
    if (isPointerDownRef.current && (activeTool === 'fog_paint' || activeTool === 'fog_reveal')) {
      applyFogAt(x, y, activeTool === 'fog_paint' ? 'paint' : 'reveal');
    }
  };

  const handlePointerUp = () => {
    if (isPointerDownRef.current) {
      isPointerDownRef.current = false;
      commitFogDraft();
    }
  };

  // Navegación espacial por flechas dentro del role="grid" (Modern Web Guidance)
  const handleGridKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowRight') dx = 1;
    else if (e.key === 'ArrowLeft') dx = -1;
    else if (e.key === 'ArrowDown') dy = 1;
    else if (e.key === 'ArrowUp') dy = -1;
    else return;

    const nx = focusedCell.x + dx;
    const ny = focusedCell.y + dy;
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) {
      // No bloquear scroll nativo al llegar al borde
      return;
    }

    e.preventDefault();
    setFocusedCell({ x: nx, y: ny });
    const nextBtn = gridRef.current?.querySelector<HTMLButtonElement>(
      `[data-grid-coord="${nx},${ny}"]`,
    );
    nextBtn?.focus();
    nextBtn?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };

  const measured =
    measureOrigin && measureTarget
      ? measureGridDistanceFt(measureOrigin, measureTarget, encounter.cellSizeFt)
      : null;

  const isCellFogged = (x: number, y: number): boolean =>
    encounter.fogEnabled && fogSet.has(cellKey(x, y));

  const startEditingTerrain = (item: EncounterTerrainItem) => {
    setEditingTerrainId(item.id);
    setEditDescDraft(item.description);
    setEditDmNotesDraft(item.dmNotes ?? '');
  };

  const toolItems: Array<{
    id: GridTool;
    label: string;
    icon: typeof MousePointer2;
    dmOnly: boolean;
  }> = [
    { id: 'select', label: 'Seleccionar / Mover', icon: MousePointer2, dmOnly: false },
    { id: 'place_terrain', label: 'Colocar terreno', icon: Box, dmOnly: true },
    { id: 'fog_paint', label: 'Añadir niebla', icon: CloudFog, dmOnly: true },
    { id: 'fog_reveal', label: 'Revelar niebla', icon: Eraser, dmOnly: true },
    { id: 'measure', label: 'Medir', icon: Ruler, dmOnly: false },
  ];

  return (
    <div className="space-y-3" onPointerUp={handlePointerUp} onPointerLeave={handlePointerUp}>
      {/* Barra de herramientas accesible (Modern Web Guidance: toolbar) */}
      <div
        role="toolbar"
        aria-label="Herramientas del mapa táctico"
        className="flex flex-wrap items-center gap-2 rounded-xl border border-subtle bg-elevated/80 p-2 text-xs"
      >
        <div role="group" aria-label="Modos de interacción" className="flex flex-wrap gap-1">
          {toolItems
            .filter((t) => !t.dmOnly || canEdit)
            .map((tool) => {
              const Icon = tool.icon;
              const active = activeTool === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    onChangeTool(tool.id);
                    if (tool.id !== 'measure') {
                      setMeasureOrigin(null);
                      setMeasureTarget(null);
                    }
                  }}
                  className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 font-medium transition-colors ${
                    active
                      ? 'border-gold bg-gold/20 text-gold'
                      : 'border-subtle bg-surface text-text-muted hover:text-text-primary'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tool.label}</span>
                </button>
              );
            })}
        </div>

        {canEdit ? (
          <>
            <span role="separator" aria-orientation="vertical" className="hidden h-5 w-px border-r border-subtle sm:inline-block" />
            <div role="group" aria-label="Controles de niebla de guerra" className="flex flex-wrap items-center gap-1.5">
              {(activeTool === 'fog_paint' || activeTool === 'fog_reveal') ? (
                <div className="flex items-center gap-1 rounded-lg border border-subtle bg-surface px-1.5 py-0.5">
                  <span className="text-[11px] text-text-muted">Pincel:</span>
                  {([1, 3, 5] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      aria-pressed={fogBrushSize === sz}
                      onClick={() => onChangeFogBrushSize(sz)}
                      className={`min-h-6 rounded px-1.5 font-mono text-[11px] ${
                        fogBrushSize === sz
                          ? 'bg-gold text-[#11131a] font-bold'
                          : 'text-text-muted hover:text-text-primary'
                      }`}
                    >
                      {sz}×{sz}
                    </button>
                  ))}
                </div>
              ) : null}

              <button
                type="button"
                aria-pressed={encounter.fogEnabled}
                onClick={() =>
                  onUpdateFogCells(encounter.fogCells, !encounter.fogEnabled)
                }
                className={`inline-flex min-h-8 items-center gap-1 rounded-lg border px-2.5 font-medium ${
                  encounter.fogEnabled
                    ? 'border-arcane bg-arcane/20 text-arcane'
                    : 'border-subtle bg-surface text-text-muted'
                }`}
              >
                <CloudFog className="h-3.5 w-3.5" aria-hidden="true" />
                {encounter.fogEnabled ? 'Niebla: ON' : 'Niebla: OFF'}
              </button>
              <button
                type="button"
                onClick={() => onUpdateFogCells(buildAllFogCells(cols, rows), true)}
                className="min-h-8 rounded-lg border border-subtle bg-surface px-2 text-[11px] text-text-muted hover:border-gold hover:text-text-primary"
              >
                Cubrir todo
              </button>
              <button
                type="button"
                onClick={() => onUpdateFogCells([], encounter.fogEnabled)}
                className="min-h-8 rounded-lg border border-subtle bg-surface px-2 text-[11px] text-text-muted hover:border-gold hover:text-text-primary"
              >
                Revelar todo
              </button>
            </div>
          </>
        ) : null}
      </div>

      {/* Estado contextual de herramienta */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
        <p role="status" aria-live="polite">
          {activeTool === 'measure'
            ? measured
              ? `Distancia medida: ${measured.cells} casillas (${measured.feet} pies / ${measured.meters} m). Haz clic para medir de nuevo.`
              : measureOrigin
                ? `Origen: ${columnLabel(measureOrigin.x)}${measureOrigin.y + 1}. Pulsa una casilla de destino.`
                : 'Pulsa la casilla de origen para medir distancia.'
            : activeTool === 'place_terrain'
              ? 'Pulsa cualquier casilla del mapa para colocar el obstáculo/objeto configurado en "Terreno y Formas".'
              : activeTool === 'fog_paint'
                ? 'Haz clic o arrastra sobre el mapa para cubrir casillas con niebla.'
                : activeTool === 'fog_reveal'
                  ? 'Haz clic o arrastra sobre el mapa para revelar casillas ocultas.'
                  : selectedCombatant
                    ? `Token seleccionado: ${selectedCombatant.name} (vel. ${selectedCombatant.speedFt} pies). Pulsa una casilla libre para moverlo.`
                    : `Cuadrícula ${cols}×${rows} (1 casilla = 1,5 m / ${encounter.cellSizeFt} pies). Usa flechas o clic para explorar.`}
        </p>
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald" /> PJ
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-crimson" /> Monstruo
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded border border-slate-400 bg-slate-600/75" /> Obstáculo
          </span>
          {encounter.fogEnabled ? (
            <span className="inline-flex items-center gap-1 text-arcane">
              <CloudFog className="h-3 w-3" aria-hidden="true" /> Niebla
            </span>
          ) : null}
        </div>
      </div>

      {/* Cuadrícula táctica 2D */}
      <div className="overflow-auto rounded-2xl border border-subtle bg-canvas p-2 shadow-inner">
        <div className="inline-block min-w-full">
          {/* Cabecera columnas */}
          <div
            className="grid gap-px pb-1 pl-7"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(2.25rem, 1fr))` }}
            aria-hidden="true"
          >
            {Array.from({ length: cols }, (_, x) => (
              <div key={x} className="text-center font-mono text-[10px] text-text-muted">
                {columnLabel(x)}
              </div>
            ))}
          </div>

          <div
            ref={gridRef}
            role="grid"
            aria-label={`Mapa táctico de ${encounter.name}`}
            onKeyDown={handleGridKeyDown}
            className={`rounded-lg border border-subtle/80 p-1 ${THEME_CLASSES[encounter.mapTheme]}`}
          >
            {Array.from({ length: rows }, (_, y) => (
              <div key={y} role="row" className="flex items-stretch gap-px">
                <div
                  aria-hidden="true"
                  className="flex w-6 shrink-0 items-center justify-center font-mono text-[10px] text-text-muted"
                >
                  {y + 1}
                </div>
                <div
                  className="grid flex-1 gap-px"
                  style={{ gridTemplateColumns: `repeat(${cols}, minmax(2.25rem, 1fr))` }}
                >
                  {Array.from({ length: cols }, (_, x) => {
                    const k = cellKey(x, y);
                    const terrainList = terrainMaps.byCell.get(k);
                    const topTerrain = terrainList?.[terrainList.length - 1];
                    const occupant = combatantCellsMap.map.get(k);
                    const isAnchor = combatantCellsMap.anchorMap.has(k);
                    const fogged = isCellFogged(x, y);
                    const waveBadge = waveMarkerMap.get(k);

                    const isSelectedComb = occupant !== undefined && occupant.id === selectedCombatantId;
                    const isActiveTurn = occupant !== undefined && occupant.id === activeTurnCombatantId;
                    const isSelectedTer = topTerrain !== undefined && topTerrain.id === selectedTerrainId;
                    const isMeasureEnd =
                      (measureOrigin?.x === x && measureOrigin?.y === y) ||
                      (measureTarget?.x === x && measureTarget?.y === y);

                    const hideFromPlayer = hideDmSecrets && fogged;
                    const bloodied = occupant ? isBloodied(occupant.hpCurrent, occupant.hpMax) : false;

                    const ariaParts = [`Casilla ${columnLabel(x)}${y + 1}`];
                    if (hideFromPlayer) {
                      ariaParts.push('oculta por niebla');
                    } else {
                      if (topTerrain) ariaParts.push(topTerrain.name);
                      if (occupant) {
                        ariaParts.push(
                          `${occupant.name} (${occupant.hpCurrent}/${occupant.hpMax} PG${
                            bloodied ? ', maltrecho' : ''
                          })`,
                        );
                      }
                      if (fogged) ariaParts.push('cubierta con niebla (visible para DM)');
                    }

                    const occupantTone =
                      occupant?.kind === 'pc'
                        ? 'bg-emerald/90 text-[#0d1412] border-emerald'
                        : occupant?.kind === 'ally'
                          ? 'bg-arcane/90 text-white border-arcane'
                          : 'bg-crimson/90 text-white border-crimson';

                    return (
                      <button
                        key={k}
                        type="button"
                        role="gridcell"
                        data-grid-coord={`${x},${y}`}
                        tabIndex={focusedCell.x === x && focusedCell.y === y ? 0 : -1}
                        aria-label={ariaParts.join(', ')}
                        aria-selected={isSelectedComb || isSelectedTer}
                        onPointerDown={(e) => handlePointerDown(e, x, y)}
                        onPointerEnter={() => handlePointerEnter(x, y)}
                        onClick={() => {
                          if (activeTool !== 'fog_paint' && activeTool !== 'fog_reveal') {
                            handleCellAction(x, y);
                          }
                        }}
                        className={`relative flex aspect-square min-h-9 min-w-9 select-none items-center justify-center overflow-hidden rounded-[3px] border text-[10px] transition-colors focus-visible:z-20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold ${
                          hideFromPlayer
                            ? 'border-slate-800 bg-[#0b0d12] text-slate-700'
                            : topTerrain
                              ? `${TONE_CELL_CLASSES[topTerrain.colorTone]} ${
                                  topTerrain.isDifficultTerrain ? 'border-dashed' : ''
                                }`
                              : 'border-white/10 bg-transparent hover:bg-white/5'
                        } ${isSelectedTer ? 'ring-2 ring-inset ring-gold' : ''} ${
                          isMeasureEnd ? 'ring-2 ring-inset ring-cyan-400' : ''
                        }`}
                      >
                        {/* Icono sutil de terreno si no hay token encima */}
                        {!hideFromPlayer && topTerrain && !occupant ? (
                          <span className="flex flex-col items-center justify-center px-0.5 text-center leading-none">
                            {topTerrain.kind === 'hazard' ? (
                              <Flame className="h-3.5 w-3.5 text-amber-200" aria-hidden="true" />
                            ) : topTerrain.kind === 'object' ? (
                              <Info className="h-3 w-3 text-white/90" aria-hidden="true" />
                            ) : null}
                            <span className="line-clamp-2 text-[8px] font-semibold text-white/90">
                              {topTerrain.name.slice(0, 8)}
                            </span>
                            {topTerrain.cover !== 'none' ? (
                              <span className="absolute right-0.5 top-0 font-mono text-[8px] font-bold text-gold">
                                {topTerrain.cover === 'half'
                                  ? '+2'
                                  : topTerrain.cover === 'three_quarters'
                                    ? '+5'
                                    : 'T'}
                              </span>
                            ) : null}
                          </span>
                        ) : null}

                        {/* Marcador fantasma de oleada futura (solo DM) */}
                        {!hideFromPlayer && waveBadge && !occupant ? (
                          <span className="absolute bottom-0 left-0.5 rounded bg-arcane/80 px-1 font-mono text-[8px] font-bold text-white">
                            {waveBadge}
                          </span>
                        ) : null}

                        {/* Token de combatiente */}
                        {!hideFromPlayer && occupant ? (
                          <span
                            className={`relative z-10 flex h-[86%] w-[86%] flex-col items-center justify-center rounded-full border-2 font-bold leading-none shadow-md ${occupantTone} ${
                              isActiveTurn ? 'ring-2 ring-gold ring-offset-1 ring-offset-canvas' : ''
                            } ${isSelectedComb ? 'scale-105 ring-2 ring-white' : ''} ${
                              occupant.hpCurrent === 0 ? 'opacity-45 grayscale' : ''
                            } ${bloodied && occupant.hpCurrent > 0 ? 'border-amber-300' : ''}`}
                          >
                            <span className="text-[10px]">
                              {isAnchor ? occupant.name.slice(0, 2).toUpperCase() : '·'}
                            </span>
                            {isAnchor ? (
                              <span className="mt-0.5 h-1 w-5 overflow-hidden rounded-full bg-black/50">
                                <span
                                  className={`block h-full ${
                                    bloodied ? 'bg-amber-300' : 'bg-white'
                                  }`}
                                  style={{
                                    width: `${Math.max(
                                      0,
                                      Math.min(100, Math.round((occupant.hpCurrent / occupant.hpMax) * 100)),
                                    )}%`,
                                  }}
                                />
                              </span>
                            ) : null}
                          </span>
                        ) : null}

                        {/* Capa semitransparente de niebla para el DM */}
                        {fogged && !hideFromPlayer ? (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 z-10 bg-slate-950/55 ring-1 ring-inset ring-arcane/35"
                          />
                        ) : null}

                        {/* Niebla opaca para jugadores */}
                        {hideFromPlayer ? (
                          <CloudFog className="h-3.5 w-3.5 text-slate-700" aria-hidden="true" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Inspector de objeto / obstáculo seleccionado (muestra texto descriptivo) */}
      {selectedTerrain ? (
        <article className="space-y-2 rounded-xl border border-gold/40 bg-elevated/70 p-3.5 text-xs">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="flex flex-wrap items-center gap-2 text-sm font-bold text-text-primary">
                <span>{selectedTerrain.name}</span>
                <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${TONE_BADGE_CLASSES[selectedTerrain.colorTone]}`}>
                  {TERRAIN_KIND_LABELS[selectedTerrain.kind]} · {TERRAIN_SHAPE_LABELS[selectedTerrain.shape]}
                </span>
              </h3>
              <p className="mt-1 flex flex-wrap gap-2 text-[11px] text-text-muted">
                {selectedTerrain.cover !== 'none' ? (
                  <span className="inline-flex items-center gap-1 text-gold">
                    <Shield className="h-3 w-3" aria-hidden="true" />
                    {COVER_LEVEL_LABELS[selectedTerrain.cover]}
                  </span>
                ) : null}
                <span>
                  {selectedTerrain.blocksMovement
                    ? 'Bloquea el movimiento'
                    : selectedTerrain.isDifficultTerrain
                      ? 'Terreno difícil (×2 coste)'
                      : 'Transitable'}
                </span>
                <span className="font-mono">
                  Origen: {columnLabel(selectedTerrain.x)}{selectedTerrain.y + 1}
                </span>
              </p>
            </div>
            {canEdit ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onToggleTerrainVisibility(selectedTerrain.id)}
                  className={`inline-flex min-h-7 items-center gap-1 rounded-full px-2 text-[11px] font-medium ${
                    selectedTerrain.visibility === 'dm_only'
                      ? 'bg-crimson/20 text-crimson'
                      : 'bg-emerald/15 text-emerald'
                  }`}
                >
                  {selectedTerrain.visibility === 'dm_only' ? (
                    <EyeOff className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <Eye className="h-3 w-3" aria-hidden="true" />
                  )}
                  {selectedTerrain.visibility === 'dm_only' ? 'Solo DM' : 'Visible'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    editingTerrainId === selectedTerrain.id
                      ? setEditingTerrainId(null)
                      : startEditingTerrain(selectedTerrain)
                  }
                  className="min-h-7 rounded border border-subtle bg-surface px-2 text-[11px] hover:border-gold"
                >
                  {editingTerrainId === selectedTerrain.id ? 'Cerrar edición' : 'Editar texto'}
                </button>
                <button
                  type="button"
                  aria-label={`Eliminar ${selectedTerrain.name}`}
                  onClick={() => {
                    onDeleteTerrain(selectedTerrain.id);
                    onSelectTerrain(null);
                  }}
                  className="rounded p-1 text-text-muted hover:text-crimson"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : null}
          </div>

          {editingTerrainId === selectedTerrain.id && canEdit ? (
            <div className="space-y-2 border-t border-subtle pt-2">
              <label htmlFor="edit-ter-desc" className="block text-[11px] font-medium">
                Descripción visible para jugadores
              </label>
              <textarea
                id="edit-ter-desc"
                rows={2}
                value={editDescDraft}
                onChange={(e) => setEditDescDraft(e.target.value)}
                className="w-full rounded-lg border border-subtle bg-canvas p-2 text-xs"
              />
              <label htmlFor="edit-ter-dm" className="block text-[11px] font-medium text-crimson">
                Notas secretas DM (opcional)
              </label>
              <textarea
                id="edit-ter-dm"
                rows={2}
                value={editDmNotesDraft}
                onChange={(e) => setEditDmNotesDraft(e.target.value)}
                className="w-full rounded-lg border border-crimson/40 bg-canvas p-2 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  onUpdateTerrainDescription(
                    selectedTerrain.id,
                    editDescDraft,
                    editDmNotesDraft.trim() || undefined,
                  );
                  setEditingTerrainId(null);
                  onNotify(`Descripción de "${selectedTerrain.name}" actualizada.`);
                }}
                className="min-h-8 rounded-lg bg-gold px-3 text-xs font-semibold text-[#11131a]"
              >
                Guardar descripción
              </button>
            </div>
          ) : (
            <>
              <p className="whitespace-pre-wrap text-text-primary">
                {selectedTerrain.description || 'Sin descripción registrada.'}
              </p>
              {canEdit && selectedTerrain.dmNotes ? (
                <p className="rounded-lg border border-crimson/35 bg-crimson/10 p-2 text-crimson">
                  <strong>Nota DM:</strong> {selectedTerrain.dmNotes}
                </p>
              ) : null}
            </>
          )}
        </article>
      ) : null}
    </div>
  );
}
