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
  DoorOpen,
  Eraser,
  Eye,
  EyeOff,
  Flame,
  Info,
  MousePointer2,
  Ruler,
  Shield,
  Skull,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
} from './icons.tsx';
import {
  type AoeShape,
  type EncounterCombatant,
  type EncounterDoc,
  type EncounterTerrainItem,
  type MapTheme,
  type TerrainColorTone,
  type TerrainElementIcon,
  type TerrainKind,
  type TerrainTexture,
  AOE_SHAPE_LABELS,
  COVER_LEVEL_LABELS,
  GRID_CELLS_BY_SIZE,
  TERRAIN_ELEMENT_ICON_LABELS,
  TERRAIN_KIND_LABELS,
  TERRAIN_SHAPE_LABELS,
  TERRAIN_TEXTURE_LABELS,
} from '../domain/schemas.ts';
import {
  ColorSwatchPicker,
  DEFAULT_TERRAIN_TONE_HEX,
  PcTokenIconGlyph,
  TerrainElementIconGlyph,
  getContrastTextColor,
  getDefaultCombatantColor,
  getTerrainTextureStyle,
} from './combatVisuals.tsx';
import {
  buildAllFogCells,
  calculateMoveCost,
  cellKey,
  columnLabel,
  computeAoeCells,
  computePartyLineOfSightCells,
  getBrushCells,
  getCombatantOccupiedCells,
  getTerrainOccupiedCells,
  isBloodied,
  isEntityHiddenByFog,
  measureGridDistanceFt,
  traceMovementPath,
} from '../domain/tacticalGrid.ts';

export type GridTool =
  | 'select'
  | 'place_terrain'
  | 'place_monster'
  | 'fog_paint'
  | 'fog_reveal'
  | 'measure'
  | 'aoe';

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
  pendingMonsterLabel?: string | null;
  onPlaceMonsterAt: (x: number, y: number) => void;
  onCancelPendingMonster: () => void;
  onMoveCombatant: (combatantId: string, x: number, y: number) => void;
  onPlaceTerrainAt: (x: number, y: number) => void;
  onUpdateFogCells: (nextFogCells: string[], nextEnabled?: boolean) => void;
  onDeleteTerrain: (terrainId: string) => void;
  onToggleTerrainVisibility: (terrainId: string) => void;
  onUpdateTerrainDescription: (terrainId: string, description: string, dmNotes?: string) => void;
  onUpdateTerrainAppearance: (
    terrainId: string,
    patch: { customColor?: string; texture?: TerrainTexture; icon?: TerrainElementIcon },
  ) => void;
  onApplyAoeDamage?: (combatantIds: string[], damage: number) => void;
  availableInteriorIds?: ReadonlySet<string>;
  onEnterInterior: (encounterId: string) => void;
  onCreateInteriorForTerrain: (terrainId: string) => void;
  onNotify: (msg: string) => void;
}

const THEME_CLASSES: Readonly<Record<MapTheme, string>> = {
  dungeon: 'bg-[#171b24]',
  forest: 'bg-[#162119]',
  cavern: 'bg-[#1c1917]',
  tavern: 'bg-[#231b16]',
  arcane: 'bg-[#191628]',
};

const TONE_BADGE_CLASSES: Readonly<Record<TerrainColorTone, string>> = {
  stone: 'bg-slate-600/40 text-slate-200',
  wood: 'bg-amber-800/40 text-amber-200',
  arcane: 'bg-violet-700/40 text-violet-200',
  fire: 'bg-orange-700/40 text-orange-200',
  water: 'bg-sky-700/40 text-sky-200',
  nature: 'bg-emerald-700/40 text-emerald-200',
};

const TERRAIN_TEXTURE_KEYS = Object.keys(TERRAIN_TEXTURE_LABELS) as TerrainTexture[];
const TERRAIN_ICON_KEYS = Object.keys(TERRAIN_ELEMENT_ICON_LABELS) as TerrainElementIcon[];

