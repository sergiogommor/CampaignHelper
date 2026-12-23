import {
  type AoeShape,
  type EncounterCombatant,
  type EncounterTerrainItem,
  GRID_CELLS_BY_SIZE,
} from './schemas.ts';

export interface GridPoint {
  x: number;
  y: number;
}

export function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function parseCellKey(key: string): GridPoint | null {
  const parts = key.split(',');
  if (parts.length !== 2) return null;
  const x = Number(parts[0]);
  const y = Number(parts[1]);
  if (!Number.isInteger(x) || !Number.isInteger(y)) return null;
  return { x, y };
}

export function columnLabel(x: number): string {
  let n = x;
  let result = '';
  do {
    result = String.fromCharCode(65 + (n % 26)) + result;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return result;
}

function inBounds(x: number, y: number, cols: number, rows: number): boolean {
  return x >= 0 && y >= 0 && x < cols && y < rows;
}

function bresenhamLine(x0: number, y0: number, x1: number, y1: number): GridPoint[] {
  const points: GridPoint[] = [];
  let cx = x0;
  let cy = y0;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  for (let guard = 0; guard < 120; guard += 1) {
    points.push({ x: cx, y: cy });
    if (cx === x1 && cy === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      cx += sx;
    }
    if (e2 < dx) {
      err += dx;
      cy += sy;
    }
  }
  return points;
}

/**
 * Calcula las casillas ocupadas por un obstáculo, objeto o área del terreno
 * según su forma geométrica: single, rect, circle, line o cone.
 */
export function getTerrainOccupiedCells(
  item: Pick<
    EncounterTerrainItem,
    'shape' | 'x' | 'y' | 'width' | 'height' | 'radius' | 'endX' | 'endY' | 'length' | 'direction'
  >,
  cols: number,
  rows: number,
): GridPoint[] {
  const seen = new Set<string>();
  const out: GridPoint[] = [];
  const pushIfValid = (px: number, py: number) => {
    if (!inBounds(px, py, cols, rows)) return;
    const k = cellKey(px, py);
    if (!seen.has(k)) {
      seen.add(k);
      out.push({ x: px, y: py });
    }
  };

  if (item.shape === 'single') {
    pushIfValid(item.x, item.y);
    return out;
  }

  if (item.shape === 'rect') {
    const w = Math.max(1, item.width);
    const h = Math.max(1, item.height);
    for (let dy = 0; dy < h; dy += 1) {
      for (let dx = 0; dx < w; dx += 1) {
        pushIfValid(item.x + dx, item.y + dy);
      }
    }
    return out;
  }

  if (item.shape === 'circle') {
    const r = Math.max(1, item.radius);
    const rSq = r * r + 0.25;
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        if (dx * dx + dy * dy <= rSq) {
          pushIfValid(item.x + dx, item.y + dy);
        }
      }
    }
    return out;
  }

  if (item.shape === 'line') {
    const targetX = item.endX ?? item.x;
    const targetY = item.endY ?? item.y;
    for (const p of bresenhamLine(item.x, item.y, targetX, targetY)) {
      pushIfValid(p.x, p.y);
    }
    return out;
  }

  // cone: abanico direccional con apertura estándar D&D (|perp| <= step)
  const len = Math.max(1, item.length);
  for (let step = 0; step < len; step += 1) {
    const halfSpread = Math.floor(step / 2);
    for (let perp = -halfSpread; perp <= halfSpread; perp += 1) {
      if (item.direction === 'east') {
        pushIfValid(item.x + step, item.y + perp);
      } else if (item.direction === 'west') {
        pushIfValid(item.x - step, item.y + perp);
      } else if (item.direction === 'south') {
        pushIfValid(item.x + perp, item.y + step);
      } else {
        pushIfValid(item.x + perp, item.y - step);
      }
    }
  }
  return out;
}

export function getCombatantOccupiedCells(
  combatant: Pick<EncounterCombatant, 'gridX' | 'gridY' | 'size'>,
): GridPoint[] {
  if (combatant.gridX === undefined || combatant.gridY === undefined) {
    return [];
  }
  const footprint = GRID_CELLS_BY_SIZE[combatant.size];
  const cells: GridPoint[] = [];
  for (let dy = 0; dy < footprint; dy += 1) {
    for (let dx = 0; dx < footprint; dx += 1) {
      cells.push({ x: combatant.gridX + dx, y: combatant.gridY + dy });
    }
  }
  return cells;
}

