import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Box,
  Copy,
  Dices,
  DoorOpen,
  Download,
  Eye,
  EyeOff,
  Heart,
  Image as ImageIcon,
  Layers,
  Lock,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  ScrollText,
  Search,
  Shield,
  Swords,
  Trash2,
  Undo2,
  Upload,
  Users,
} from './icons.tsx';
import {
  type CharacterDoc,
  type CombatantAttack,
  type Condition,
  type CoverLevel,
  type CreatureGridSize,
  type DiceRollDoc,
  type EncounterCombatant,
  type EncounterDoc,
  type EncounterTerrainItem,
  type EncounterWave,
  type EncounterWaveMonster,
  type InitiativeRollMode,
  type MapTheme,
  type PcTokenIcon,
  type TerrainColorTone,
  type TerrainDirection,
  type TerrainElementIcon,
  type TerrainKind,
  type TerrainShape,
  type TerrainTexture,
  type Visibility,
  CONDITION_LABELS,
  COVER_AC_BONUS,
  COVER_LEVEL_LABELS,
  CREATURE_GRID_SIZE_LABELS,
  GRID_CELLS_BY_SIZE,
  MAP_THEME_LABELS,
  PC_TOKEN_ICON_LABELS,
  TERRAIN_DIRECTION_LABELS,
  TERRAIN_ELEMENT_ICON_LABELS,
  TERRAIN_KIND_LABELS,
  TERRAIN_SHAPE_LABELS,
  TERRAIN_TEXTURE_LABELS,
  formatModifier,
} from '../domain/schemas.ts';
import {
  type InteriorElementPreset,
  ColorSwatchPicker,
  DEFAULT_TERRAIN_TONE_HEX,
  INTERIOR_ELEMENT_PRESETS,
  PcTokenIconGlyph,
  TerrainElementIconGlyph,
  getContrastTextColor,
  getDefaultCombatantColor,
  getTerrainTextureStyle,
} from './combatVisuals.tsx';
import { cellKey, columnLabel, findNearestFreeCell, getCombatantOccupiedCells, getTerrainOccupiedCells, isBloodied, isEntityHiddenByFog } from '../domain/tacticalGrid.ts';
import {
  MONSTERS_2024_COMPENDIUM,
  evaluateEncounterDifficulty2024,
  type MonsterTemplate,
} from '../data/monsters2024.ts';
import {
  type InitiativeStrategy,
  advanceEncounterTurn,
  applyCombatantHpDelta,
  createEncounter,
  createEncounterFloor,
  createId,
  createInteriorEncounter,
  db,
  deleteEncounter,
  deployEncounterWave,
  duplicateEncounter,
  exportCombatLogToSession,
  importPartyToEncounter,
  rollCombatDice,
  startEncounterCombat,
  syncEncounterPcsToCharacters,
  updateEncounter,
} from '../db/database.ts';
import {
  buildExportFilename,
  downloadJsonFile,
  exportGranularBundle,
  importPortableBundle,
  parseAndValidateBundle,
} from '../sync/jsonSyncEngine.ts';
import { resizeImageFileToDataUrl } from '../utils/imageUtils.ts';
import { TacticalBattleGrid, type GridTool } from './TacticalBattleGrid.tsx';

interface CombatViewProps {
  campaignId: string;
  encounters: EncounterDoc[];
  characters: CharacterDoc[];
  diceLogs: DiceRollDoc[];
  isDm: boolean;
  hideDmSecrets: boolean;
  onNotify: (msg: string) => void;
}

type SideTab = 'initiative' | 'waves' | 'terrain' | 'dice' | 'log';

const CONDITION_KEYS = Object.keys(CONDITION_LABELS) as Condition[];
const QUICK_CONDITIONS: Condition[] = [
  'poisoned',
  'stunned',
  'prone',
  'restrained',
  'frightened',
  'invisible',
  'paralyzed',
  'charmed',
];

const STATUS_LABELS: Readonly<Record<EncounterDoc['status'], string>> = {
  draft: 'Preparado',
  active: 'En combate',
  resolved: 'Resuelto',
};

const PC_ICON_KEYS = Object.keys(PC_TOKEN_ICON_LABELS) as PcTokenIcon[];
const TERRAIN_TEXTURE_KEYS = Object.keys(TERRAIN_TEXTURE_LABELS) as TerrainTexture[];
const TERRAIN_ICON_KEYS = Object.keys(TERRAIN_ELEMENT_ICON_LABELS) as TerrainElementIcon[];
const TERRAIN_KIND_ORDER: TerrainKind[] = [
  'ground',
  'building',
  'obstacle',
  'object',
  'difficult_terrain',
  'hazard',
];

