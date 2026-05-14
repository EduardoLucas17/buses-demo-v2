import type {
  KioskMallaCellNormalized,
  KioskMallaTableRowNormalized,
} from '@/src/domain/booking/seatMapMallaNormalized';

export type MergeOmit = 'omit';
export type MergeLeader = { rowspan: number; colspan: number };
/** `omit` = cubierta por colspan/rowspan vecino; `hide` = hueco sin icono (WC duplicado del template); objeto = líder del merge */
export type MergeSlot = MergeLeader | MergeOmit | 'hide' | undefined;

export function isMergeLeader(slot: MergeSlot): slot is MergeLeader {
  return (
    typeof slot === 'object' &&
    slot !== null &&
    'rowspan' in slot &&
    typeof (slot as MergeLeader).rowspan === 'number' &&
    typeof (slot as MergeLeader).colspan === 'number' &&
    (slot as MergeLeader).rowspan > 0 &&
    (slot as MergeLeader).colspan > 0
  );
}

export type MergeGroup = 'stairs' | 'bathroom';

function bathroomLike(cell: KioskMallaCellNormalized): boolean {
  const t = (cell.cellType || '').trim().toLowerCase();
  const tc = (cell.typeClass || '').trim().toLowerCase();
  return (
    t === 'bathroom' ||
    t === 'wc' ||
    t.includes('bath') ||
    tc.includes('bath') ||
    tc.includes('wc') ||
    tc.includes('o_bus_c_bath') ||
    tc.includes('o_m_type_bath')
  );
}

/** Escaleras (`stairs` + `stairContinuation`) comparten grupo; baños (`bathroom`) otro. */
export function mergeGroup(cell: KioskMallaCellNormalized): MergeGroup | null {
  if (cell.stairContinuation) return 'stairs';
  const t = (cell.cellType || '').trim().toLowerCase();
  if (t === 'stairs') return 'stairs';
  if (bathroomLike(cell)) return 'bathroom';
  return null;
}

function buildGrid(tableRows: KioskMallaTableRowNormalized[]): (KioskMallaCellNormalized | null)[][] {
  const numCols = Math.max(0, ...tableRows.map(tr => tr.cells.length));
  return tableRows.map(tr => {
    const cells = tr.cells;
    const row: (KioskMallaCellNormalized | null)[] = [...cells];
    while (row.length < numCols) row.push(null);
    return row;
  });
}

type Coord = { r: number; c: number };

function neighbors4(r: number, c: number, rows: number, cols: number): Coord[] {
  const out: Coord[] = [];
  if (r > 0) out.push({ r: r - 1, c });
  if (r + 1 < rows) out.push({ r: r + 1, c });
  if (c > 0) out.push({ r, c: c - 1 });
  if (c + 1 < cols) out.push({ r, c: c + 1 });
  return out;
}

/**
 * Baño: **una sola** fusión horizontal de 2 celdas (`colspan 2`) por componente conexo.
 * El resto de celdas WC del mismo bloque (p. ej. segunda fila de un 2×2) se pintan como hueco
 * (`hide`) para que no salgan 4 iconos ni un rectángulo 2×2 unificado.
 */
function mergeBathroomSingleHorizontalPair(slots: MergeSlot[][], comp: Coord[]): void {
  if (comp.length <= 1) return;

  const keySet = new Set(comp.map(p => `${p.r},${p.c}`));
  const sorted = [...comp].sort((a, b) => a.r - b.r || a.c - b.c);

  for (const p of sorted) {
    const rightKey = `${p.r},${p.c + 1}`;
    if (!keySet.has(rightKey)) continue;

    slots[p.r][p.c] = { rowspan: 1, colspan: 2 };
    slots[p.r][p.c + 1] = 'omit';
    for (const q of comp) {
      const isLeader = q.r === p.r && (q.c === p.c || q.c === p.c + 1);
      if (!isLeader) {
        slots[q.r][q.c] = 'hide';
      }
    }
    return;
  }

  for (const q of comp) {
    slots[q.r][q.c] = 'hide';
  }
}

/**
 * Etiqueta componentes 4-vecinos del mismo grupo.
 * Escaleras: fusiona solo si el bounding box es un rectángulo lleno.
 * Baño: fusiona solo **pares horizontales** en cada fila (colspan 2), nunca bloques 2×2 grandes.
 */
export function computeMallaMergeSlots(tableRows: KioskMallaTableRowNormalized[]): {
  numRows: number;
  numCols: number;
  grid: (KioskMallaCellNormalized | null)[][];
  slots: MergeSlot[][];
} {
  if (!tableRows.length) {
    return { numRows: 0, numCols: 0, grid: [], slots: [] };
  }

  const grid = buildGrid(tableRows);
  const numRows = grid.length;
  const numCols = numRows ? grid[0].length : 0;

  const slots: MergeSlot[][] = Array.from({ length: numRows }, () =>
    Array.from({ length: numCols }, (): MergeSlot => undefined)
  );

  const visited = Array.from({ length: numRows }, () => Array(numCols).fill(false));

  for (let r = 0; r < numRows; r++) {
    for (let c = 0; c < numCols; c++) {
      if (visited[r][c]) continue;
      const cell = grid[r][c];
      const g = cell ? mergeGroup(cell) : null;
      if (!cell || !g) {
        visited[r][c] = true;
        continue;
      }

      const stack: Coord[] = [{ r, c }];
      const comp: Coord[] = [];
      visited[r][c] = true;

      while (stack.length) {
        const cur = stack.pop()!;
        comp.push(cur);
        for (const n of neighbors4(cur.r, cur.c, numRows, numCols)) {
          if (visited[n.r][n.c]) continue;
          const nc = grid[n.r][n.c];
          const ng = nc ? mergeGroup(nc) : null;
          if (ng === g) {
            visited[n.r][n.c] = true;
            stack.push(n);
          }
        }
      }

      if (comp.length <= 1) continue;

      if (g === 'bathroom') {
        mergeBathroomSingleHorizontalPair(slots, comp);
        continue;
      }

      let minR = numRows,
        maxR = -1,
        minC = numCols,
        maxC = -1;
      for (const p of comp) {
        minR = Math.min(minR, p.r);
        maxR = Math.max(maxR, p.r);
        minC = Math.min(minC, p.c);
        maxC = Math.max(maxC, p.c);
      }
      const w = maxC - minC + 1;
      const h = maxR - minR + 1;
      if (comp.length !== w * h) continue;

      let fullRect = true;
      outer: for (let rr = minR; rr <= maxR; rr++) {
        for (let cc = minC; cc <= maxC; cc++) {
          const gc = grid[rr][cc];
          const gg = gc ? mergeGroup(gc) : null;
          if (gg !== g) {
            fullRect = false;
            break outer;
          }
        }
      }
      if (!fullRect) continue;

      slots[minR][minC] = { rowspan: h, colspan: w };
      for (let rr = minR; rr <= maxR; rr++) {
        for (let cc = minC; cc <= maxC; cc++) {
          if (rr === minR && cc === minC) continue;
          slots[rr][cc] = 'omit';
        }
      }
    }
  }

  return { numRows, numCols, grid, slots };
}