/**
 * Un token u objeto se considera oculto por la niebla de guerra cuando la niebla
 * está activa y todas las casillas que ocupa están cubiertas por `fogSet`.
 */
export function isEntityHiddenByFog(
  cells: ReadonlyArray<GridPoint>,
  fogEnabled: boolean,
  fogSet: ReadonlySet<string>,
): boolean {
  if (!fogEnabled || cells.length === 0) return false;
  return cells.every((c) => fogSet.has(cellKey(c.x, c.y)));
}

export function getBrushCells(
  centerX: number,
  centerY: number,
  brushSize: 1 | 3 | 5,
  cols: number,
  rows: number,
): string[] {
  const half = Math.floor(brushSize / 2);
  const out: string[] = [];
  for (let dy = -half; dy <= half; dy += 1) {
    for (let dx = -half; dx <= half; dx += 1) {
      const px = centerX + dx;
      const py = centerY + dy;
      if (inBounds(px, py, cols, rows)) {
        out.push(cellKey(px, py));
      }
    }
  }
  return out;
}

/**
 * Distancia táctica estándar en cuadrícula (norma Chebyshev: 1 casilla = 5 pies / 1,5 m).
 */
export function measureGridDistanceFt(
  a: GridPoint,
  b: GridPoint,
  cellSizeFt = 5,
): { cells: number; feet: number; meters: number } {
  const cells = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  const feet = cells * cellSizeFt;
  const meters = Math.round(cells * 1.5 * 10) / 10;
  return { cells, feet, meters };
}

export function calculateMoveCost(params: {
  from: GridPoint;
  to: GridPoint;
  footprint: number;
  cols: number;
  rows: number;
  cellSizeFt: number;
  difficultSet: ReadonlySet<string>;
  blockingSet: ReadonlySet<string>;
}): { distanceFt: number; moveCostFt: number; blocked: boolean; entersDifficult: boolean } {
  const { from, to, footprint, cols, rows, cellSizeFt, difficultSet, blockingSet } = params;
  if (to.x < 0 || to.y < 0 || to.x + footprint > cols || to.y + footprint > rows) {
    return { distanceFt: 0, moveCostFt: 0, blocked: true, entersDifficult: false };
  }

  // Comprobar si la huella de destino choca con obstáculo sólido
  for (let dy = 0; dy < footprint; dy += 1) {
    for (let dx = 0; dx < footprint; dx += 1) {
      if (blockingSet.has(cellKey(to.x + dx, to.y + dy))) {
        return { distanceFt: 0, moveCostFt: 0, blocked: true, entersDifficult: false };
      }
    }
  }

  const line = bresenhamLine(from.x, from.y, to.x, to.y);
  let moveCostFt = 0;
  let entersDifficult = false;
  for (let i = 1; i < line.length; i += 1) {
    const p = line[i];
    const isDiff = difficultSet.has(cellKey(p.x, p.y));
    if (isDiff) entersDifficult = true;
    moveCostFt += isDiff ? cellSizeFt * 2 : cellSizeFt;
  }

  const distanceFt = measureGridDistanceFt(from, to, cellSizeFt).feet;
  return { distanceFt, moveCostFt, blocked: false, entersDifficult };
}

export function findNearestFreeCell(params: {
  preferredX: number;
  preferredY: number;
  footprint: number;
  cols: number;
  rows: number;
  blockedOrOccupied: ReadonlySet<string>;
}): GridPoint {
  const { preferredX, preferredY, footprint, cols, rows, blockedOrOccupied } = params;
  const maxX = Math.max(0, cols - footprint);
  const maxY = Math.max(0, rows - footprint);
  const clampX = Math.max(0, Math.min(maxX, preferredX));
  const clampY = Math.max(0, Math.min(maxY, preferredY));

  const fits = (ox: number, oy: number): boolean => {
    if (ox < 0 || oy < 0 || ox > maxX || oy > maxY) return false;
    for (let dy = 0; dy < footprint; dy += 1) {
      for (let dx = 0; dx < footprint; dx += 1) {
        if (blockedOrOccupied.has(cellKey(ox + dx, oy + dy))) {
          return false;
        }
      }
    }
    return true;
  };

  if (fits(clampX, clampY)) return { x: clampX, y: clampY };

  const maxRadius = Math.max(cols, rows);
  for (let r = 1; r <= maxRadius; r += 1) {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const cx = clampX + dx;
        const cy = clampY + dy;
        if (fits(cx, cy)) return { x: cx, y: cy };
      }
    }
  }
  return { x: clampX, y: clampY };
}