export function CombatView({
  campaignId,
  encounters,
  characters,
  diceLogs,
  isDm,
  hideDmSecrets,
  onNotify,
}: CombatViewProps) {
  const canEdit = isDm && !hideDmSecrets;

  const visibleEncounters = useMemo(
    () =>
      encounters
        .filter((e) => !hideDmSecrets || e.visibility === 'public')
        .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [encounters, hideDmSecrets],
  );

  const [selectedEncId, setSelectedEncId] = useState<string | null>(null);
  const activeEncounter =
    visibleEncounters.find((e) => e.id === selectedEncId) ?? visibleEncounters[0] ?? null;

  const [showNewForm, setShowNewForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSummary, setNewSummary] = useState('');
  const [newCols, setNewCols] = useState(16);
  const [newRows, setNewRows] = useState(12);
  const [newTheme, setNewTheme] = useState<MapTheme>('dungeon');
  const [newFog, setNewFog] = useState(false);
  const [newVis, setNewVis] = useState<Visibility>('public');

  const [activeTool, setActiveTool] = useState<GridTool>('select');
  const [fogBrushSize, setFogBrushSize] = useState<1 | 3 | 5>(3);
  const [selectedCombatantId, setSelectedCombatantId] = useState<string | null>(null);
  const [selectedTerrainId, setSelectedTerrainId] = useState<string | null>(null);
  const [sideTab, setSideTab] = useState<SideTab>('initiative');
  const [initStrategy, setInitStrategy] = useState<InitiativeStrategy>('grouped');

  // Estado de ajuste rápido de PG y alerta de Concentración
  const [hpInput, setHpInput] = useState<number>(5);
  const [concAlert, setConcAlert] = useState<{ name: string; dc: number } | null>(null);

  // Estado de pestaña Monstruos y Oleadas
  const [monsterQuery, setMonsterQuery] = useState('');
  const [monsterQty, setMonsterQty] = useState(1);
  const [monsterTokenColor, setMonsterTokenColor] = useState('#ef4444');
  const [pendingMonster, setPendingMonster] = useState<{
    template: MonsterTemplate;
    quantity: number;
    tokenColor: string;
  } | null>(null);
  const [spawnTarget, setSpawnTarget] = useState<string>('board'); // 'board' | waveId
  const [newWaveName, setNewWaveName] = useState('');
  const [newWaveTrigger, setNewWaveTrigger] = useState('');

  const [customMonName, setCustomMonName] = useState('');
  const [customMonHp, setCustomMonHp] = useState(20);
  const [customMonAc, setCustomMonAc] = useState(13);
  const [customMonInit, setCustomMonInit] = useState(1);
  const [customMonSize, setCustomMonSize] = useState<CreatureGridSize>('Medium');
  const [customMonXp, setCustomMonXp] = useState(100);
  const [customMonAtkName, setCustomMonAtkName] = useState('Golpe');
  const [customMonAtkBonus, setCustomMonAtkBonus] = useState(4);
  const [customMonAtkDmg, setCustomMonAtkDmg] = useState('1d6');

  // Estado de pestaña Terreno y Formas
  const [terName, setTerName] = useState('');
  const [terKind, setTerKind] = useState<TerrainKind>('ground');
  const [terShape, setTerShape] = useState<TerrainShape>('single');
  const [terWidth, setTerWidth] = useState(2);
  const [terHeight, setTerHeight] = useState(2);
  const [terRadius, setTerRadius] = useState(2);
  const [terLength, setTerLength] = useState(4);
  const [terDirection, setTerDirection] = useState<TerrainDirection>('east');
  const [terCover, setTerCover] = useState<CoverLevel>('none');
  const [terBlocks, setTerBlocks] = useState(false);
  const [terDifficult, setTerDifficult] = useState(false);
  const [terTone, setTerTone] = useState<TerrainColorTone>('nature');
  const [terCustomColor, setTerCustomColor] = useState<string>('#15803d');
  const [terTexture, setTerTexture] = useState<TerrainTexture>('grass');
  const [terIcon, setTerIcon] = useState<TerrainElementIcon>('none');
  const [terHasInterior, setTerHasInterior] = useState(false);
  const [terInteriorCols, setTerInteriorCols] = useState(10);
  const [terInteriorRows, setTerInteriorRows] = useState(8);
  const [terDesc, setTerDesc] = useState('');
  const [terDmNotes, setTerDmNotes] = useState('');
  const [terVis, setTerVis] = useState<Visibility>('public');

  // Historial Deshacer/Rehacer, duración de condiciones, plantas y fondo battlemap
  const [undoStack, setUndoStack] = useState<EncounterDoc[]>([]);
  const [redoStack, setRedoStack] = useState<EncounterDoc[]>([]);
  const [condDurationInput, setCondDurationInput] = useState<number>(0);
  const [newFloorLabel, setNewFloorLabel] = useState<string>('');
  const bgFileInputRef = useRef<HTMLInputElement>(null);
  const prefabFileInputRef = useRef<HTMLInputElement>(null);

  const pushUndoSnapshot = useCallback((snapshot: EncounterDoc) => {
    setUndoStack((prev) => [...prev.slice(-24), structuredClone(snapshot)]);
    setRedoStack([]);
  }, []);

  const updateEncounterWithUndo = useCallback(
    async (
      enc: EncounterDoc,
      patch: Partial<Omit<EncounterDoc, 'id' | 'campaignId' | 'updatedAt'>>,
    ) => {
      pushUndoSnapshot(enc);
      await updateEncounter(db, enc.id, patch);
    },
    [pushUndoSnapshot],
  );

  const handleUndo = useCallback(async () => {
    if (!activeEncounter || undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((stack) => stack.slice(0, -1));
    setRedoStack((stack) => [...stack.slice(-24), structuredClone(activeEncounter)]);
    await db.encounters.put({ ...prev, updatedAt: new Date().toISOString() });
    onNotify('Cambio deshecho.');
  }, [activeEncounter, undoStack, onNotify]);

  const handleRedo = useCallback(async () => {
    if (!activeEncounter || redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((stack) => stack.slice(0, -1));
    setUndoStack((stack) => [...stack.slice(-24), structuredClone(activeEncounter)]);
    await db.encounters.put({ ...next, updatedAt: new Date().toISOString() });
    onNotify('Cambio rehecho.');
  }, [activeEncounter, redoStack, onNotify]);

  // Atajos de teclado seguros para el DM (ignoran inputs, textareas y selects)
  useEffect(() => {
    if (!canEdit || !activeEncounter) return;
    const onKeyDown = (event: KeyboardEvent) => {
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
      if (event.altKey && event.key.toLowerCase() === 'n') {
        event.preventDefault();
        void advanceEncounterTurn(db, activeEncounter.id, 1);
      } else if (event.altKey && event.key.toLowerCase() === 'p') {
        event.preventDefault();
        void advanceEncounterTurn(db, activeEncounter.id, -1);
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !event.shiftKey) {
        if (undoStack.length > 0) {
          event.preventDefault();
          void handleUndo();
        }
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        if (redoStack.length > 0) {
          event.preventDefault();
          void handleRedo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canEdit, activeEncounter, undoStack.length, redoStack.length, handleUndo, handleRedo]);

  const handleSelectTerrainKind = (nextKind: TerrainKind) => {
    setTerKind(nextKind);
    if (nextKind === 'ground') {
      setTerBlocks(false);
      setTerDifficult(false);
      setTerCover('none');
      setTerTone('nature');
      setTerCustomColor('#15803d');
      setTerTexture('grass');
      setTerIcon('none');
      setTerHasInterior(false);
    } else if (nextKind === 'building') {
      setTerBlocks(true);
      setTerDifficult(false);
      setTerCover('total');
      setTerShape('rect');
      setTerWidth(4);
      setTerHeight(3);
      setTerTone('wood');
      setTerCustomColor('#9a3412');
      setTerTexture('roof_tile');
      setTerIcon('none');
    } else if (nextKind === 'obstacle') {
      setTerBlocks(true);
      setTerDifficult(false);
      setTerCover('half');
      setTerTone('stone');
      setTerCustomColor(DEFAULT_TERRAIN_TONE_HEX.stone);
      setTerTexture('stone');
      setTerHasInterior(false);
    } else if (nextKind === 'difficult_terrain') {
      setTerBlocks(false);
      setTerDifficult(true);
      setTerCover('none');
      setTerHasInterior(false);
    } else {
      setTerBlocks(false);
      setTerHasInterior(false);
    }
  };

  const handleChangeTool = (nextTool: GridTool) => {
    setActiveTool(nextTool);
    if (nextTool !== 'place_monster') {
      setPendingMonster(null);
    }
    if (nextTool !== 'select') {
      setSelectedCombatantId(null);
      setSelectedTerrainId(null);
    }
  };

  const handleChangeSideTab = (tab: SideTab) => {
    setSideTab(tab);
    if (tab === 'terrain' && canEdit) {
      handleChangeTool('place_terrain');
    } else {
      handleChangeTool('select');
    }
  };

  // Estado de pestaña Dados
  const [diceExpr, setDiceExpr] = useState('1d20+5');
  const [diceLabel, setDiceLabel] = useState('Tirada libre');
  const [diceMode, setDiceMode] = useState<InitiativeRollMode>('normal');
  const [diceSecret, setDiceSecret] = useState(false);

  const filteredMonsters = useMemo(() => {
    const q = monsterQuery.trim().toLowerCase();
    if (!q) return MONSTERS_2024_COMPENDIUM;
    return MONSTERS_2024_COMPENDIUM.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.creatureTypeLabel.toLowerCase().includes(q) ||
        m.challengeRating.toLowerCase().includes(q),
    );
  }, [monsterQuery]);

  const fogSet = useMemo(
    () => new Set(activeEncounter?.fogCells ?? []),
    [activeEncounter?.fogCells],
  );

  const visibleCombatants = useMemo(() => {
    if (!activeEncounter) return [];
    return activeEncounter.combatants.filter((c) => {
      if (!hideDmSecrets) return true;
      if (c.visibility !== 'public') return false;
      const cells = getCombatantOccupiedCells(c);
      return !isEntityHiddenByFog(cells, activeEncounter.fogEnabled, fogSet);
    });
  }, [activeEncounter, hideDmSecrets, fogSet]);

  const difficultyEval = useMemo(() => {
    if (!activeEncounter) return null;
    const partyLevels = characters
      .filter((ch) => ch.kind === 'pc')
      .map((ch) => ch.level);
    const activeXp = activeEncounter.combatants
      .filter((c) => c.kind === 'monster')
      .reduce((sum, c) => sum + (c.xpValue ?? 0), 0);
    const waveXp = activeEncounter.waves
      .filter((w) => !w.deployed)
      .reduce(
        (sum, w) =>
          sum + w.monsters.reduce((ws, m) => ws + (m.xpValue ?? 0) * m.quantity, 0),
        0,
      );
    return {
      active: evaluateEncounterDifficulty2024(partyLevels, activeXp),
      totalWithWaves: evaluateEncounterDifficulty2024(partyLevels, activeXp + waveXp),
      waveXp,
    };
  }, [activeEncounter, characters]);

  const visibleDiceLogs = useMemo(
    () =>
      diceLogs
        .filter((r) => !hideDmSecrets || !r.isSecretDmRoll)
        .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 30),
    [diceLogs, hideDmSecrets],
  );

  const handleCreateEncounter = async (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const created = await createEncounter(db, {
      campaignId,
      name: newName,
      summary: newSummary,
      gridCols: newCols,
      gridRows: newRows,
      mapTheme: newTheme,
      fogEnabled: newFog,
      visibility: newVis,
    });
    setSelectedEncId(created.id);
    setNewName('');
    setNewSummary('');
    setShowNewForm(false);
    onNotify(`Combate "${created.name}" creado y listo para preparar.`);
  };

  const handleMoveCombatant = async (combatantId: string, x: number, y: number) => {
    if (!activeEncounter) return;
    const nextCombatants = activeEncounter.combatants.map((c) =>
      c.id === combatantId ? { ...c, gridX: x, gridY: y } : c,
    );
    await updateEncounter(db, activeEncounter.id, { combatants: nextCombatants });
  };

  const handlePlaceTerrainAt = async (x: number, y: number) => {
    if (!activeEncounter || !canEdit) return;
    let endX: number | undefined;
    let endY: number | undefined;
    if (terShape === 'line') {
      if (terDirection === 'east') {
        endX = Math.min(activeEncounter.gridCols - 1, x + terLength - 1);
        endY = y;
      } else if (terDirection === 'west') {
        endX = Math.max(0, x - terLength + 1);
        endY = y;
      } else if (terDirection === 'south') {
        endX = x;
        endY = Math.min(activeEncounter.gridRows - 1, y + terLength - 1);
      } else {
        endX = x;
        endY = Math.max(0, y - terLength + 1);
      }
    }

    const newItem: EncounterTerrainItem = {
      id: createId('ter'),
      name: terName.trim(),
      kind: terKind,
      shape: terShape,
      x,
      y,
      width: Math.max(1, terWidth),
      height: Math.max(1, terHeight),
      radius: Math.max(1, terRadius),
      endX,
      endY,
      length: Math.max(1, terLength),
      direction: terDirection,
      description: terDesc.trim(),
      dmNotes: terDmNotes.trim() || undefined,
      cover: terCover,
      blocksMovement: terBlocks,
      isDifficultTerrain: terDifficult,
      colorTone: terTone,
      customColor: terCustomColor,
      texture: terTexture,
      ...(terIcon !== 'none' ? { icon: terIcon } : {}),
      hasInterior: false,
      visibility: terVis,
    };

    await updateEncounter(db, activeEncounter.id, {
      terrain: [...activeEncounter.terrain, newItem],
    });
    setSelectedTerrainId(newItem.id);

    if (terHasInterior && terKind !== 'ground') {
      const created = await createInteriorEncounter(db, {
        parentEncounterId: activeEncounter.id,
        terrainId: newItem.id,
        gridCols: terInteriorCols,
        gridRows: terInteriorRows,
        mapTheme: 'tavern',
      });
      if (created) {
        onNotify(
          `${newItem.name || TERRAIN_KIND_LABELS[terKind]} colocado en ${columnLabel(x)}${y + 1} con mapa interior "${created.interior.name}" (${created.interior.gridCols}×${created.interior.gridRows}).`,
        );
        return;
      }
    }

    const label = newItem.name || TERRAIN_KIND_LABELS[newItem.kind];
    onNotify(`${label} colocado en ${columnLabel(x)}${y + 1}.`);
  };

  const handleCreateInteriorForTerrain = async (terrainId: string) => {
    if (!activeEncounter || !canEdit) return;
    const created = await createInteriorEncounter(db, {
      parentEncounterId: activeEncounter.id,
      terrainId,
      gridCols: terInteriorCols,
      gridRows: terInteriorRows,
      mapTheme: 'tavern',
    });
    if (created) {
      setSelectedEncId(created.interior.id);
      handleChangeTool('select');
      onNotify(
        `Mapa interior "${created.interior.name}" creado (${created.interior.gridCols}×${created.interior.gridRows}).`,
      );
    }
  };

  const applyInteriorPreset = (preset: InteriorElementPreset) => {
    setTerName(preset.defaultName);
    setTerKind(preset.kind);
    setTerShape(preset.shape);
    setTerWidth(preset.width);
    setTerHeight(preset.height);
    setTerLength(preset.length);
    setTerCover(preset.cover);
    setTerBlocks(preset.blocksMovement);
    setTerDifficult(preset.isDifficultTerrain);
    setTerTone(preset.colorTone);
    setTerCustomColor(preset.customColor);
    setTerTexture(preset.texture);
    setTerIcon(preset.icon);
    setTerDesc(preset.description);
    setTerHasInterior(false);
    handleChangeTool('place_terrain');
    onNotify(`Elemento "${preset.label}" listo — pulsa una casilla del mapa para colocarlo.`);
  };

  const fillInteriorBaseFloor = async (floorKind: 'wood' | 'stone') => {
    if (!activeEncounter || !canEdit) return;
    const isWood = floorKind === 'wood';
    const floorItem: EncounterTerrainItem = {
      id: createId('ter'),
      name: '',
      kind: 'ground',
      shape: 'rect',
      x: 0,
      y: 0,
      width: activeEncounter.gridCols,
      height: activeEncounter.gridRows,
      radius: 1,
      length: 1,
      direction: 'east',
      description: '',
      cover: 'none',
      blocksMovement: false,
      isDifficultTerrain: false,
      colorTone: isWood ? 'wood' : 'stone',
      customColor: isWood ? '#78350f' : '#475569',
      texture: isWood ? 'wood_floor' : 'stone',
      hasInterior: false,
      visibility: 'public',
    };
    await updateEncounter(db, activeEncounter.id, {
      terrain: [floorItem, ...activeEncounter.terrain],
    });
    onNotify(
      `Suelo base de ${isWood ? 'madera' : 'piedra'} aplicado (${activeEncounter.gridCols}×${activeEncounter.gridRows}).`,
    );
  };

  const spawnMonstersAt = async (
    tpl: MonsterTemplate,
    qtyInput: number,
    tokenColor: string,
    preferredX?: number,
    preferredY?: number,
  ) => {
    if (!activeEncounter || !canEdit) return;
    const qty = Math.max(1, Math.min(10, qtyInput));
    const attacks: CombatantAttack[] = tpl.attacks.map((a) => ({
      ...a,
      id: createId('atk'),
    }));

    const occupied = new Set<string>();
    for (const t of activeEncounter.terrain) {
      if (!t.blocksMovement) continue;
      for (const p of getTerrainOccupiedCells(t, activeEncounter.gridCols, activeEncounter.gridRows)) {
        occupied.add(cellKey(p.x, p.y));
      }
    }
    for (const c of activeEncounter.combatants) {
      for (const p of getCombatantOccupiedCells(c)) {
        occupied.add(cellKey(p.x, p.y));
      }
    }

    const footprint = GRID_CELLS_BY_SIZE[tpl.size];
    const additions: EncounterCombatant[] = [];
    const baseX = preferredX ?? Math.max(1, activeEncounter.gridCols - footprint - 2);
    const baseY = preferredY ?? 1;

    for (let i = 0; i < qty; i += 1) {
      const pos = findNearestFreeCell({
        preferredX: baseX,
        preferredY: Math.min(activeEncounter.gridRows - footprint, baseY + i * footprint),
        footprint,
        cols: activeEncounter.gridCols,
        rows: activeEncounter.gridRows,
        blockedOrOccupied: occupied,
      });
      for (let dy = 0; dy < footprint; dy += 1) {
        for (let dx = 0; dx < footprint; dx += 1) {
          occupied.add(cellKey(pos.x + dx, pos.y + dy));
        }
      }
      additions.push({
        id: createId('cmb'),
        name: qty > 1 ? `${tpl.name} #${i + 1}` : tpl.name,
        kind: 'monster',
        initiative: 0,
        hpCurrent: tpl.hpMax,
        hpMax: tpl.hpMax,
        hpTemp: 0,
        armorClass: tpl.armorClass,
        conditions: [],
        isConcentrating: false,
        visibility: 'public',
        monsterTemplateId: tpl.id,
        creatureTypeLabel: tpl.creatureTypeLabel,
        size: tpl.size,
        speedFt: tpl.speedFt,
        initiativeMod: tpl.initiativeMod,
        initiativeRollMode: 'normal',
        challengeRating: tpl.challengeRating,
        xpValue: tpl.xpValue,
        gridX: pos.x,
        gridY: pos.y,
        cover: 'none',
        tokenColor,
        attacks: structuredClone(attacks),
        dmNotes: tpl.notes,
      });
    }

    await updateEncounter(db, activeEncounter.id, {
      combatants: [...activeEncounter.combatants, ...additions],
    });
    const first = additions[0];
    onNotify(
      first && first.gridX !== undefined && first.gridY !== undefined
        ? `${qty}× ${tpl.name} colocado en ${columnLabel(first.gridX)}${first.gridY + 1}.`
        : `${qty}× ${tpl.name} añadido al mapa.`,
    );
  };

  const handlePlaceMonsterAt = async (x: number, y: number) => {
    if (!pendingMonster || !canEdit) return;
    await spawnMonstersAt(
      pendingMonster.template,
      pendingMonster.quantity,
      pendingMonster.tokenColor,
      x,
      y,
    );
    handleChangeTool('select');
  };

  const handleAddMonster = async (tpl: MonsterTemplate) => {
    if (!activeEncounter || !canEdit) return;
    const qty = Math.max(1, Math.min(10, monsterQty));
    const attacks: CombatantAttack[] = tpl.attacks.map((a) => ({
      ...a,
      id: createId('atk'),
    }));

    if (spawnTarget !== 'board') {
      const targetWave = activeEncounter.waves.find((w) => w.id === spawnTarget);
      if (!targetWave) return;
      const waveMon: EncounterWaveMonster = {
        id: createId('wm'),
        name: tpl.name,
        monsterTemplateId: tpl.id,
        creatureTypeLabel: tpl.creatureTypeLabel,
        size: tpl.size,
        hpMax: tpl.hpMax,
        armorClass: tpl.armorClass,
        speedFt: tpl.speedFt,
        initiativeMod: tpl.initiativeMod,
        challengeRating: tpl.challengeRating,
        xpValue: tpl.xpValue,
        quantity: qty,
        spawnX: Math.max(1, activeEncounter.gridCols - 3),
        spawnY: Math.min(activeEncounter.gridRows - 2, 2 + targetWave.monsters.length * 2),
        tokenColor: monsterTokenColor,
        visibility: 'public',
        attacks,
      };
      const nextWaves = activeEncounter.waves.map((w) =>
        w.id === spawnTarget ? { ...w, monsters: [...w.monsters, waveMon] } : w,
      );
      await updateEncounter(db, activeEncounter.id, { waves: nextWaves });
      handleChangeTool('select');
      onNotify(`${qty}× ${tpl.name} añadido a "${targetWave.name}".`);
      return;
    }

    handleChangeTool('select');
    await spawnMonstersAt(tpl, qty, monsterTokenColor);
  };

  const handleAddCustomMonster = async (e: FormEvent) => {
    e.preventDefault();
    if (!customMonName.trim() || !activeEncounter) return;
    const tpl: MonsterTemplate = {
      id: `custom_${Date.now()}`,
      name: customMonName.trim(),
      creatureTypeLabel: 'Personalizado',
      size: customMonSize,
      armorClass: customMonAc,
      hpMax: customMonHp,
      speedFt: 30,
      speedText: '30 pies',
      initiativeMod: customMonInit,
      challengeRating: '?',
      xpValue: customMonXp,
      attacks: [
        {
          name: customMonAtkName.trim() || 'Ataque',
          attackBonus: customMonAtkBonus,
          reachOrRange: '1,5 m',
          damageDice: customMonAtkDmg.trim() || '1d6',
          damageModifier: 2,
          damageType: 'cortante',
        },
      ],
    };
    await handleAddMonster(tpl);
    setCustomMonName('');
  };

  const handleCreateWave = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeEncounter || !newWaveName.trim()) return;
    const nextOrder =
      activeEncounter.waves.length > 0
        ? Math.max(...activeEncounter.waves.map((w) => w.order)) + 1
        : 2;
    const wave: EncounterWave = {
      id: createId('wave'),
      name: newWaveName.trim(),
      order: nextOrder,
      triggerNote: newWaveTrigger.trim(),
      deployed: false,
      monsters: [],
    };
    await updateEncounter(db, activeEncounter.id, {
      waves: [...activeEncounter.waves, wave],
    });
    setSpawnTarget(wave.id);
    setNewWaveName('');
    setNewWaveTrigger('');
    onNotify(`Oleada "${wave.name}" preparada.`);
  };

  const handleHpAction = async (
    combatant: EncounterCombatant,
    mode: 'damage' | 'heal' | 'temp',
  ) => {
    if (!activeEncounter) return;
    const res = await applyCombatantHpDelta(db, activeEncounter.id, combatant.id, hpInput, mode);
    if (res?.concentrationDc !== null && res?.concentrationDc !== undefined) {
      setConcAlert({ name: combatant.name, dc: res.concentrationDc });
      onNotify(
        `¡Concentración! ${combatant.name} debe superar salvación CON CD ${res.concentrationDc}.`,
      );
    }
  };

  const handleToggleCondition = async (combatant: EncounterCombatant, cond: Condition) => {
    if (!activeEncounter) return;
    const has = combatant.conditions.includes(cond);
    const nextConditions = has
      ? combatant.conditions.filter((c) => c !== cond)
      : [...combatant.conditions, cond];
    const nextDurations: Partial<Record<Condition, number>> = {
      ...(combatant.conditionDurations ?? {}),
    };
    if (has) {
      delete nextDurations[cond];
    } else if (condDurationInput > 0) {
      nextDurations[cond] = condDurationInput;
    }
    const nextCombatants = activeEncounter.combatants.map((c) =>
      c.id === combatant.id
        ? {
            ...c,
            conditions: nextConditions,
            conditionDurations:
              Object.keys(nextDurations).length > 0 ? nextDurations : undefined,
            isConcentrating: cond === 'concentrating' ? !has : c.isConcentrating,
          }
        : c,
    );
    await updateEncounter(db, activeEncounter.id, { combatants: nextCombatants });
  };

  const handleApplyAoeDamage = async (combatantIds: string[], damage: number) => {
    if (!activeEncounter || !canEdit) return;
    const concAlerts: string[] = [];
    for (const id of combatantIds) {
      const res = await applyCombatantHpDelta(db, activeEncounter.id, id, damage, 'damage');
      if (res?.concentrationDc !== null && res?.concentrationDc !== undefined) {
        const target = activeEncounter.combatants.find((c) => c.id === id);
        if (target) {
          concAlerts.push(`${target.name} (CD ${res.concentrationDc})`);
        }
      }
    }
    onNotify(
      `Daño AoE (-${damage} PG) aplicado a ${combatantIds.length} objetivo(s).${
        concAlerts.length > 0 ? ` Concentración: ${concAlerts.join(', ')}.` : ''
      }`,
    );
  };

  const handleUploadBackground = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeEncounter) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 1600, 0.78);
      await updateEncounterWithUndo(activeEncounter, {
        backgroundImageDataUrl: dataUrl,
        backgroundOpacity: activeEncounter.backgroundOpacity ?? 0.65,
      });
      onNotify('Imagen de fondo del mapa cargada en IndexedDB.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'No se pudo cargar la imagen.');
    }
  };

  const handleExportMapPrefab = async () => {
    if (!activeEncounter) return;
    const bundle = await exportGranularBundle(db, {
      entityType: 'map_prefab',
      entityId: activeEncounter.id,
    });
    const filename = buildExportFilename(activeEncounter.name, 'granular_export', 'prefab');
    downloadJsonFile(filename, bundle);
    onNotify(`Prefab exportado como "${filename}".`);
  };

  const handleImportMapPrefab = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const validation = parseAndValidateBundle(text);
      if (!validation.ok) {
        onNotify(validation.error);
        return;
      }
      const res = await importPortableBundle(db, validation.bundle, {
        targetCampaignId: campaignId,
      });
      onNotify(`Prefab/elemento importado: "${res.campaignTitle}".`);
    } catch {
      onNotify('Error al importar el prefab JSON.');
    }
  };

  const handleAttackRoll = async (
    combatant: EncounterCombatant,
    atk: CombatantAttack,
    kind: 'attack' | 'damage' | 'crit',
  ) => {
    if (kind === 'attack') {
      const expr =
        atk.attackBonus >= 0 ? `1d20+${atk.attackBonus}` : `1d20${atk.attackBonus}`;
      const roll = await rollCombatDice(db, {
        campaignId,
        label: `${combatant.name} · Ataque ${atk.name}`,
        expression: expr,
        mode: diceMode,
        isSecretDmRoll: canEdit && diceSecret,
      });
      onNotify(`${roll.label}: ${roll.total} ([${roll.rolls.join(', ')}] ${formatModifier(roll.modifier)})`);
      return;
    }

    const parts = [atk.damageDice];
    if (atk.extraDamageDice) parts.push(atk.extraDamageDice);
    const modSuffix =
      atk.damageModifier > 0
        ? `+${atk.damageModifier}`
        : atk.damageModifier < 0
          ? `${atk.damageModifier}`
          : '';
    const roll = await rollCombatDice(db, {
      campaignId,
      label: `${combatant.name} · Daño ${atk.name} (${atk.damageType}${
        atk.extraDamageType ? ` + ${atk.extraDamageType}` : ''
      })`,
      expression: `${parts.join('+')}${modSuffix}`,
      doubleDice: kind === 'crit',
      isSecretDmRoll: canEdit && diceSecret,
    });
    onNotify(`${roll.label}: ${roll.total}`);
  };

  const handleFreeDiceRoll = async (e: FormEvent) => {
    e.preventDefault();
    const roll = await rollCombatDice(db, {
      campaignId,
      label: diceLabel.trim() || 'Tirada de combate',
      expression: diceExpr,
      mode: diceMode,
      isSecretDmRoll: canEdit && diceSecret,
    });
    onNotify(`${roll.label}: ${roll.total} (${roll.expression})`);
  };

  const activeTurnCombatant = activeEncounter?.combatants[activeEncounter.turnIndex] ?? null;

  return (
    <div className="space-y-5">
      {/* Cabecera del módulo de combate y selector de combates preparados */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-text-primary">
            <Swords className="h-6 w-6 text-gold" aria-hidden="true" />
            Combate Táctico y Cuadrícula
          </h1>
          <p className="mt-1 text-sm text-text-muted">
            Prepara múltiples encuentros con oleadas, obstáculos con formas y descripciones, niebla de guerra y reglas D&amp;D 2024 (Sorpresa, Maltrecho, Cobertura y Concentración).
          </p>
        </div>
        {canEdit ? (
          <button
            type="button"
            onClick={() => setShowNewForm((prev) => !prev)}
            className="inline-flex min-h-10 items-center gap-2 rounded-sm bg-gold px-4 text-sm font-semibold text-white hover:opacity-90"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nuevo Combate
          </button>
        ) : null}
      </div>

      {/* Formulario nuevo combate */}
      {showNewForm && canEdit ? (
        <form
          onSubmit={(e) => void handleCreateEncounter(e)}
          className="space-y-3 rounded-sm border border-gold/40 bg-surface p-4"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="enc-new-name" className="mb-1 block text-xs font-medium">
                Nombre del combate
              </label>
              <input
                id="enc-new-name"
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ej. Cámara del Guardián, Emboscada en el bosque..."
                className="min-h-10 w-full rounded-sm border border-subtle bg-canvas px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="enc-new-vis" className="mb-1 block text-xs font-medium">
                Visibilidad
              </label>
              <select
                id="enc-new-vis"
                value={newVis}
                onChange={(e) => setNewVis(e.target.value as Visibility)}
                className="min-h-10 w-full rounded-sm border border-subtle bg-canvas px-3 text-sm"
              >
                <option value="public">Visible (al exportar a jugadores)</option>
                <option value="dm_only">Oculto · Solo DM</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label htmlFor="enc-new-cols" className="mb-1 block text-xs font-medium">
                Columnas (6–40)
              </label>
              <input
                id="enc-new-cols"
                type="number"
                min={6}
                max={40}
                value={newCols}
                onChange={(e) => setNewCols(Math.max(6, Math.min(40, Number(e.target.value) || 16)))}
                className="min-h-10 w-full rounded-sm border border-subtle bg-canvas px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="enc-new-rows" className="mb-1 block text-xs font-medium">
                Filas (6–30)
              </label>
              <input
                id="enc-new-rows"
                type="number"
                min={6}
                max={30}
                value={newRows}
                onChange={(e) => setNewRows(Math.max(6, Math.min(30, Number(e.target.value) || 12)))}
                className="min-h-10 w-full rounded-sm border border-subtle bg-canvas px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="enc-new-theme" className="mb-1 block text-xs font-medium">
                Tema del mapa
              </label>
              <select
                id="enc-new-theme"
                value={newTheme}
                onChange={(e) => setNewTheme(e.target.value as MapTheme)}
                className="min-h-10 w-full rounded-sm border border-subtle bg-canvas px-3 text-sm"
              >
                {(Object.keys(MAP_THEME_LABELS) as MapTheme[]).map((t) => (
                  <option key={t} value={t}>
                    {MAP_THEME_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex cursor-pointer items-center gap-2 self-end rounded-sm border border-subtle bg-elevated px-3 py-2.5 text-xs">
              <input
                type="checkbox"
                checked={newFog}
                onChange={(e) => setNewFog(e.target.checked)}
                className="h-4 w-4 rounded"
              />
              <span>Activar niebla</span>
            </label>
          </div>

          <div>
            <label htmlFor="enc-new-summary" className="mb-1 block text-xs font-medium">
              Resumen táctico (opcional)
            </label>
            <textarea
              id="enc-new-summary"
              rows={2}
              value={newSummary}
              onChange={(e) => setNewSummary(e.target.value)}
              placeholder="Condiciones de iluminación, objetivos o pistas..."
              className="w-full rounded-sm border border-subtle bg-canvas p-2.5 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="min-h-9 rounded-sm border border-subtle px-3 text-xs text-text-muted"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-9 rounded-sm bg-gold px-4 text-xs font-semibold text-white"
            >
              Crear Combate
            </button>
          </div>
        </form>
      ) : null}

      {/* Selector de combates preparados */}
      {visibleEncounters.length === 0 ? (
        <div className="rounded-sm border border-subtle bg-surface p-8 text-center">
          <Swords className="mx-auto h-8 w-8 text-gold" aria-hidden="true" />
          <p className="mt-3 text-sm text-text-muted">
            {canEdit
              ? 'No hay combates preparados en esta campaña. Pulsa "Nuevo Combate" para crear tu primer mapa táctico con oleadas y niebla.'
              : 'El Dungeon Master todavía no ha compartido ningún combate público.'}
          </p>
        </div>
      ) : activeEncounter ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {visibleEncounters
              .filter((enc) => !enc.isInterior)
              .map((enc) => {
                const selected = enc.id === activeEncounter.id;
                const interiorCount = visibleEncounters.filter(
                  (child) => child.parentEncounterId === enc.id,
                ).length;
                return (
                  <button
                    key={enc.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setSelectedEncId(enc.id);
                      setSelectedCombatantId(null);
                      setSelectedTerrainId(null);
                    }}
                    className={`inline-flex min-h-9 items-center gap-2 rounded-sm border px-3 text-xs font-medium transition-colors ${
                      selected
                        ? 'border-gold bg-gold/15 text-gold'
                        : 'border-subtle bg-surface text-text-muted hover:text-text-primary'
                    }`}
                  >
                    <span>{enc.name}</span>
                    <span className="rounded bg-elevated px-1.5 py-0.5 text-[10px]">
                      {STATUS_LABELS[enc.status]}
                    </span>
                    {interiorCount > 0 ? (
                      <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                        <DoorOpen className="h-3 w-3" aria-hidden="true" />
                        {interiorCount} int.
                      </span>
                    ) : null}
                    {enc.visibility === 'dm_only' ? (
                      <Lock className="h-3 w-3 text-crimson" aria-hidden="true" />
                    ) : null}
                  </button>
                );
              })}
          </div>

          {/* Barra de navegación si estamos dentro del interior de un edificio (multi-planta) */}
          {activeEncounter.isInterior && activeEncounter.parentEncounterId ? (
            (() => {
              const parentEnc = visibleEncounters.find(
                (e) => e.id === activeEncounter.parentEncounterId,
              );
              const siblingFloors = visibleEncounters.filter(
                (e) =>
                  e.isInterior &&
                  e.parentEncounterId === activeEncounter.parentEncounterId &&
                  e.parentTerrainId === activeEncounter.parentTerrainId,
              );
              return (
                <div className="space-y-2 rounded-sm border border-amber-400/50 bg-amber-500/10 px-3.5 py-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded bg-amber-500/25 px-2 py-0.5 font-semibold text-amber-200">
                        <DoorOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        Mapa Interior{activeEncounter.floorLabel ? ` · ${activeEncounter.floorLabel}` : ''}
                      </span>
                      {parentEnc ? (
                        <span className="text-text-muted">
                          Dentro de <strong className="text-text-primary">{parentEnc.name}</strong>
                        </span>
                      ) : null}
                    </div>
                    {parentEnc ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedEncId(parentEnc.id);
                          handleChangeTool('select');
                        }}
                        className="inline-flex min-h-8 items-center gap-1.5 rounded-sm border border-gold/50 bg-surface px-3 text-xs font-semibold text-gold hover:bg-gold/15"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        Volver al mapa exterior: {parentEnc.name}
                      </button>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {siblingFloors.map((fl) => (
                      <button
                        key={fl.id}
                        type="button"
                        aria-pressed={fl.id === activeEncounter.id}
                        onClick={() => {
                          setSelectedEncId(fl.id);
                          handleChangeTool('select');
                        }}
                        className={`min-h-7 rounded-sm border px-2 text-[11px] font-medium ${
                          fl.id === activeEncounter.id
                            ? 'border-gold bg-gold/20 text-gold'
                            : 'border-subtle bg-surface text-text-muted hover:text-text-primary'
                        }`}
                      >
                        {fl.floorLabel ?? 'Planta base'}
                      </button>
                    ))}
                    {canEdit ? (
                      <div className="flex items-center gap-1">
                        <label htmlFor="new-floor-label" className="visually-hidden">Nombre nueva planta</label>
                        <input
                          id="new-floor-label"
                          type="text"
                          value={newFloorLabel}
                          onChange={(e) => setNewFloorLabel(e.target.value)}
                          placeholder="Planta alta / Sótano"
                          className="min-h-7 w-32 rounded border border-subtle bg-canvas px-2 text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            void createEncounterFloor(
                              db,
                              activeEncounter.id,
                              newFloorLabel.trim() || `Planta ${siblingFloors.length + 1}`,
                            ).then((floor) => {
                              if (floor) {
                                setNewFloorLabel('');
                                setSelectedEncId(floor.id);
                                onNotify(`Nueva planta "${floor.floorLabel}" creada.`);
                              }
                            });
                          }}
                          className="min-h-7 rounded border border-amber-400/50 bg-amber-500/20 px-2 text-[11px] font-semibold text-amber-100 hover:bg-amber-500/30"
                        >
                          + Planta
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })()
          ) : null}

          {/* Barra de control del combate activo */}
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-subtle bg-surface p-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-xl font-bold text-text-primary">
                  {activeEncounter.name}
                </h2>
                <span
                  className={`rounded-sm px-2.5 py-0.5 text-xs font-semibold ${
                    activeEncounter.status === 'active'
                      ? 'bg-crimson/20 text-crimson'
                      : activeEncounter.status === 'resolved'
                        ? 'bg-emerald/20 text-emerald'
                        : 'bg-elevated text-text-muted'
                  }`}
                >
                  {STATUS_LABELS[activeEncounter.status]} · Ronda {activeEncounter.round}
                </span>
                {difficultyEval && canEdit ? (
                  <span
                    className={`rounded-sm border px-2.5 py-0.5 text-xs font-medium ${
                      difficultyEval.active.tone === 'crimson'
                        ? 'border-crimson/40 bg-crimson/10 text-crimson'
                        : difficultyEval.active.tone === 'gold'
                          ? 'border-gold/40 bg-gold/10 text-gold'
                          : difficultyEval.active.tone === 'emerald'
                            ? 'border-emerald/40 bg-emerald/10 text-emerald'
                            : 'border-subtle bg-elevated text-text-muted'
                    }`}
                  >
                    Dificultad DMG 2024: {difficultyEval.active.label} ({difficultyEval.active.monsterXp} PX
                    {difficultyEval.waveXp > 0 ? ` + ${difficultyEval.waveXp} oleadas` : ''})
                  </span>
                ) : null}
              </div>
              {activeEncounter.summary ? (
                <p className="mt-1 text-xs text-text-muted">{activeEncounter.summary}</p>
              ) : null}
              {activeTurnCombatant && activeEncounter.status === 'active' ? (
                <p className="mt-1 text-xs font-semibold text-gold">
                  Turno actual: {activeTurnCombatant.name} (Iniciativa {activeTurnCombatant.initiative})
                </p>
              ) : null}
            </div>

            {canEdit ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void importPartyToEncounter(db, activeEncounter.id).then(() =>
                      onNotify('Personajes del grupo añadidos al combate.'),
                    )
                  }
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-sm border border-subtle bg-elevated px-2.5 text-xs hover:border-gold"
                >
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  Cargar PJ
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void syncEncounterPcsToCharacters(db, activeEncounter.id).then((n) =>
                      onNotify(`PG y condiciones guardados en ${n} ficha(s) de personaje.`),
                    )
                  }
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-sm border border-emerald/40 bg-emerald/10 px-2.5 text-xs text-emerald hover:bg-emerald/20"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Guardar PG en fichas
                </button>
                <select
                  aria-label="Modo de iniciativa 2024"
                  value={initStrategy}
                  onChange={(e) => setInitStrategy(e.target.value as InitiativeStrategy)}
                  className="min-h-9 rounded-sm border border-subtle bg-canvas px-2 text-xs"
                >
                  <option value="grouped">Inic. agrupada (2024)</option>
                  <option value="individual">Inic. individual</option>
                  <option value="fixed">Fija (10 + DES)</option>
                </select>
                <button
                  type="button"
                  onClick={() =>
                    void startEncounterCombat(db, activeEncounter.id, initStrategy).then(() =>
                      onNotify('¡Combate iniciado! Iniciativa ordenada.'),
                    )
                  }
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-sm bg-gold px-3 text-xs font-semibold text-white"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Iniciar / Retirar Inic.
                </button>
                <button
                  type="button"
                  aria-label="Turno anterior"
                  onClick={() => void advanceEncounterTurn(db, activeEncounter.id, -1)}
                  className="inline-flex min-h-9 items-center rounded-sm border border-subtle bg-elevated px-2.5 text-xs hover:border-gold"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => void advanceEncounterTurn(db, activeEncounter.id, 1)}
                  className="inline-flex min-h-9 items-center gap-1 rounded-sm border border-gold/50 bg-gold/15 px-3 text-xs font-semibold text-gold hover:bg-gold/25"
                >
                  Siguiente turno
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Cambiar visibilidad del combate"
                  onClick={() =>
                    void updateEncounter(db, activeEncounter.id, {
                      visibility: activeEncounter.visibility === 'public' ? 'dm_only' : 'public',
                    })
                  }
                  className={`inline-flex min-h-9 items-center gap-1 rounded-sm px-2.5 text-xs font-medium ${
                    activeEncounter.visibility === 'dm_only'
                      ? 'bg-crimson/20 text-crimson'
                      : 'bg-emerald/15 text-emerald'
                  }`}
                >
                  {activeEncounter.visibility === 'dm_only' ? (
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {activeEncounter.visibility === 'dm_only' ? 'Solo DM' : 'Visible'}
                </button>
                <button
                  type="button"
                  aria-label="Deshacer último cambio (Ctrl+Z)"
                  disabled={undoStack.length === 0}
                  onClick={() => void handleUndo()}
                  className="inline-flex min-h-9 items-center rounded-sm border border-subtle bg-elevated px-2 text-xs hover:border-gold disabled:opacity-40"
                >
                  <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Rehacer cambio (Ctrl+Y)"
                  disabled={redoStack.length === 0}
                  onClick={() => void handleRedo()}
                  className="inline-flex min-h-9 items-center rounded-sm border border-subtle bg-elevated px-2 text-xs hover:border-gold disabled:opacity-40"
                >
                  <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Duplicar combate"
                  onClick={() =>
                    void duplicateEncounter(db, activeEncounter.id).then((copy) => {
                      setSelectedEncId(copy.id);
                      onNotify(`Combate duplicado: "${copy.name}".`);
                    })
                  }
                  className="inline-flex min-h-9 items-center rounded-sm border border-subtle bg-elevated px-2.5 text-xs hover:border-gold"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Eliminar combate"
                  onClick={() => {
                    if (window.confirm(`¿Eliminar el combate "${activeEncounter.name}"?`)) {
                      void deleteEncounter(db, activeEncounter.id);
                      setSelectedEncId(null);
                    }
                  }}
                  className="inline-flex min-h-9 items-center rounded-sm border border-crimson/40 bg-crimson/10 px-2.5 text-xs text-crimson"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : null}
          </section>

          {/* Alerta interactiva de Salvación de Concentración */}
          {concAlert ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-arcane bg-arcane/15 px-4 py-2.5 text-sm text-arcane"
            >
              <span>
                <strong>¡Tirada de Concentración!</strong> {concAlert.name} debe superar salvación de Constitución <strong>CD {concAlert.dc}</strong>.
              </span>
              <button
                type="button"
                onClick={() => setConcAlert(null)}
                className="rounded border border-arcane/50 px-2.5 py-1 text-xs font-medium hover:bg-arcane/20"
              >
                Entendido
              </button>
            </div>
          ) : null}

          {/* Layout principal: Cuadrícula táctica + Panel lateral */}
          <div className="grid gap-5 xl:grid-cols-12">
            <div className="min-w-0 xl:col-span-7">
              <TacticalBattleGrid
                encounter={activeEncounter}
                isDm={isDm}
                hideDmSecrets={hideDmSecrets}
                activeTool={activeTool}
                onChangeTool={handleChangeTool}
                fogBrushSize={fogBrushSize}
                onChangeFogBrushSize={setFogBrushSize}
                selectedCombatantId={selectedCombatantId}
                onSelectCombatant={setSelectedCombatantId}
                selectedTerrainId={selectedTerrainId}
                onSelectTerrain={setSelectedTerrainId}
                pendingMonsterLabel={
                  pendingMonster
                    ? `${pendingMonster.quantity}× ${pendingMonster.template.name}`
                    : null
                }
                onPlaceMonsterAt={(x, y) => void handlePlaceMonsterAt(x, y)}
                onCancelPendingMonster={() => handleChangeTool('select')}
                onMoveCombatant={(id, x, y) => {
                  pushUndoSnapshot(activeEncounter);
                  void handleMoveCombatant(id, x, y);
                }}
                onPlaceTerrainAt={(x, y) => {
                  pushUndoSnapshot(activeEncounter);
                  void handlePlaceTerrainAt(x, y);
                }}
                onUpdateFogCells={(nextCells, nextEnabled) =>
                  void updateEncounterWithUndo(activeEncounter, {
                    fogCells: nextCells,
                    ...(nextEnabled !== undefined ? { fogEnabled: nextEnabled } : {}),
                  })
                }
                onDeleteTerrain={(terId) => {
                  const target = activeEncounter.terrain.find((t) => t.id === terId);
                  if (target?.linkedEncounterId) {
                    void deleteEncounter(db, target.linkedEncounterId);
                  }
                  void updateEncounterWithUndo(activeEncounter, {
                    terrain: activeEncounter.terrain.filter((t) => t.id !== terId),
                  });
                }}
                onApplyAoeDamage={(ids, dmg) => void handleApplyAoeDamage(ids, dmg)}
                onToggleTerrainVisibility={(terId) =>
                  void updateEncounter(db, activeEncounter.id, {
                    terrain: activeEncounter.terrain.map((t) =>
                      t.id === terId
                        ? { ...t, visibility: t.visibility === 'public' ? 'dm_only' : 'public' }
                        : t,
                    ),
                  })
                }
                onUpdateTerrainDescription={(terId, description, dmNotes) =>
                  void updateEncounter(db, activeEncounter.id, {
                    terrain: activeEncounter.terrain.map((t) =>
                      t.id === terId ? { ...t, description, dmNotes } : t,
                    ),
                  })
                }
                onUpdateTerrainAppearance={(terId, patch) =>
                  void updateEncounter(db, activeEncounter.id, {
                    terrain: activeEncounter.terrain.map((t) =>
                      t.id === terId ? { ...t, ...patch } : t,
                    ),
                  })
                }
                availableInteriorIds={new Set(visibleEncounters.map((e) => e.id))}
                onEnterInterior={(encId) => {
                  setSelectedEncId(encId);
                  handleChangeTool('select');
                }}
                onCreateInteriorForTerrain={(terId) => void handleCreateInteriorForTerrain(terId)}
                onNotify={onNotify}
              />
            </div>

            {/* Panel lateral con pestañas */}
            <aside className="flex flex-col rounded-sm border border-subtle bg-surface p-4 xl:col-span-5">
              <div role="tablist" aria-label="Paneles de combate" className="mb-3 flex flex-wrap gap-1.5 border-b border-subtle pb-2.5">
                {(
                  [
                    { id: 'initiative' as const, label: `Iniciativa (${visibleCombatants.length})`, icon: Shield, dmOnly: false },
                    { id: 'waves' as const, label: `Monstruos y Oleadas (${activeEncounter.waves.filter((w) => !w.deployed).length})`, icon: Layers, dmOnly: true },
                    { id: 'terrain' as const, label: 'Terreno y Formas', icon: Box, dmOnly: true },
                    { id: 'dice' as const, label: 'Dados', icon: Dices, dmOnly: false },
                    { id: 'log' as const, label: `Registro (${(activeEncounter.combatLog ?? []).length})`, icon: ScrollText, dmOnly: true },
                  ]
                )
                  .filter((t) => !t.dmOnly || canEdit)
                  .map((tab) => {
                    const Icon = tab.icon;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={sideTab === tab.id}
                        onClick={() => handleChangeSideTab(tab.id)}
                        className={`inline-flex min-h-8 items-center gap-1.5 rounded-sm border px-2.5 text-xs font-semibold ${
                          sideTab === tab.id
                            ? 'border-gold bg-elevated text-gold'
                            : 'border-transparent text-text-muted hover:text-text-primary'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
              </div>

              {sideTab === 'initiative' ? (
                <div className="space-y-3">
                  {canEdit ? (
                    <div className="flex items-center justify-between gap-2 rounded-sm border border-subtle bg-elevated/60 px-2.5 py-1.5 text-xs">
                      <label htmlFor="combat-hp-delta" className="text-text-muted">
                        Cantidad PG rápida:
                      </label>
                      <input
                        id="combat-hp-delta"
                        type="number"
                        min={1}
                        value={hpInput}
                        onChange={(e) => setHpInput(Math.max(1, Number(e.target.value) || 1))}
                        className="min-h-7 w-16 rounded border border-subtle bg-canvas text-center font-mono text-xs"
                      />
                    </div>
                  ) : null}

                  {visibleCombatants.length === 0 ? (
                    <p className="py-6 text-center text-xs text-text-muted">
                      Aún no hay combatientes visibles. Carga tu grupo o añade monstruos.
                    </p>
                  ) : (
                    <ul className="max-h-[34rem] space-y-2.5 overflow-y-auto pr-1">
                      {visibleCombatants.map((c) => {
                        const isTurn = activeTurnCombatant?.id === c.id;
                        const bloodied = isBloodied(c.hpCurrent, c.hpMax);
                        const hpPct = Math.round((c.hpCurrent / c.hpMax) * 100);
                        const effectiveAc = c.armorClass + COVER_AC_BONUS[c.cover];
                        return (
                          <li
                            key={c.id}
                            className={`rounded-sm border p-3 text-xs transition-colors ${
                              isTurn
                                ? 'border-gold bg-gold/10'
                                : selectedCombatantId === c.id
                                  ? 'border-arcane/60 bg-elevated'
                                  : 'border-subtle bg-elevated/50'
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  handleChangeTool('select');
                                  setSelectedCombatantId(c.id);
                                }}
                                className="min-w-0 text-left"
                              >
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="inline-flex h-6 min-w-6 items-center justify-center rounded bg-canvas px-1 font-mono text-xs font-bold text-gold">
                                    {c.initiative}
                                  </span>
                                  {(() => {
                                    const badgeBg = c.tokenColor ?? getDefaultCombatantColor(c.kind);
                                    const badgeFg = getContrastTextColor(badgeBg);
                                    const hasIcon =
                                      c.kind === 'pc' && c.tokenIcon && c.tokenIcon !== 'initials';
                                    return (
                                      <span
                                        style={{ backgroundColor: badgeBg, color: badgeFg }}
                                        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/30 text-[9px] font-bold"
                                        aria-hidden="true"
                                      >
                                        {hasIcon && c.tokenIcon ? (
                                          <PcTokenIconGlyph icon={c.tokenIcon} className="h-3 w-3" />
                                        ) : (
                                          c.name.slice(0, 1).toUpperCase()
                                        )}
                                      </span>
                                    );
                                  })()}
                                  <span className="font-semibold text-text-primary">{c.name}</span>
                                  {bloodied ? (
                                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                      Maltrecho
                                    </span>
                                  ) : null}
                                  {c.hpCurrent === 0 ? (
                                    <span className="rounded bg-crimson/25 px-1.5 py-0.5 text-[10px] font-semibold text-crimson">
                                      Caído
                                    </span>
                                  ) : null}
                                  {c.isConcentrating ? (
                                    <span className="rounded bg-arcane/25 px-1.5 py-0.5 text-[10px] font-semibold text-arcane">
                                      Conc.
                                    </span>
                                  ) : null}
                                </div>
                                <p className="mt-0.5 text-[11px] text-text-muted">
                                  {c.creatureTypeLabel ?? c.kind} · {CREATURE_GRID_SIZE_LABELS[c.size]} · Vel. {c.speedFt} pies
                                  {c.gridX !== undefined && c.gridY !== undefined
                                    ? ` · ${columnLabel(c.gridX)}${c.gridY + 1}`
                                    : ''}
                                </p>
                              </button>
                              <span className="inline-flex items-center gap-1 rounded border border-subtle bg-surface px-2 py-0.5 font-mono text-[11px] font-bold text-gold">
                                <Shield className="h-3 w-3" aria-hidden="true" />
                                CA {effectiveAc}
                                {c.cover === 'total' ? ' (Total)' : ''}
                              </span>
                            </div>

                            {/* Barra PG */}
                            <div className="mt-2">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="flex items-center gap-1 font-medium">
                                  <Heart className="h-3 w-3 text-crimson" aria-hidden="true" />
                                  PG {c.hpCurrent}/{c.hpMax}
                                  {c.hpTemp > 0 ? (
                                    <span className="text-arcane">+{c.hpTemp} temp</span>
                                  ) : null}
                                </span>
                                {canEdit ? (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => void handleHpAction(c, 'damage')}
                                      className="min-h-6 rounded border border-crimson/50 bg-crimson/15 px-1.5 text-[10px] font-semibold text-crimson"
                                    >
                                      -{hpInput}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleHpAction(c, 'heal')}
                                      className="min-h-6 rounded border border-emerald/50 bg-emerald/15 px-1.5 text-[10px] font-semibold text-emerald"
                                    >
                                      +{hpInput}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleHpAction(c, 'temp')}
                                      className="min-h-6 rounded border border-arcane/40 bg-arcane/15 px-1.5 text-[10px] font-medium text-arcane"
                                    >
                                      +T
                                    </button>
                                  </div>
                                ) : null}
                              </div>
                              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-sm bg-canvas">
                                <div
                                  className={`h-full rounded-sm ${
                                    bloodied ? 'bg-amber-400' : 'bg-emerald'
                                  }`}
                                  style={{ width: `${Math.max(0, Math.min(100, hpPct))}%` }}
                                />
                              </div>
                            </div>

                            {/* Ataques rápidos */}
                            {c.attacks.length > 0 ? (
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {c.attacks.map((atk) => (
                                  <div key={atk.id} className="inline-flex items-center gap-1 rounded border border-subtle bg-surface px-1.5 py-0.5 text-[10px]">
                                    <span className="font-medium text-text-primary">{atk.name}:</span>
                                    <button
                                      type="button"
                                      onClick={() => void handleAttackRoll(c, atk, 'attack')}
                                      className="font-mono font-bold text-gold hover:underline"
                                    >
                                      {formatModifier(atk.attackBonus)}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleAttackRoll(c, atk, 'damage')}
                                      className="font-mono text-crimson hover:underline"
                                    >
                                      {atk.damageDice}
                                      {atk.damageModifier !== 0 ? formatModifier(atk.damageModifier) : ''}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleAttackRoll(c, atk, 'crit')}
                                      className="rounded bg-crimson/20 px-1 text-[9px] font-bold text-crimson"
                                    >
                                      Crít
                                    </button>
                                  </div>
                                ))}
                              </div>
                            ) : null}

                            {/* Salvaciones de muerte si PJ está a 0 PG */}
                            {c.hpCurrent === 0 && c.kind === 'pc' && canEdit ? (
                              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded bg-crimson/10 px-2 py-1 text-[10px]">
                                <span className="font-semibold text-crimson">Salv. muerte:</span>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const ds = c.deathSaves ?? { successes: 0, failures: 0 };
                                      void updateEncounter(db, activeEncounter.id, {
                                        combatants: activeEncounter.combatants.map((item) =>
                                          item.id === c.id
                                            ? {
                                                ...item,
                                                deathSaves: {
                                                  ...ds,
                                                  successes: (ds.successes + 1) % 4,
                                                },
                                              }
                                            : item,
                                        ),
                                      });
                                    }}
                                    className="text-emerald font-semibold"
                                  >
                                    Éxitos: {c.deathSaves?.successes ?? 0}/3
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const ds = c.deathSaves ?? { successes: 0, failures: 0 };
                                      void updateEncounter(db, activeEncounter.id, {
                                        combatants: activeEncounter.combatants.map((item) =>
                                          item.id === c.id
                                            ? {
                                                ...item,
                                                deathSaves: {
                                                  ...ds,
                                                  failures: (ds.failures + 1) % 4,
                                                },
                                              }
                                            : item,
                                        ),
                                      });
                                    }}
                                    className="text-crimson font-semibold"
                                  >
                                    Fallos: {c.deathSaves?.failures ?? 0}/3
                                  </button>
                                </div>
                              </div>
                            ) : null}

                            {/* Controles DM adicionales */}
                            {canEdit ? (
                              <details className="mt-2 border-t border-subtle/70 pt-1.5 text-[11px]">
                                <summary className="cursor-pointer text-text-muted hover:text-text-primary">
                                  Apariencia, Cobertura y Condiciones ({c.conditions.length})
                                </summary>
                                <div className="mt-2 space-y-2">
                                  <ColorSwatchPicker
                                    id={`cmb-color-${c.id}`}
                                    label="Color de ficha"
                                    value={c.tokenColor ?? getDefaultCombatantColor(c.kind)}
                                    onChange={(hex) => {
                                      void updateEncounter(db, activeEncounter.id, {
                                        combatants: activeEncounter.combatants.map((item) =>
                                          item.id === c.id ? { ...item, tokenColor: hex } : item,
                                        ),
                                      });
                                      if (c.sourceCharacterId) {
                                        void db.characters.update(c.sourceCharacterId, {
                                          tokenColor: hex,
                                        });
                                      }
                                    }}
                                  />
                                  {c.kind === 'pc' ? (
                                    <div className="space-y-1">
                                      <span className="block text-[11px] font-medium text-text-muted">
                                        Icono de personaje jugable
                                      </span>
                                      <div className="flex flex-wrap gap-1">
                                        {PC_ICON_KEYS.map((iconKey) => {
                                          const activeIcon = (c.tokenIcon ?? 'initials') === iconKey;
                                          return (
                                            <button
                                              key={iconKey}
                                              type="button"
                                              title={PC_TOKEN_ICON_LABELS[iconKey]}
                                              aria-label={`Icono ${PC_TOKEN_ICON_LABELS[iconKey]}`}
                                              aria-pressed={activeIcon}
                                              onClick={() => {
                                                void updateEncounter(db, activeEncounter.id, {
                                                  combatants: activeEncounter.combatants.map((item) =>
                                                    item.id === c.id
                                                      ? { ...item, tokenIcon: iconKey }
                                                      : item,
                                                  ),
                                                });
                                                if (c.sourceCharacterId) {
                                                  void db.characters.update(c.sourceCharacterId, {
                                                    tokenIcon: iconKey,
                                                  });
                                                }
                                              }}
                                              className={`inline-flex h-7 w-7 items-center justify-center rounded-sm border text-[10px] font-bold transition-colors ${
                                                activeIcon
                                                  ? 'border-gold bg-gold/20 text-gold'
                                                  : 'border-subtle bg-surface text-text-muted hover:text-text-primary'
                                              }`}
                                            >
                                              {iconKey === 'initials' ? (
                                                'AB'
                                              ) : (
                                                <PcTokenIconGlyph icon={iconKey} className="h-3.5 w-3.5" />
                                              )}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  ) : null}
                                  <div className="grid grid-cols-2 gap-1.5">
                                    <select
                                      aria-label={`Cobertura de ${c.name}`}
                                      value={c.cover}
                                      onChange={(e) =>
                                        void updateEncounter(db, activeEncounter.id, {
                                          combatants: activeEncounter.combatants.map((item) =>
                                            item.id === c.id
                                              ? { ...item, cover: e.target.value as CoverLevel }
                                              : item,
                                          ),
                                        })
                                      }
                                      className="min-h-7 rounded border border-subtle bg-canvas px-1.5 text-[10px]"
                                    >
                                      {(Object.keys(COVER_LEVEL_LABELS) as CoverLevel[]).map((cv) => (
                                        <option key={cv} value={cv}>
                                          {COVER_LEVEL_LABELS[cv]}
                                        </option>
                                      ))}
                                    </select>
                                    <select
                                      aria-label={`Modo de iniciativa de ${c.name}`}
                                      value={c.initiativeRollMode}
                                      onChange={(e) =>
                                        void updateEncounter(db, activeEncounter.id, {
                                          combatants: activeEncounter.combatants.map((item) =>
                                            item.id === c.id
                                              ? {
                                                  ...item,
                                                  initiativeRollMode: e.target.value as InitiativeRollMode,
                                                }
                                              : item,
                                          ),
                                        })
                                      }
                                      className="min-h-7 rounded border border-subtle bg-canvas px-1.5 text-[10px]"
                                    >
                                      <option value="normal">Inic. normal</option>
                                      <option value="advantage">Ventaja (ej. Invisible)</option>
                                      <option value="disadvantage">Desventaja (Sorpresa 2024)</option>
                                    </select>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2 text-[10px]">
                                    <label htmlFor={`cond-dur-${c.id}`} className="text-text-muted">
                                      Duración al añadir (rondas, 0 = sin límite):
                                    </label>
                                    <input
                                      id={`cond-dur-${c.id}`}
                                      type="number"
                                      min={0}
                                      max={100}
                                      value={condDurationInput}
                                      onChange={(e) => setCondDurationInput(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                                      className="min-h-6 w-12 rounded border border-subtle bg-canvas text-center font-mono"
                                    />
                                  </div>
                                  <div className="flex flex-wrap gap-1">
                                    {QUICK_CONDITIONS.concat(
                                      CONDITION_KEYS.filter(
                                        (k) => !QUICK_CONDITIONS.includes(k) && c.conditions.includes(k),
                                      ),
                                    ).map((cond) => {
                                      const on = c.conditions.includes(cond);
                                      const rem = c.conditionDurations?.[cond];
                                      return (
                                        <button
                                          key={cond}
                                          type="button"
                                          aria-pressed={on}
                                          onClick={() => void handleToggleCondition(c, cond)}
                                          className={`rounded-sm border px-2 py-0.5 text-[10px] ${
                                            on
                                              ? 'border-crimson bg-crimson/20 text-crimson'
                                              : 'border-subtle bg-surface text-text-muted'
                                          }`}
                                        >
                                          {CONDITION_LABELS[cond]}
                                          {on && rem ? ` (${rem}r)` : ''}
                                        </button>
                                      );
                                    })}
                                    <button
                                      type="button"
                                      aria-pressed={c.isConcentrating}
                                      onClick={() => void handleToggleCondition(c, 'concentrating')}
                                      className={`rounded-sm border px-2 py-0.5 text-[10px] ${
                                        c.isConcentrating
                                          ? 'border-arcane bg-arcane/20 text-arcane'
                                          : 'border-subtle bg-surface text-text-muted'
                                      }`}
                                    >
                                      Concentración
                                    </button>
                                  </div>

                                  <div className="flex items-center justify-between pt-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void updateEncounter(db, activeEncounter.id, {
                                          combatants: activeEncounter.combatants.map((item) =>
                                            item.id === c.id
                                              ? {
                                                  ...item,
                                                  visibility:
                                                    item.visibility === 'public' ? 'dm_only' : 'public',
                                                }
                                              : item,
                                          ),
                                        })
                                      }
                                      className="text-[10px] text-text-muted hover:text-gold"
                                    >
                                      {c.visibility === 'dm_only' ? 'Oculto (Solo DM) — Mostrar' : 'Visible — Ocultar a jugadores'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void updateEncounter(db, activeEncounter.id, {
                                          combatants: activeEncounter.combatants.filter(
                                            (item) => item.id !== c.id,
                                          ),
                                        })
                                      }
                                      className="text-[10px] text-crimson hover:underline"
                                    >
                                      Retirar
                                    </button>
                                  </div>
                                </div>
                              </details>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              ) : sideTab === 'waves' && canEdit ? (
                <div className="space-y-4 text-xs">
                  {/* Lista de oleadas preparadas */}
                  <div className="space-y-2">
                    <h3 className="font-semibold text-gold">
                      Oleadas preparadas ({activeEncounter.waves.length})
                    </h3>
                    {activeEncounter.waves.length === 0 ? (
                      <p className="text-text-muted">Sin oleadas todavía. Crea una para añadir refuerzos.</p>
                    ) : (
                      <ul className="space-y-2">
                        {activeEncounter.waves.map((wave) => (
                          <li
                            key={wave.id}
                            className={`rounded-sm border p-2.5 ${
                              wave.deployed
                                ? 'border-emerald/40 bg-emerald/5'
                                : 'border-arcane/40 bg-arcane/5'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p className="font-semibold text-text-primary">{wave.name}</p>
                                {wave.triggerNote ? (
                                  <p className="text-[11px] text-text-muted">{wave.triggerNote}</p>
                                ) : null}
                              </div>
                              <div className="flex items-center gap-1.5">
                                {wave.deployed ? (
                                  <span className="rounded bg-emerald/20 px-2 py-0.5 text-[10px] font-semibold text-emerald">
                                    Desplegada (Ronda {wave.deployedAtRound ?? '?'})
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={wave.monsters.length === 0}
                                    onClick={() =>
                                      void deployEncounterWave(
                                        db,
                                        activeEncounter.id,
                                        wave.id,
                                        initStrategy,
                                      ).then((res) => {
                                        if (res) {
                                          onNotify(
                                            `¡Oleada "${wave.name}" desplegada! (${res.spawnedCount} enemigo(s) en mapa)`,
                                          );
                                          setSideTab('initiative');
                                        }
                                      })
                                    }
                                    className="rounded-sm bg-arcane px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-40"
                                  >
                                    Desplegar
                                  </button>
                                )}
                                <button
                                  type="button"
                                  aria-label={`Eliminar oleada ${wave.name}`}
                                  onClick={() =>
                                    void updateEncounter(db, activeEncounter.id, {
                                      waves: activeEncounter.waves.filter((w) => w.id !== wave.id),
                                    })
                                  }
                                  className="rounded p-1 text-text-muted hover:text-crimson"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                            {wave.monsters.length > 0 ? (
                              <ul className="mt-1.5 flex flex-wrap gap-1">
                                {wave.monsters.map((m) => (
                                  <li
                                    key={m.id}
                                    className="inline-flex items-center gap-1 rounded bg-surface px-2 py-0.5 text-[10px]"
                                  >
                                    <span>
                                      {m.quantity}× {m.name} (VD {m.challengeRating ?? '?'})
                                    </span>
                                    <button
                                      type="button"
                                      aria-label={`Quitar ${m.name} de la oleada`}
                                      onClick={() =>
                                        void updateEncounter(db, activeEncounter.id, {
                                          waves: activeEncounter.waves.map((w) =>
                                            w.id === wave.id
                                              ? {
                                                  ...w,
                                                  monsters: w.monsters.filter((item) => item.id !== m.id),
                                                }
                                              : w,
                                          ),
                                        })
                                      }
                                      className="text-text-muted hover:text-crimson"
                                    >
                                      ×
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    )}

                    <form onSubmit={(e) => void handleCreateWave(e)} className="grid gap-1.5 pt-1 sm:grid-cols-3">
                      <input
                        type="text"
                        placeholder="Nombre oleada (ej. Refuerzos)"
                        value={newWaveName}
                        onChange={(e) => setNewWaveName(e.target.value)}
                        className="min-h-8 rounded-sm border border-subtle bg-canvas px-2 text-xs sm:col-span-2"
                      />
                      <button
                        type="submit"
                        className="min-h-8 rounded-sm border border-arcane/50 bg-arcane/15 px-2 font-semibold text-arcane"
                      >
                        + Oleada
                      </button>
                      <input
                        type="text"
                        placeholder="Disparador (ej. Ronda 3 o alarma)"
                        value={newWaveTrigger}
                        onChange={(e) => setNewWaveTrigger(e.target.value)}
                        className="min-h-8 rounded-sm border border-subtle bg-canvas px-2 text-xs sm:col-span-3"
                      />
                    </form>
                  </div>

                  {/* Bestiario 2024 */}
                  <div className="space-y-2 border-t border-subtle pt-3">
                    <h3 className="font-semibold text-gold">
                      Bestiario 2024 ({MONSTERS_2024_COMPENDIUM.length} monstruos)
                    </h3>
                    <div className="grid gap-2 sm:grid-cols-3">
                      <div className="relative sm:col-span-2">
                        <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" aria-hidden="true" />
                        <input
                          type="search"
                          value={monsterQuery}
                          onChange={(e) => setMonsterQuery(e.target.value)}
                          placeholder="Buscar (Goblin, Dragón, VD 1...)"
                          className="min-h-8 w-full rounded-sm border border-subtle bg-canvas pl-7 pr-2 text-xs"
                        />
                      </div>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        aria-label="Cantidad a añadir"
                        value={monsterQty}
                        onChange={(e) => setMonsterQty(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
                        className="min-h-8 rounded-sm border border-subtle bg-canvas px-2 text-center font-mono text-xs"
                      />
                    </div>
                    <select
                      aria-label="Destino al añadir monstruos"
                      value={spawnTarget}
                      onChange={(e) => setSpawnTarget(e.target.value)}
                      className="min-h-8 w-full rounded-sm border border-subtle bg-canvas px-2 text-xs"
                    >
                      <option value="board">Añadir directamente al tablero actual</option>
                      {activeEncounter.waves
                        .filter((w) => !w.deployed)
                        .map((w) => (
                          <option key={w.id} value={w.id}>
                            Añadir a: {w.name}
                          </option>
                        ))}
                    </select>

                    <div className="rounded-sm border border-subtle bg-elevated/40 p-2">
                      <ColorSwatchPicker
                        id="monster-token-color"
                        label="Color de ficha para nuevos enemigos"
                        value={monsterTokenColor}
                        onChange={setMonsterTokenColor}
                      />
                    </div>

                    <ul className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                      {filteredMonsters.map((m) => (
                        <li
                          key={m.id}
                          className="flex items-center justify-between gap-2 rounded-sm border border-subtle bg-elevated/50 px-2.5 py-1.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-text-primary">
                              {m.name}{' '}
                              <span className="font-mono text-[10px] text-gold">
                                VD {m.challengeRating} ({m.xpValue} PX)
                              </span>
                            </p>
                            <p className="truncate text-[10px] text-text-muted">
                              {m.creatureTypeLabel} · {CREATURE_GRID_SIZE_LABELS[m.size]} · CA {m.armorClass} · PG {m.hpMax}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            {spawnTarget === 'board' ? (
                              <button
                                type="button"
                                onClick={() => {
                                  const qty = Math.max(1, Math.min(10, monsterQty));
                                  handleChangeTool('place_monster');
                                  setPendingMonster({
                                    template: m,
                                    quantity: qty,
                                    tokenColor: monsterTokenColor,
                                  });
                                  onNotify(
                                    `Pulsa una casilla del mapa para ubicar ${qty}× ${m.name}.`,
                                  );
                                }}
                                className="rounded border border-crimson/50 bg-crimson/15 px-2 py-1 text-[10px] font-semibold text-crimson hover:bg-crimson/25"
                              >
                                Ubicar
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => void handleAddMonster(m)}
                              className="rounded bg-gold px-2 py-1 text-[10px] font-bold text-white"
                            >
                              +{monsterQty}
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Monstruo personalizado */}
                  <details className="rounded-sm border border-subtle bg-canvas/50 p-2.5">
                    <summary className="cursor-pointer font-semibold text-text-primary">
                      + Crear monstruo personalizado
                    </summary>
                    <form onSubmit={(e) => void handleAddCustomMonster(e)} className="mt-2 grid grid-cols-2 gap-1.5">
                      <input
                        type="text"
                        required
                        placeholder="Nombre"
                        value={customMonName}
                        onChange={(e) => setCustomMonName(e.target.value)}
                        className="col-span-2 min-h-8 rounded border border-subtle bg-surface px-2 text-xs"
                      />
                      <input type="number" min={1} placeholder="PG" aria-label="PG máximos" value={customMonHp} onChange={(e) => setCustomMonHp(Number(e.target.value) || 1)} className="min-h-8 rounded border border-subtle bg-surface px-2 text-xs" />
                      <input type="number" min={1} placeholder="CA" aria-label="CA" value={customMonAc} onChange={(e) => setCustomMonAc(Number(e.target.value) || 10)} className="min-h-8 rounded border border-subtle bg-surface px-2 text-xs" />
                      <input type="number" placeholder="Mod. Inic." aria-label="Modificador iniciativa" value={customMonInit} onChange={(e) => setCustomMonInit(Number(e.target.value) || 0)} className="min-h-8 rounded border border-subtle bg-surface px-2 text-xs" />
                      <input type="number" min={0} placeholder="PX" aria-label="PX" value={customMonXp} onChange={(e) => setCustomMonXp(Number(e.target.value) || 0)} className="min-h-8 rounded border border-subtle bg-surface px-2 text-xs" />
                      <select aria-label="Tamaño en cuadrícula" value={customMonSize} onChange={(e) => setCustomMonSize(e.target.value as CreatureGridSize)} className="col-span-2 min-h-8 rounded border border-subtle bg-surface px-2 text-xs">
                        {(Object.keys(CREATURE_GRID_SIZE_LABELS) as CreatureGridSize[]).map((sz) => (
                          <option key={sz} value={sz}>{CREATURE_GRID_SIZE_LABELS[sz]}</option>
                        ))}
                      </select>
                      <input type="text" placeholder="Ataque" value={customMonAtkName} onChange={(e) => setCustomMonAtkName(e.target.value)} className="min-h-8 rounded border border-subtle bg-surface px-2 text-xs" />
                      <input type="text" placeholder="Daño (ej 2d6)" value={customMonAtkDmg} onChange={(e) => setCustomMonAtkDmg(e.target.value)} className="min-h-8 rounded border border-subtle bg-surface px-2 text-xs" />
                      <input type="number" placeholder="Bono atq." value={customMonAtkBonus} onChange={(e) => setCustomMonAtkBonus(Number(e.target.value) || 0)} className="min-h-8 rounded border border-subtle bg-surface px-2 text-xs" />
                      <button type="submit" className="min-h-8 rounded bg-gold px-2 font-semibold text-white">
                        Añadir
                      </button>
                    </form>
                  </details>
                </div>
              ) : sideTab === 'terrain' && canEdit ? (
                <div className="space-y-3 text-xs">
                  <p className="rounded-sm border border-gold/40 bg-gold/10 p-2.5 text-text-primary">
                    Configura la forma y la descripción del obstáculo u objeto, luego <strong>haz clic en cualquier casilla del mapa</strong> para colocarlo.
                  </p>

                  {/* Fondo Battlemap personalizado y Prefabs portátiles */}
                  <details className="rounded-sm border border-subtle bg-elevated/40 p-2.5">
                    <summary className="cursor-pointer font-semibold text-text-primary">
                      Imagen de fondo (Battlemap) y Prefabs JSON
                    </summary>
                    <div className="mt-2 space-y-2">
                      <input
                        ref={bgFileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleUploadBackground(e)}
                        className="visually-hidden"
                      />
                      <input
                        ref={prefabFileInputRef}
                        type="file"
                        accept=".json,application/json"
                        onChange={(e) => void handleImportMapPrefab(e)}
                        className="visually-hidden"
                      />
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => bgFileInputRef.current?.click()}
                          className="inline-flex min-h-8 items-center gap-1 rounded-sm border border-gold/50 bg-gold/15 px-2.5 text-[11px] font-semibold text-gold"
                        >
                          <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          Subir battlemap
                        </button>
                        {activeEncounter.backgroundImageDataUrl ? (
                          <button
                            type="button"
                            onClick={() =>
                              void updateEncounterWithUndo(activeEncounter, {
                                backgroundImageDataUrl: undefined,
                              })
                            }
                            className="min-h-8 rounded-sm border border-crimson/40 px-2.5 text-[11px] text-crimson"
                          >
                            Quitar fondo
                          </button>
                        ) : null}
                      </div>
                      {activeEncounter.backgroundImageDataUrl ? (
                        <div className="flex items-center gap-2">
                          <label htmlFor="bg-opacity-range" className="text-[11px] text-text-muted">
                            Opacidad ({Math.round((activeEncounter.backgroundOpacity ?? 0.65) * 100)}%)
                          </label>
                          <input
                            id="bg-opacity-range"
                            type="range"
                            min={0.1}
                            max={1}
                            step={0.05}
                            value={activeEncounter.backgroundOpacity ?? 0.65}
                            onChange={(e) =>
                              void updateEncounter(db, activeEncounter.id, {
                                backgroundOpacity: Number(e.target.value),
                              })
                            }
                            className="flex-1"
                          />
                        </div>
                      ) : null}
                      <div className="flex flex-wrap gap-1.5 border-t border-subtle pt-2">
                        <button
                          type="button"
                          onClick={() => void handleExportMapPrefab()}
                          className="inline-flex min-h-8 items-center gap-1 rounded-sm border border-subtle bg-surface px-2.5 text-[11px] hover:border-gold"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          Exportar Prefab JSON
                        </button>
                        <button
                          type="button"
                          onClick={() => prefabFileInputRef.current?.click()}
                          className="inline-flex min-h-8 items-center gap-1 rounded-sm border border-subtle bg-surface px-2.5 text-[11px] hover:border-gold"
                        >
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          Importar Prefab JSON
                        </button>
                      </div>
                    </div>
                  </details>

                  {/* Presets de elementos de interior (1 clic) */}
                  <details
                    open={activeEncounter.isInterior}
                    className="rounded-sm border border-amber-400/35 bg-amber-500/5 p-2.5"
                  >
                    <summary className="cursor-pointer font-semibold text-amber-200">
                      Elementos de interior ({INTERIOR_ELEMENT_PRESETS.length} plantillas rápidas)
                    </summary>
                    <div className="mt-2 space-y-2">
                      {activeEncounter.isInterior ? (
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => void fillInteriorBaseFloor('wood')}
                            className="min-h-7 rounded-sm border border-amber-500/40 bg-amber-900/40 px-2.5 text-[11px] font-medium text-amber-100 hover:bg-amber-900/60"
                          >
                            Rellenar suelo de madera
                          </button>
                          <button
                            type="button"
                            onClick={() => void fillInteriorBaseFloor('stone')}
                            className="min-h-7 rounded-sm border border-slate-400/40 bg-slate-700/50 px-2.5 text-[11px] font-medium text-slate-100 hover:bg-slate-700/70"
                          >
                            Rellenar suelo de piedra
                          </button>
                        </div>
                      ) : null}
                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                        {INTERIOR_ELEMENT_PRESETS.map((preset) => {
                          const isSelectedPreset =
                            terIcon === preset.icon &&
                            terTexture === preset.texture &&
                            terName === preset.defaultName;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              aria-pressed={isSelectedPreset}
                              onClick={() => applyInteriorPreset(preset)}
                              className={`flex items-center gap-1.5 rounded-sm border px-2 py-1.5 text-left text-[11px] font-medium transition-colors ${
                                isSelectedPreset
                                  ? 'border-gold bg-gold/20 text-gold'
                                  : 'border-subtle bg-surface text-text-primary hover:border-gold/60'
                              }`}
                            >
                              <span
                                style={{
                                  backgroundColor: preset.customColor,
                                  color: getContrastTextColor(preset.customColor),
                                }}
                                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-white/25"
                                aria-hidden="true"
                              >
                                <TerrainElementIconGlyph icon={preset.icon} className="h-3 w-3" />
                              </span>
                              <span className="truncate">{preset.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </details>

                  <div className="space-y-1.5">
                    <span className="block font-medium">Categoría del elemento</span>
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                      {TERRAIN_KIND_ORDER.map((k) => {
                        const active = terKind === k;
                        return (
                          <button
                            key={k}
                            type="button"
                            aria-pressed={active}
                            onClick={() => handleSelectTerrainKind(k)}
                            className={`min-h-8 rounded-sm border px-2 py-1 text-[11px] font-medium transition-colors ${
                              active
                                ? 'border-gold bg-gold/20 text-gold'
                                : 'border-subtle bg-surface text-text-muted hover:text-text-primary'
                            }`}
                          >
                            {TERRAIN_KIND_LABELS[k]}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="ter-name" className="mb-1 block font-medium">
                      Nombre (opcional)
                    </label>
                    <input
                      id="ter-name"
                      type="text"
                      value={terName}
                      onChange={(e) => setTerName(e.target.value)}
                      placeholder="Vacío = sin texto (ej. hierba, adoquín, suelo)"
                      className="min-h-9 w-full rounded-sm border border-subtle bg-canvas px-2.5"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label htmlFor="ter-shape" className="mb-1 block font-medium">
                        Forma
                      </label>
                      <select id="ter-shape" value={terShape} onChange={(e) => setTerShape(e.target.value as TerrainShape)} className="min-h-9 w-full rounded-sm border border-subtle bg-canvas px-2">
                        {(Object.keys(TERRAIN_SHAPE_LABELS) as TerrainShape[]).map((s) => (
                          <option key={s} value={s}>{TERRAIN_SHAPE_LABELS[s]}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="ter-icon" className="mb-1 block font-medium">
                        Icono del elemento
                      </label>
                      <select
                        id="ter-icon"
                        value={terIcon}
                        onChange={(e) => setTerIcon(e.target.value as TerrainElementIcon)}
                        className="min-h-9 w-full rounded-sm border border-subtle bg-canvas px-2"
                      >
                        {TERRAIN_ICON_KEYS.map((ic) => (
                          <option key={ic} value={ic}>{TERRAIN_ELEMENT_ICON_LABELS[ic]}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {terShape === 'rect' ? (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="ter-w" className="mb-1 block font-medium">Ancho (casillas)</label>
                        <input id="ter-w" type="number" min={1} max={15} value={terWidth} onChange={(e) => setTerWidth(Math.max(1, Number(e.target.value) || 1))} className="min-h-9 w-full rounded-sm border border-subtle bg-canvas px-2" />
                      </div>
                      <div>
                        <label htmlFor="ter-h" className="mb-1 block font-medium">Alto (casillas)</label>
                        <input id="ter-h" type="number" min={1} max={15} value={terHeight} onChange={(e) => setTerHeight(Math.max(1, Number(e.target.value) || 1))} className="min-h-9 w-full rounded-sm border border-subtle bg-canvas px-2" />
                      </div>
                    </div>
                  ) : terShape === 'circle' ? (
                    <div>
                      <label htmlFor="ter-r" className="mb-1 block font-medium">Radio (casillas)</label>
                      <input id="ter-r" type="number" min={1} max={8} value={terRadius} onChange={(e) => setTerRadius(Math.max(1, Number(e.target.value) || 1))} className="min-h-9 w-full rounded-sm border border-subtle bg-canvas px-2" />
                    </div>
                  ) : terShape === 'line' || terShape === 'cone' ? (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="ter-len" className="mb-1 block font-medium">Longitud (casillas)</label>
                        <input id="ter-len" type="number" min={2} max={16} value={terLength} onChange={(e) => setTerLength(Math.max(2, Number(e.target.value) || 3))} className="min-h-9 w-full rounded-sm border border-subtle bg-canvas px-2" />
                      </div>
                      <div>
                        <label htmlFor="ter-dir" className="mb-1 block font-medium">Dirección</label>
                        <select id="ter-dir" value={terDirection} onChange={(e) => setTerDirection(e.target.value as TerrainDirection)} className="min-h-9 w-full rounded-sm border border-subtle bg-canvas px-2">
                          {(Object.keys(TERRAIN_DIRECTION_LABELS) as TerrainDirection[]).map((d) => (
                            <option key={d} value={d}>{TERRAIN_DIRECTION_LABELS[d]}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ) : null}

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label htmlFor="ter-cover" className="mb-1 block font-medium">Cobertura</label>
                      <select id="ter-cover" value={terCover} onChange={(e) => setTerCover(e.target.value as CoverLevel)} className="min-h-9 w-full rounded-sm border border-subtle bg-canvas px-2">
                        {(Object.keys(COVER_LEVEL_LABELS) as CoverLevel[]).map((cv) => (
                          <option key={cv} value={cv}>{COVER_LEVEL_LABELS[cv]}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="ter-tone" className="mb-1 block font-medium">Material base</label>
                      <select
                        id="ter-tone"
                        value={terTone}
                        onChange={(e) => {
                          const nextTone = e.target.value as TerrainColorTone;
                          setTerTone(nextTone);
                          setTerCustomColor(DEFAULT_TERRAIN_TONE_HEX[nextTone]);
                        }}
                        className="min-h-9 w-full rounded-sm border border-subtle bg-canvas px-2"
                      >
                        <option value="stone">Piedra</option>
                        <option value="wood">Madera</option>
                        <option value="water">Agua</option>
                        <option value="fire">Fuego / Lava</option>
                        <option value="arcane">Arcano / Rúnico</option>
                        <option value="nature">Naturaleza / Maleza</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-2 rounded-sm border border-subtle bg-elevated/40 p-2.5">
                    <ColorSwatchPicker
                      id="ter-custom-color"
                      label="Color del obstáculo / terreno"
                      value={terCustomColor}
                      onChange={setTerCustomColor}
                    />
                    <div className="space-y-1">
                      <span className="block text-[11px] font-medium text-text-muted">
                        Textura del terreno
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {TERRAIN_TEXTURE_KEYS.map((tex) => {
                          const selected = terTexture === tex;
                          return (
                            <button
                              key={tex}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => setTerTexture(tex)}
                              className={`flex flex-col items-center gap-1 rounded-sm border p-1 transition-colors ${
                                selected
                                  ? 'border-gold bg-gold/15 ring-1 ring-gold'
                                  : 'border-subtle bg-surface hover:border-text-muted'
                              }`}
                            >
                              <span
                                style={getTerrainTextureStyle(terCustomColor, tex)}
                                className="block h-5 w-full rounded border"
                                aria-hidden="true"
                              />
                              <span className="truncate text-[10px] font-medium text-text-primary">
                                {TERRAIN_TEXTURE_LABELS[tex]}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <input type="checkbox" checked={terBlocks} onChange={(e) => setTerBlocks(e.target.checked)} className="h-3.5 w-3.5" />
                      <span>Bloquea paso</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <input type="checkbox" checked={terDifficult} onChange={(e) => setTerDifficult(e.target.checked)} className="h-3.5 w-3.5" />
                      <span>Terreno difícil (×2)</span>
                    </label>
                    <select aria-label="Visibilidad del terreno" value={terVis} onChange={(e) => setTerVis(e.target.value as Visibility)} className="rounded border border-subtle bg-canvas px-2 py-0.5 text-[11px]">
                      <option value="public">Visible</option>
                      <option value="dm_only">Solo DM</option>
                    </select>
                  </div>

                  {terKind !== 'ground' ? (
                    <div className="space-y-2 rounded-sm border border-amber-400/35 bg-amber-500/10 p-2.5">
                      <label className="flex cursor-pointer items-center gap-2 font-medium text-amber-200">
                        <input
                          type="checkbox"
                          checked={terHasInterior}
                          onChange={(e) => setTerHasInterior(e.target.checked)}
                          className="h-3.5 w-3.5"
                        />
                        <DoorOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Crear mapa interior al colocar (cuadrícula secundaria)</span>
                      </label>
                      {terHasInterior ? (
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label htmlFor="ter-int-cols" className="mb-0.5 block text-[10px] text-text-muted">
                              Columnas interior (6–40)
                            </label>
                            <input
                              id="ter-int-cols"
                              type="number"
                              min={6}
                              max={40}
                              value={terInteriorCols}
                              onChange={(e) =>
                                setTerInteriorCols(Math.max(6, Math.min(40, Number(e.target.value) || 10)))
                              }
                              className="min-h-8 w-full rounded border border-subtle bg-canvas px-2 text-xs"
                            />
                          </div>
                          <div>
                            <label htmlFor="ter-int-rows" className="mb-0.5 block text-[10px] text-text-muted">
                              Filas interior (6–30)
                            </label>
                            <input
                              id="ter-int-rows"
                              type="number"
                              min={6}
                              max={30}
                              value={terInteriorRows}
                              onChange={(e) =>
                                setTerInteriorRows(Math.max(6, Math.min(30, Number(e.target.value) || 8)))
                              }
                              className="min-h-8 w-full rounded border border-subtle bg-canvas px-2 text-xs"
                            />
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  <div>
                    <label htmlFor="ter-desc" className="mb-1 block font-medium">
                      Texto descriptivo (visible al inspeccionar)
                    </label>
                    <textarea
                      id="ter-desc"
                      rows={3}
                      value={terDesc}
                      onChange={(e) => setTerDesc(e.target.value)}
                      placeholder="Describe qué ven los jugadores, cómo pueden interactuar o qué pista oculta..."
                      className="w-full rounded-sm border border-subtle bg-canvas p-2 text-xs"
                    />
                  </div>

                  <div>
                    <label htmlFor="ter-dm-notes" className="mb-1 block font-medium text-crimson">
                      Notas secretas DM (opcional, jamás se exportan)
                    </label>
                    <textarea
                      id="ter-dm-notes"
                      rows={2}
                      value={terDmNotes}
                      onChange={(e) => setTerDmNotes(e.target.value)}
                      placeholder="Ej. Trampa CD 14, botón secreto bajo la base..."
                      className="w-full rounded-sm border border-crimson/40 bg-canvas p-2 text-xs"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => handleChangeTool('place_terrain')}
                    className={`min-h-9 w-full rounded-sm font-semibold ${
                      activeTool === 'place_terrain'
                        ? 'border border-emerald bg-emerald/20 text-emerald'
                        : 'bg-gold text-white hover:opacity-90'
                    }`}
                  >
                    {activeTool === 'place_terrain'
                      ? 'Modo colocación activo — Pulsa el mapa'
                      : 'Activar modo colocar en mapa'}
                  </button>
                </div>
              ) : sideTab === 'dice' ? (
                <div className="space-y-3 text-xs">
                  <form onSubmit={(e) => void handleFreeDiceRoll(e)} className="space-y-2 rounded-sm border border-subtle bg-elevated/60 p-3">
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        aria-label="Etiqueta de tirada"
                        value={diceLabel}
                        onChange={(e) => setDiceLabel(e.target.value)}
                        placeholder="Ej. Bola de fuego, Percepción..."
                        className="min-h-9 rounded-sm border border-subtle bg-canvas px-2 text-xs"
                      />
                      <input
                        type="text"
                        aria-label="Expresión de dados"
                        value={diceExpr}
                        onChange={(e) => setDiceExpr(e.target.value)}
                        placeholder="1d20+5, 2d6+3, 8d6"
                        className="min-h-9 rounded-sm border border-subtle bg-canvas px-2 font-mono text-xs"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <select
                        aria-label="Modo de tirada"
                        value={diceMode}
                        onChange={(e) => setDiceMode(e.target.value as InitiativeRollMode)}
                        className="min-h-8 rounded-sm border border-subtle bg-canvas px-2 text-xs"
                      >
                        <option value="normal">Normal</option>
                        <option value="advantage">Ventaja</option>
                        <option value="disadvantage">Desventaja</option>
                      </select>
                      {canEdit ? (
                        <label className="flex cursor-pointer items-center gap-1.5 text-crimson">
                          <input
                            type="checkbox"
                            checked={diceSecret}
                            onChange={(e) => setDiceSecret(e.target.checked)}
                          />
                          <span>Secreto DM</span>
                        </label>
                      ) : null}
                      <button
                        type="submit"
                        className="inline-flex min-h-8 items-center gap-1 rounded-sm bg-gold px-3 font-semibold text-white"
                      >
                        <Dices className="h-3.5 w-3.5" aria-hidden="true" />
                        Tirar
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1 pt-1">
                      {['1d20', '1d4', '1d6', '1d8', '1d10', '1d12', '2d6', '8d6'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setDiceExpr(preset)}
                          className="rounded border border-subtle bg-surface px-2 py-0.5 font-mono text-[10px] hover:border-gold"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </form>

                  <div className="space-y-1.5">
                    <h3 className="font-semibold text-text-primary">Historial de tiradas</h3>
                    {visibleDiceLogs.length === 0 ? (
                      <p className="text-text-muted">Sin tiradas registradas aún.</p>
                    ) : (
                      <ul className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                        {visibleDiceLogs.map((r) => (
                          <li
                            key={r.id}
                            className={`flex items-center justify-between gap-2 rounded-sm border px-2.5 py-1.5 ${
                              r.isSecretDmRoll
                                ? 'border-crimson/40 bg-crimson/10'
                                : 'border-subtle bg-elevated/40'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="truncate font-medium text-text-primary">
                                {r.label}{' '}
                                {r.isSecretDmRoll ? (
                                  <span className="text-[10px] font-bold text-crimson">[SECRETO]</span>
                                ) : null}
                              </p>
                              <p className="font-mono text-[10px] text-text-muted">
                                {r.expression} [{r.rolls.join(', ')}]
                                {r.modifier !== 0 ? ` ${formatModifier(r.modifier)}` : ''}
                              </p>
                            </div>
                            <span className="font-mono text-base font-bold text-gold">{r.total}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold text-gold">
                      Registro de Combate ({(activeEncounter.combatLog ?? []).length})
                    </h3>
                    {canEdit ? (
                      <button
                        type="button"
                        onClick={() =>
                          void exportCombatLogToSession(db, activeEncounter.id).then((sess) => {
                            if (sess) {
                              onNotify(`Registro exportado a Sesión #${sess.sessionNumber}: "${sess.title}".`);
                            }
                          })
                        }
                        className="min-h-8 rounded-sm border border-gold/50 bg-gold/15 px-2.5 text-[11px] font-semibold text-gold hover:bg-gold/25"
                      >
                        Enviar al Diario de Sesiones
                      </button>
                    ) : null}
                  </div>
                  <p className="text-[11px] text-text-muted">
                    Atajos DM: <kbd className="rounded border border-subtle px-1">Alt+N</kbd> sig. turno · <kbd className="rounded border border-subtle px-1">Alt+P</kbd> turno ant. · <kbd className="rounded border border-subtle px-1">Ctrl+Z</kbd>/<kbd className="rounded border border-subtle px-1">Y</kbd> deshacer/rehacer.
                  </p>
                  {(activeEncounter.combatLog ?? []).length === 0 ? (
                    <p className="text-text-muted">Aún no hay eventos registrados en este combate.</p>
                  ) : (
                    <ul className="max-h-96 space-y-1.5 overflow-y-auto pr-1">
                      {(activeEncounter.combatLog ?? []).toReversed().map((entry) => (
                        <li
                          key={entry.id}
                          className={`rounded-sm border px-2.5 py-1.5 ${
                            entry.kind === 'concentration'
                              ? 'border-arcane/50 bg-arcane/10 text-arcane'
                              : entry.kind === 'hp'
                                ? 'border-crimson/40 bg-crimson/10 text-text-primary'
                                : entry.kind === 'condition'
                                  ? 'border-amber-400/40 bg-amber-500/10 text-amber-100'
                                  : 'border-subtle bg-elevated/40 text-text-primary'
                          }`}
                        >
                          <span className="mr-1.5 font-mono text-[10px] font-bold text-gold">
                            R{entry.round}
                          </span>
                          <span>{entry.text}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </aside>
          </div>
        </>
      ) : null}
    </div>
  );
}