const TERRAIN_LAYER_PRIORITY: Readonly<Record<TerrainKind, number>> = {
  ground: 0,
  difficult_terrain: 1,
  hazard: 2,
  building: 3,
  obstacle: 4,
  object: 5,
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
  pendingMonsterLabel,
  onPlaceMonsterAt,
  onCancelPendingMonster,
  onMoveCombatant,
  onPlaceTerrainAt,
  onUpdateFogCells,
  onDeleteTerrain,
  onToggleTerrainVisibility,
  onUpdateTerrainDescription,
  onUpdateTerrainAppearance,
  onApplyAoeDamage,
  availableInteriorIds,
  onEnterInterior,
  onCreateInteriorForTerrain,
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

  // Zoom, ruta/arrastre de tokens y plantillas AoE
  const [zoomPct, setZoomPct] = useState<75 | 100 | 125 | 150>(100);
  const [hoveredCell, setHoveredCell] = useState<{ x: number; y: number } | null>(null);
  const [draggedCombatantId, setDraggedCombatantId] = useState<string | null>(null);
  const [aoeShape, setAoeShape] = useState<AoeShape>('sphere');
  const [aoeSizeFt, setAoeSizeFt] = useState<number>(20);
  const [aoeOrigin, setAoeOrigin] = useState<{ x: number; y: number } | null>(null);
  const [aoeTarget, setAoeTarget] = useState<{ x: number; y: number } | null>(null);
  const [aoeDamageInput, setAoeDamageInput] = useState<number>(14);
  const [aoeColor, setAoeColor] = useState<string>('#f97316');

  const fogSet = useMemo(
    () => localFogPreview ?? new Set(encounter.fogCells),
    [localFogPreview, encounter.fogCells],
  );

  // Calcular mapas rápidos por casilla
  const terrainMaps = useMemo(() => {
    const byCell = new Map<string, EncounterTerrainItem[]>();
    const blockingSet = new Set<string>();
    const difficultSet = new Set<string>();

    const orderedTerrain = encounter.terrain.toSorted(
      (a, b) => TERRAIN_LAYER_PRIORITY[a.kind] - TERRAIN_LAYER_PRIORITY[b.kind],
    );

    for (const item of orderedTerrain) {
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

  const movingCombatant = draggedCombatantId
    ? (encounter.combatants.find((c) => c.id === draggedCombatantId) ?? null)
    : selectedCombatant;

  const pathPreview = useMemo(() => {
    if (activeTool !== 'select' || !movingCombatant || !hoveredCell || !canEdit) return null;
    if (movingCombatant.gridX === undefined || movingCombatant.gridY === undefined) return null;
    if (hoveredCell.x === movingCombatant.gridX && hoveredCell.y === movingCombatant.gridY) {
      return null;
    }
    return traceMovementPath({
      mover: movingCombatant,
      to: hoveredCell,
      allCombatants: encounter.combatants,
      cols,
      rows,
      cellSizeFt: encounter.cellSizeFt,
      difficultSet: terrainMaps.difficultSet,
      blockingSet: terrainMaps.blockingSet,
    });
  }, [activeTool, movingCombatant, hoveredCell, canEdit, encounter.combatants, encounter.cellSizeFt, cols, rows, terrainMaps]);

  const pathCellSet = useMemo(() => {
    const s = new Set<string>();
    if (!pathPreview) return s;
    for (const p of pathPreview.path) s.add(cellKey(p.x, p.y));
    return s;
  }, [pathPreview]);

  const aoeCells = useMemo(() => {
    if (activeTool !== 'aoe' || !aoeOrigin) return [];
    const target = aoeTarget ?? hoveredCell ?? aoeOrigin;
    return computeAoeCells({
      shape: aoeShape,
      origin: aoeOrigin,
      target,
      sizeFt: aoeSizeFt,
      cellSizeFt: encounter.cellSizeFt,
      cols,
      rows,
    });
  }, [activeTool, aoeOrigin, aoeTarget, hoveredCell, aoeShape, aoeSizeFt, encounter.cellSizeFt, cols, rows]);

  const aoeCellSet = useMemo(() => new Set(aoeCells.map((p) => cellKey(p.x, p.y))), [aoeCells]);

  const aoeHitCombatants = useMemo(() => {
    if (aoeCellSet.size === 0) return [];
    return encounter.combatants.filter((c) => {
      if (hideDmSecrets && c.visibility !== 'public') return false;
      const cells = getCombatantOccupiedCells(c);
      return cells.some((p) => aoeCellSet.has(cellKey(p.x, p.y)));
    });
  }, [aoeCellSet, encounter.combatants, hideDmSecrets]);

  const handleRevealPartyLos = () => {
    const pcs = encounter.combatants.filter((c) => c.kind === 'pc' || c.kind === 'ally');
    if (pcs.length === 0) {
      onNotify('Añade al menos un PJ al mapa para calcular la línea de visión.');
      return;
    }
    const visible = computePartyLineOfSightCells({
      pcs,
      radiusCells: 12,
      cols,
      rows,
      blockingSet: terrainMaps.blockingSet,
    });
    const nextFog = encounter.fogCells.filter((k) => !visible.has(k));
    onUpdateFogCells(nextFog, encounter.fogEnabled);
    onNotify(`Visión de los PJ revelada (${visible.size} casillas visibles respetando muros).`);
  };

  const cellMinRem = zoomPct === 75 ? '1.75rem' : zoomPct === 100 ? '2.25rem' : zoomPct === 125 ? '2.85rem' : '3.4rem';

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
    if (activeTool === 'place_monster' && canEdit) {
      onPlaceMonsterAt(x, y);
      return;
    }
    if (activeTool === 'aoe') {
      if (!aoeOrigin || (aoeOrigin && aoeTarget)) {
        setAoeOrigin({ x, y });
        setAoeTarget(null);
      } else {
        setAoeTarget({ x, y });
      }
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
    { id: 'aoe', label: 'Plantilla AoE', icon: Sparkles, dmOnly: false },
  ];

  return (
    <div className="space-y-3" onPointerUp={handlePointerUp} onPointerLeave={handlePointerUp}>
      {/* Barra de herramientas accesible (Modern Web Guidance: toolbar) */}
      <div
        role="toolbar"
        aria-label="Herramientas del mapa táctico"
        className="flex flex-wrap items-center gap-2 rounded-sm border border-subtle bg-elevated/80 p-2 text-xs"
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
                    if (tool.id !== 'aoe') {
                      setAoeOrigin(null);
                      setAoeTarget(null);
                    }
                  }}
                  className={`inline-flex min-h-8 items-center gap-1.5 rounded-sm border px-2.5 font-medium transition-colors ${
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
                <div className="flex items-center gap-1 rounded-sm border border-subtle bg-surface px-1.5 py-0.5">
                  <span className="text-[11px] text-text-muted">Pincel:</span>
                  {([1, 3, 5] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      aria-pressed={fogBrushSize === sz}
                      onClick={() => onChangeFogBrushSize(sz)}
                      className={`min-h-6 rounded px-1.5 font-mono text-[11px] ${
                        fogBrushSize === sz
                          ? 'bg-gold text-white font-bold'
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
                className={`inline-flex min-h-8 items-center gap-1 rounded-sm border px-2.5 font-medium ${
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
                className="min-h-8 rounded-sm border border-subtle bg-surface px-2 text-[11px] text-text-muted hover:border-gold hover:text-text-primary"
              >
                Cubrir todo
              </button>
              <button
                type="button"
                onClick={() => onUpdateFogCells([], encounter.fogEnabled)}
                className="min-h-8 rounded-sm border border-subtle bg-surface px-2 text-[11px] text-text-muted hover:border-gold hover:text-text-primary"
              >
                Revelar todo
              </button>
              <button
                type="button"
                onClick={handleRevealPartyLos}
                className="inline-flex min-h-8 items-center gap-1 rounded-sm border border-emerald/40 bg-emerald/10 px-2 text-[11px] font-medium text-emerald hover:bg-emerald/20"
              >
                <Eye className="h-3 w-3" aria-hidden="true" />
                Visión PJ
              </button>
            </div>
          </>
        ) : null}

        <span role="separator" aria-orientation="vertical" className="hidden h-5 w-px border-r border-subtle sm:inline-block" />
        <div role="group" aria-label="Zoom de cuadrícula" className="flex items-center gap-1">
          <ZoomIn className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
          {([75, 100, 125, 150] as const).map((z) => (
            <button
              key={z}
              type="button"
              aria-pressed={zoomPct === z}
              onClick={() => setZoomPct(z)}
              className={`min-h-7 rounded px-1.5 font-mono text-[10px] ${
                zoomPct === z
                  ? 'bg-gold text-white font-bold'
                  : 'border border-subtle bg-surface text-text-muted hover:text-text-primary'
              }`}
            >
              {z}%
            </button>
          ))}
        </div>
      </div>

      {/* Controles de plantilla de área de conjuro (AoE) */}
      {activeTool === 'aoe' ? (
        <div className="space-y-2 rounded-sm border border-gold/40 bg-gold/10 p-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="aoe-shape" className="visually-hidden">Forma de área</label>
            <select
              id="aoe-shape"
              value={aoeShape}
              onChange={(e) => setAoeShape(e.target.value as AoeShape)}
              className="min-h-8 rounded-sm border border-subtle bg-canvas px-2 text-xs"
            >
              {(Object.keys(AOE_SHAPE_LABELS) as AoeShape[]).map((sh) => (
                <option key={sh} value={sh}>{AOE_SHAPE_LABELS[sh]}</option>
              ))}
            </select>
            <label htmlFor="aoe-size" className="visually-hidden">Tamaño en pies</label>
            <select
              id="aoe-size"
              value={aoeSizeFt}
              onChange={(e) => setAoeSizeFt(Number(e.target.value))}
              className="min-h-8 rounded-sm border border-subtle bg-canvas px-2 text-xs"
            >
              {[10, 15, 20, 30, 40, 60].map((ft) => (
                <option key={ft} value={ft}>{ft} pies ({Math.round(ft * 0.3 * 10) / 10} m)</option>
              ))}
            </select>
            <label htmlFor="aoe-color" className="visually-hidden">Color de plantilla</label>
            <input
              id="aoe-color"
              type="color"
              value={aoeColor}
              onChange={(e) => setAoeColor(e.target.value)}
              className="h-7 w-9 cursor-pointer rounded border border-subtle bg-transparent"
            />
            <button
              type="button"
              onClick={() => {
                setAoeOrigin(null);
                setAoeTarget(null);
              }}
              className="min-h-8 rounded-sm border border-subtle bg-surface px-2.5 text-[11px] hover:border-gold"
            >
              Limpiar área
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span>
              {!aoeOrigin
                ? 'Pulsa una casilla de origen para proyectar el conjuro.'
                : aoeHitCombatants.length === 0
                  ? `Área proyectada (${aoeCells.length} casillas). Sin objetivos dentro.`
                  : `Objetivos dentro (${aoeHitCombatants.length}): ${aoeHitCombatants.map((c) => c.name).join(', ')}`}
            </span>
            {canEdit && onApplyAoeDamage && aoeHitCombatants.length > 0 ? (
              <div className="flex items-center gap-1.5">
                <label htmlFor="aoe-dmg" className="visually-hidden">Daño del área</label>
                <input
                  id="aoe-dmg"
                  type="number"
                  min={1}
                  value={aoeDamageInput}
                  onChange={(e) => setAoeDamageInput(Math.max(1, Number(e.target.value) || 1))}
                  className="min-h-7 w-14 rounded border border-subtle bg-canvas px-1.5 text-center font-mono"
                />
                <button
                  type="button"
                  onClick={() => onApplyAoeDamage(aoeHitCombatants.map((c) => c.id), aoeDamageInput)}
                  className="min-h-7 rounded-sm bg-crimson px-2.5 font-semibold text-white hover:opacity-90"
                >
                  Aplicar -{aoeDamageInput} PG a todos
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Indicador activo al colocar un enemigo (mutuamente excluyente con terreno) */}
      {canEdit && activeTool === 'place_monster' && pendingMonsterLabel ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-crimson/60 bg-crimson/15 px-3 py-2 text-xs text-text-primary"
        >
          <span className="inline-flex items-center gap-1.5 font-semibold text-crimson">
            <Skull className="h-4 w-4" aria-hidden="true" />
            Colocando enemigo: {pendingMonsterLabel} — Pulsa una casilla del mapa
          </span>
          <button
            type="button"
            onClick={onCancelPendingMonster}
            className="inline-flex min-h-7 items-center gap-1 rounded-sm border border-crimson/40 bg-surface px-2.5 text-[11px] font-medium text-text-primary hover:border-crimson"
          >
            <X className="h-3 w-3" aria-hidden="true" />
            Cancelar
          </button>
        </div>
      ) : null}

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
              ? 'Modo Terreno activo: pulsa una casilla para colocar solo el obstáculo u objeto configurado en "Terreno y Formas".'
              : activeTool === 'place_monster'
                ? `Modo Enemigo activo: pulsa una casilla para colocar ${pendingMonsterLabel ?? 'el enemigo'}.`
                : activeTool === 'fog_paint'
                  ? 'Haz clic o arrastra sobre el mapa para cubrir casillas con niebla.'
                  : activeTool === 'fog_reveal'
                    ? 'Haz clic o arrastra sobre el mapa para revelar casillas ocultas.'
                    : activeTool === 'aoe'
                      ? 'Modo Plantilla AoE: pulsa origen y dirección (o segundo clic para fijar).'
                      : pathPreview && movingCombatant
                        ? `Ruta ${movingCombatant.name}: ${pathPreview.moveCostFt} pies${pathPreview.entersDifficult ? ' [terreno difícil]' : ''}${pathPreview.blocked ? ' · BLOQUEADO' : ''}${pathPreview.opportunityAttackers.length > 0 ? ` · ¡ATAQUE DE OPORTUNIDAD: ${pathPreview.opportunityAttackers.join(', ')}!` : ''}`
                        : selectedCombatant
                          ? `Token seleccionado: ${selectedCombatant.name} (vel. ${selectedCombatant.speedFt} pies). Pulsa una casilla libre o arrastra para moverlo.`
                          : `Cuadrícula ${cols}×${rows} (1 casilla = 1,5 m / ${encounter.cellSizeFt} pies). Arrastra tokens o usa flechas.`}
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
      <div className="overflow-auto rounded-sm border border-subtle bg-canvas p-2">
        <div className="inline-block min-w-full">
          {/* Cabecera columnas */}
          <div
            className="grid gap-px pb-1 pl-7"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(${cellMinRem}, 1fr))` }}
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
            onMouseLeave={() => setHoveredCell(null)}
            className={`relative overflow-hidden rounded-sm border border-subtle/80 p-1 ${THEME_CLASSES[encounter.mapTheme]}`}
          >
            {encounter.backgroundImageDataUrl ? (
              <img
                src={encounter.backgroundImageDataUrl}
                alt=""
                aria-hidden="true"
                style={{ opacity: encounter.backgroundOpacity ?? 0.65 }}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover"
              />
            ) : null}
            {Array.from({ length: rows }, (_, y) => (
              <div key={y} role="row" className="relative z-10 flex items-stretch gap-px">
                <div
                  aria-hidden="true"
                  className="flex w-6 shrink-0 items-center justify-center font-mono text-[10px] text-text-muted"
                >
                  {y + 1}
                </div>
                <div
                  className="grid flex-1 gap-px"
                  style={{ gridTemplateColumns: `repeat(${cols}, minmax(${cellMinRem}, 1fr))` }}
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
                    const isInAoe = aoeCellSet.has(k);
                    const isInPath = pathCellSet.has(k);

                    const hideFromPlayer = hideDmSecrets && fogged;
                    const bloodied = occupant ? isBloodied(occupant.hpCurrent, occupant.hpMax) : false;

                    const ariaParts = [`Casilla ${columnLabel(x)}${y + 1}`];
                    if (hideFromPlayer) {
                      ariaParts.push('oculta por niebla');
                    } else {
                      if (topTerrain) {
                        ariaParts.push(
                          topTerrain.name.trim() || TERRAIN_KIND_LABELS[topTerrain.kind],
                        );
                      }
                      if (occupant) {
                        ariaParts.push(
                          `${occupant.name} (${occupant.hpCurrent}/${occupant.hpMax} PG${
                            bloodied ? ', maltrecho' : ''
                          })`,
                        );
                      }
                      if (fogged) ariaParts.push('cubierta con niebla (visible para DM)');
                    }

                    const hasVisibleInterior = Boolean(
                      topTerrain?.hasInterior &&
                        topTerrain.linkedEncounterId &&
                        availableInteriorIds?.has(topTerrain.linkedEncounterId),
                    );
                    const isTerrainAnchor =
                      topTerrain !== undefined && x === topTerrain.x && y === topTerrain.y;
                    const showTerrainLabel = Boolean(
                      topTerrain &&
                        (topTerrain.name.trim().length > 0 ||
                          topTerrain.kind === 'hazard' ||
                          topTerrain.kind === 'object' ||
                          (Boolean(topTerrain.icon && topTerrain.icon !== 'none') &&
                            isTerrainAnchor) ||
                          (hasVisibleInterior && isTerrainAnchor)),
                    );

                    const terrainColorHex = topTerrain
                      ? (topTerrain.customColor ?? DEFAULT_TERRAIN_TONE_HEX[topTerrain.colorTone])
                      : null;
                    const terrainStyle =
                      !hideFromPlayer && topTerrain && terrainColorHex
                        ? getTerrainTextureStyle(terrainColorHex, topTerrain.texture ?? 'solid')
                        : undefined;

                    const combatantBg = occupant
                      ? (occupant.tokenColor ?? getDefaultCombatantColor(occupant.kind))
                      : null;
                    const combatantFg = combatantBg ? getContrastTextColor(combatantBg) : '#ffffff';
                    const showPcIcon =
                      occupant?.kind === 'pc' &&
                      Boolean(occupant.tokenIcon && occupant.tokenIcon !== 'initials');

                    return (
                      <button
                        key={k}
                        type="button"
                        role="gridcell"
                        data-grid-coord={`${x},${y}`}
                        tabIndex={focusedCell.x === x && focusedCell.y === y ? 0 : -1}
                        aria-label={ariaParts.join(', ')}
                        aria-selected={isSelectedComb || isSelectedTer}
                        style={terrainStyle}
                        onPointerDown={(e) => handlePointerDown(e, x, y)}
                        onPointerEnter={() => {
                          handlePointerEnter(x, y);
                          setHoveredCell({ x, y });
                        }}
                        onDragOver={(e) => {
                          if (canEdit && activeTool === 'select' && draggedCombatantId) {
                            e.preventDefault();
                            setHoveredCell({ x, y });
                          }
                        }}
                        onDrop={(e) => {
                          if (!canEdit || activeTool !== 'select' || !draggedCombatantId) return;
                          e.preventDefault();
                          const dragged = encounter.combatants.find((c) => c.id === draggedCombatantId);
                          setDraggedCombatantId(null);
                          if (!dragged) return;
                          const move = traceMovementPath({
                            mover: dragged,
                            to: { x, y },
                            allCombatants: encounter.combatants,
                            cols,
                            rows,
                            cellSizeFt: encounter.cellSizeFt,
                            difficultSet: terrainMaps.difficultSet,
                            blockingSet: terrainMaps.blockingSet,
                          });
                          if (move.blocked) {
                            onNotify('No se puede soltar allí: obstáculo sólido o fuera del tablero.');
                            return;
                          }
                          onMoveCombatant(dragged.id, x, y);
                          onNotify(
                            `${dragged.name} → ${columnLabel(x)}${y + 1}: ${move.moveCostFt} pies${
                              move.opportunityAttackers.length > 0
                                ? ` · ¡Ataque de oportunidad de ${move.opportunityAttackers.join(', ')}!`
                                : ''
                            }`,
                          );
                        }}
                        onClick={() => {
                          if (activeTool !== 'fog_paint' && activeTool !== 'fog_reveal') {
                            handleCellAction(x, y);
                          }
                        }}
                        onDoubleClick={() => {
                          if (
                            activeTool === 'select' &&
                            !hideFromPlayer &&
                            hasVisibleInterior &&
                            topTerrain?.linkedEncounterId
                          ) {
                            onEnterInterior(topTerrain.linkedEncounterId);
                          }
                        }}
                        className={`relative flex aspect-square min-h-9 min-w-9 select-none items-center justify-center overflow-hidden rounded-[3px] border text-[10px] transition-colors focus-visible:z-20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold ${
                          hideFromPlayer
                            ? 'border-slate-800 bg-[#0b0d12] text-slate-700'
                            : topTerrain
                              ? topTerrain.isDifficultTerrain
                                ? 'border-dashed'
                                : topTerrain.kind === 'ground'
                                  ? 'border-white/10'
                                  : ''
                              : 'border-white/10 bg-transparent hover:bg-white/5'
                        } ${isSelectedTer ? 'ring-2 ring-inset ring-gold' : ''} ${
                          !hideFromPlayer && hasVisibleInterior && !isSelectedTer
                            ? 'ring-1 ring-inset ring-amber-300/70'
                            : ''
                        } ${
                          isMeasureEnd ? 'ring-2 ring-inset ring-cyan-400' : ''
                        } ${
                          isInPath ? 'ring-2 ring-inset ring-emerald/80' : ''
                        }`}
                      >
                        {!hideFromPlayer && isInAoe ? (
                          <span
                            aria-hidden="true"
                            style={{ backgroundColor: aoeColor }}
                            className="pointer-events-none absolute inset-0 z-10 opacity-45 ring-1 ring-inset ring-white/60"
                          />
                        ) : null}
                        {/* Icono o etiqueta sutil solo si tiene nombre, es objeto/peligro, tiene icono o tiene interior */}
                        {!hideFromPlayer && topTerrain && !occupant && showTerrainLabel ? (
                          <span className="flex flex-col items-center justify-center rounded bg-black/45 px-0.5 py-0.5 text-center leading-none">
                            {hasVisibleInterior && isTerrainAnchor ? (
                              <DoorOpen className="h-3.5 w-3.5 text-amber-200" aria-hidden="true" />
                            ) : topTerrain.icon && topTerrain.icon !== 'none' && isTerrainAnchor ? (
                              <TerrainElementIconGlyph
                                icon={topTerrain.icon}
                                className="h-3.5 w-3.5 text-white"
                              />
                            ) : topTerrain.kind === 'hazard' ? (
                              <Flame className="h-3.5 w-3.5 text-amber-200" aria-hidden="true" />
                            ) : topTerrain.kind === 'object' ? (
                              <Info className="h-3 w-3 text-white/90" aria-hidden="true" />
                            ) : null}
                            {topTerrain.name.trim().length > 0 ? (
                              <span className="line-clamp-2 text-[8px] font-semibold text-white">
                                {topTerrain.name.slice(0, 8)}
                              </span>
                            ) : null}
                          </span>
                        ) : null}
                        {!hideFromPlayer &&
                        topTerrain &&
                        !occupant &&
                        topTerrain.cover !== 'none' &&
                        topTerrain.kind !== 'ground' ? (
                          <span className="absolute right-0.5 top-0 rounded bg-black/60 px-0.5 font-mono text-[8px] font-bold text-gold">
                            {topTerrain.cover === 'half'
                              ? '+2'
                              : topTerrain.cover === 'three_quarters'
                                ? '+5'
                                : 'T'}
                          </span>
                        ) : null}

                        {/* Marcador fantasma de oleada futura (solo DM) */}
                        {!hideFromPlayer && waveBadge && !occupant ? (
                          <span className="absolute bottom-0 left-0.5 rounded bg-arcane/80 px-1 font-mono text-[8px] font-bold text-white">
                            {waveBadge}
                          </span>
                        ) : null}

                        {/* Token de combatiente */}
                        {!hideFromPlayer && occupant && combatantBg ? (
                          <span
                            draggable={canEdit && activeTool === 'select' && isAnchor}
                            onDragStart={(e) => {
                              if (!canEdit || activeTool !== 'select') return;
                              e.dataTransfer.setData('text/plain', occupant.id);
                              setDraggedCombatantId(occupant.id);
                              onSelectCombatant(occupant.id);
                            }}
                            onDragEnd={() => setDraggedCombatantId(null)}
                            style={{
                              backgroundColor: combatantBg,
                              color: combatantFg,
                              borderColor:
                                bloodied && occupant.hpCurrent > 0 ? '#fcd34d' : combatantFg,
                            }}
                            className={`relative z-10 flex h-[86%] w-[86%] flex-col items-center justify-center overflow-hidden rounded-full border-2 font-bold leading-none ${
                              canEdit && activeTool === 'select' ? 'cursor-grab active:cursor-grabbing' : ''
                            } ${
                              isActiveTurn ? 'ring-2 ring-gold ring-offset-1 ring-offset-canvas' : ''
                            } ${isSelectedComb ? 'scale-105 ring-2 ring-white' : ''} ${
                              occupant.hpCurrent === 0 ? 'opacity-45 grayscale' : ''
                            }`}
                          >
                            {isAnchor && occupant.avatarDataUrl ? (
                              <img
                                src={occupant.avatarDataUrl}
                                alt={occupant.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <>
                                {isAnchor ? (
                                  showPcIcon && occupant.tokenIcon ? (
                                    <PcTokenIconGlyph icon={occupant.tokenIcon} className="h-3.5 w-3.5" />
                                  ) : (
                                    <span className="text-[10px]">
                                      {occupant.name.slice(0, 2).toUpperCase()}
                                    </span>
                                  )
                                ) : (
                                  <span className="text-[10px]">·</span>
                                )}
                                {isAnchor ? (
                                  <span className="mt-0.5 h-1 w-5 overflow-hidden rounded-sm bg-black/50">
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
                              </>
                            )}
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
        <article className="space-y-2 rounded-sm border border-gold/40 bg-elevated/70 p-3.5 text-xs">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="flex flex-wrap items-center gap-2 text-sm font-bold text-text-primary">
                <span>{selectedTerrain.name.trim() || TERRAIN_KIND_LABELS[selectedTerrain.kind]}</span>
                <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${TONE_BADGE_CLASSES[selectedTerrain.colorTone]}`}>
                  {TERRAIN_KIND_LABELS[selectedTerrain.kind]} · {TERRAIN_SHAPE_LABELS[selectedTerrain.shape]} · {TERRAIN_TEXTURE_LABELS[selectedTerrain.texture ?? 'solid']}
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
            <div className="flex flex-wrap items-center gap-1.5">
              {selectedTerrain.hasInterior &&
              selectedTerrain.linkedEncounterId &&
              availableInteriorIds?.has(selectedTerrain.linkedEncounterId) ? (
                <button
                  type="button"
                  onClick={() => {
                    if (selectedTerrain.linkedEncounterId) {
                      onEnterInterior(selectedTerrain.linkedEncounterId);
                    }
                  }}
                  className="inline-flex min-h-7 items-center gap-1 rounded-sm bg-gold px-2.5 text-[11px] font-semibold text-white hover:opacity-90"
                >
                  <DoorOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  Entrar al interior
                </button>
              ) : canEdit && selectedTerrain.kind !== 'ground' ? (
                <button
                  type="button"
                  onClick={() => onCreateInteriorForTerrain(selectedTerrain.id)}
                  className="inline-flex min-h-7 items-center gap-1 rounded-sm border border-gold/50 bg-gold/15 px-2.5 text-[11px] font-semibold text-gold hover:bg-gold/25"
                >
                  <DoorOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  Crear mapa interior
                </button>
              ) : null}
              {canEdit ? (
                <>
                  <button
                    type="button"
                    onClick={() => onToggleTerrainVisibility(selectedTerrain.id)}
                    className={`inline-flex min-h-7 items-center gap-1 rounded-sm px-2 text-[11px] font-medium ${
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
                    aria-label={`Eliminar ${selectedTerrain.name || TERRAIN_KIND_LABELS[selectedTerrain.kind]}`}
                    onClick={() => {
                      onDeleteTerrain(selectedTerrain.id);
                      onSelectTerrain(null);
                    }}
                    className="rounded p-1 text-text-muted hover:text-crimson"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </>
              ) : null}
            </div>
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
                className="w-full rounded-sm border border-subtle bg-canvas p-2 text-xs"
              />
              <label htmlFor="edit-ter-dm" className="block text-[11px] font-medium text-crimson">
                Notas secretas DM (opcional)
              </label>
              <textarea
                id="edit-ter-dm"
                rows={2}
                value={editDmNotesDraft}
                onChange={(e) => setEditDmNotesDraft(e.target.value)}
                className="w-full rounded-sm border border-crimson/40 bg-canvas p-2 text-xs"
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
                className="min-h-8 rounded-sm bg-gold px-3 text-xs font-semibold text-white"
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
                <p className="rounded-sm border border-crimson/35 bg-crimson/10 p-2 text-crimson">
                  <strong>Nota DM:</strong> {selectedTerrain.dmNotes}
                </p>
              ) : null}
              {canEdit ? (
                <div className="space-y-2 border-t border-subtle pt-2">
                  <ColorSwatchPicker
                    id={`inspect-ter-color-${selectedTerrain.id}`}
                    label="Color del elemento"
                    value={
                      selectedTerrain.customColor ??
                      DEFAULT_TERRAIN_TONE_HEX[selectedTerrain.colorTone]
                    }
                    onChange={(hex) =>
                      onUpdateTerrainAppearance(selectedTerrain.id, { customColor: hex })
                    }
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor={`inspect-ter-tex-${selectedTerrain.id}`}
                        className="mb-1 block text-[11px] font-medium text-text-muted"
                      >
                        Textura
                      </label>
                      <select
                        id={`inspect-ter-tex-${selectedTerrain.id}`}
                        value={selectedTerrain.texture ?? 'solid'}
                        onChange={(e) =>
                          onUpdateTerrainAppearance(selectedTerrain.id, {
                            texture: e.target.value as TerrainTexture,
                          })
                        }
                        className="min-h-8 w-full rounded-sm border border-subtle bg-canvas px-2 text-xs"
                      >
                        {TERRAIN_TEXTURE_KEYS.map((tex) => (
                          <option key={tex} value={tex}>
                            {TERRAIN_TEXTURE_LABELS[tex]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor={`inspect-ter-icon-${selectedTerrain.id}`}
                        className="mb-1 block text-[11px] font-medium text-text-muted"
                      >
                        Icono
                      </label>
                      <select
                        id={`inspect-ter-icon-${selectedTerrain.id}`}
                        value={selectedTerrain.icon ?? 'none'}
                        onChange={(e) => {
                          const nextIcon = e.target.value as TerrainElementIcon;
                          onUpdateTerrainAppearance(selectedTerrain.id, {
                            icon: nextIcon === 'none' ? undefined : nextIcon,
                          });
                        }}
                        className="min-h-8 w-full rounded-sm border border-subtle bg-canvas px-2 text-xs"
                      >
                        {TERRAIN_ICON_KEYS.map((ic) => (
                          <option key={ic} value={ic}>
                            {TERRAIN_ELEMENT_ICON_LABELS[ic]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </article>
      ) : null}
    </div>
  );
}