/**
 * Regla D&D 2024: una criatura está Maltrecha (Bloodied) cuando tiene
 * la mitad de sus PG máximos o menos (y sigue con más de 0 PG).
 */
export function isBloodied(hpCurrent: number, hpMax: number): boolean {
  return hpCurrent > 0 && hpCurrent <= Math.floor(hpMax / 2);
}

/**
 * Regla D&D 2024: CD de salvación de Constitución para mantener Concentración.
 */
export function concentrationSaveDc(damageTaken: number): number {
  return Math.min(30, Math.max(10, Math.floor(damageTaken / 2)));
}

export function buildAllFogCells(cols: number, rows: number): string[] {
  const out: string[] = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      out.push(cellKey(x, y));
    }
  }
  return out;
}

/**
 * Calcula las casillas afectadas por una plantilla de área de conjuro (AoE)
 * en D&D 5e / 2024: esfera, cubo, cono o línea.
 */
export function computeAoeCells(params: {
  shape: AoeShape;
  origin: GridPoint;
  target: GridPoint;
  sizeFt: number;
  cellSizeFt: number;
  cols: number;
  rows: number;
}): GridPoint[] {
  const { shape, origin, target, sizeFt, cellSizeFt, cols, rows } = params;
  const radiusCells = Math.max(1, Math.round(sizeFt / Math.max(1, cellSizeFt)));
  const seen = new Set<string>();
  const out: GridPoint[] = [];

  const pushIfValid = (px: number, py: number) => {
    if (!inBounds(px, py, cols, rows)) return;
    const k = cellKey(px, py);
    if (!seen.has(k)) {
      seen.add(k);
      out.push({ x: px, y: py });
    }
  };

  if (shape === 'sphere') {
    const rSq = radiusCells * radiusCells + 0.25;
    for (let dy = -radiusCells; dy <= radiusCells; dy += 1) {
      for (let dx = -radiusCells; dx <= radiusCells; dx += 1) {
        if (dx * dx + dy * dy <= rSq) {
          pushIfValid(origin.x + dx, origin.y + dy);
        }
      }
    }
    return out;
  }

  if (shape === 'cube') {
    const stepX = target.x < origin.x ? -1 : 1;
    const stepY = target.y < origin.y ? -1 : 1;
    for (let iy = 0; iy < radiusCells; iy += 1) {
      for (let ix = 0; ix < radiusCells; ix += 1) {
        pushIfValid(origin.x + ix * stepX, origin.y + iy * stepY);
      }
    }
    return out;
  }

  if (shape === 'line') {
    const dx = target.x - origin.x;
    const dy = target.y - origin.y;
    const norm = Math.hypot(dx, dy);
    const endX =
      norm === 0
        ? origin.x + radiusCells
        : Math.round(origin.x + (dx / norm) * (radiusCells - 1));
    const endY =
      norm === 0
        ? origin.y
        : Math.round(origin.y + (dy / norm) * (radiusCells - 1));
    for (const p of bresenhamLine(origin.x, origin.y, endX, endY)) {
      pushIfValid(p.x, p.y);
    }
    return out;
  }

  // cone: abanico direccional orientado al eje dominante desde origin -> target
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const dir: 'east' | 'west' | 'south' | 'north' =
    Math.abs(dx) >= Math.abs(dy)
      ? dx >= 0
        ? 'east'
        : 'west'
      : dy >= 0
        ? 'south'
        : 'north';

  for (let step = 0; step < radiusCells; step += 1) {
    const halfSpread = Math.floor(step / 2);
    for (let perp = -halfSpread; perp <= halfSpread; perp += 1) {
      if (dir === 'east') pushIfValid(origin.x + step, origin.y + perp);
      else if (dir === 'west') pushIfValid(origin.x - step, origin.y + perp);
      else if (dir === 'south') pushIfValid(origin.x + perp, origin.y + step);
      else pushIfValid(origin.x + perp, origin.y - step);
    }
  }
  return out;
}

/**
 * Calcula las casillas visibles por los personajes jugables (LoS) mediante trazado de rayos
 * Bresenham, revelando la cara de los muros sólidos y bloqueando la visión detrás de ellos.
 */
export function computePartyLineOfSightCells(params: {
  pcs: ReadonlyArray<Pick<EncounterCombatant, 'gridX' | 'gridY' | 'size'>>;
  radiusCells: number;
  cols: number;
  rows: number;
  blockingSet: ReadonlySet<string>;
}): Set<string> {
  const { pcs, radiusCells, cols, rows, blockingSet } = params;
  const revealed = new Set<string>();
  const r = Math.max(1, Math.min(24, Math.floor(radiusCells)));

  for (const pc of pcs) {
    const occupied = getCombatantOccupiedCells(pc);
    for (const origin of occupied) {
      const originKey = cellKey(origin.x, origin.y);
      if (inBounds(origin.x, origin.y, cols, rows)) {
        revealed.add(originKey);
      }

      const minX = Math.max(0, origin.x - r);
      const maxX = Math.min(cols - 1, origin.x + r);
      const minY = Math.max(0, origin.y - r);
      const maxY = Math.min(rows - 1, origin.y + r);

      for (let ty = minY; ty <= maxY; ty += 1) {
        for (let tx = minX; tx <= maxX; tx += 1) {
          const ray = bresenhamLine(origin.x, origin.y, tx, ty);
          for (let i = 0; i < ray.length; i += 1) {
            const p = ray[i];
            if (!inBounds(p.x, p.y, cols, rows)) break;
            const k = cellKey(p.x, p.y);
            revealed.add(k);
            if (i > 0 && blockingSet.has(k)) {
              // Revela la cara del obstáculo/muro pero corta la visión detrás
              break;
            }
          }
        }
      }
    }
  }

  return revealed;
}

/**
 * Traza la ruta de movimiento entre la posición actual y destino,
 * devolviendo coste en pies (terreno difícil ×2) y enemigos que podrían
 * realizar un Ataque de Oportunidad al abandonar su alcance adyacente.
 */
export function traceMovementPath(params: {
  mover: Pick<EncounterCombatant, 'id' | 'kind' | 'gridX' | 'gridY' | 'size'>;
  to: GridPoint;
  allCombatants: ReadonlyArray<EncounterCombatant>;
  cols: number;
  rows: number;
  cellSizeFt: number;
  difficultSet: ReadonlySet<string>;
  blockingSet: ReadonlySet<string>;
}): {
  path: GridPoint[];
  distanceFt: number;
  moveCostFt: number;
  blocked: boolean;
  entersDifficult: boolean;
  opportunityAttackers: string[];
} {
  const { mover, to, allCombatants, cols, rows, cellSizeFt, difficultSet, blockingSet } = params;
  if (mover.gridX === undefined || mover.gridY === undefined) {
    return {
      path: [to],
      distanceFt: 0,
      moveCostFt: 0,
      blocked: false,
      entersDifficult: false,
      opportunityAttackers: [],
    };
  }

  const from: GridPoint = { x: mover.gridX, y: mover.gridY };
  const footprint = GRID_CELLS_BY_SIZE[mover.size];
  const cost = calculateMoveCost({
    from,
    to,
    footprint,
    cols,
    rows,
    cellSizeFt,
    difficultSet,
    blockingSet,
  });

  const path = bresenhamLine(from.x, from.y, to.x, to.y);
  const startCells = getCombatantOccupiedCells(mover);
  const endCells = getCombatantOccupiedCells({ gridX: to.x, gridY: to.y, size: mover.size });

  const minChebyshev = (aList: ReadonlyArray<GridPoint>, bList: ReadonlyArray<GridPoint>): number => {
    let best = Number.POSITIVE_INFINITY;
    for (const a of aList) {
      for (const b of bList) {
        const d = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
        if (d < best) best = d;
      }
    }
    return best;
  };

  const opportunityAttackers: string[] = [];
  if (!cost.blocked && path.length > 1) {
    const moverIsMonster = mover.kind === 'monster';
    for (const other of allCombatants) {
      if (other.id === mover.id || other.hpCurrent <= 0) continue;
      if ((other.kind === 'monster') === moverIsMonster) continue;
      const otherCells = getCombatantOccupiedCells(other);
      if (otherCells.length === 0) continue;
      const startedAdjacent = minChebyshev(startCells, otherCells) <= 1;
      const endedAdjacent = minChebyshev(endCells, otherCells) <= 1;
      if (startedAdjacent && !endedAdjacent) {
        opportunityAttackers.push(other.name);
      }
    }
  }

  return {
    path,
    distanceFt: cost.distanceFt,
    moveCostFt: cost.moveCostFt,
    blocked: cost.blocked,
    entersDifficult: cost.entersDifficult,
    opportunityAttackers,
  };
}
