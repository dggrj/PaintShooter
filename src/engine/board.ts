import type { Lane, Picture, SealRule } from './types';

/**
 * Board state + the core rules.
 *
 * Landing rule ("innermost match"): a shot enters its lane from the edge and
 * may travel over empty cells until the first painted cell. Among those
 * reachable cells whose TARGET colour equals the shot colour, it lands on the
 * one nearest the image centre (ties go to the cell farther from the shooter).
 * Every painted pixel is therefore correct; the only way to fail is sealing a
 * cell off from all four sides.
 */
export class Board {
  readonly w: number;
  readonly h: number;
  readonly target: Uint8Array;
  readonly colors: number;
  readonly painted: Uint8Array;
  remaining: number;
  readonly remainingByColor: number[];
  /** Empty pixels that can never be reached again (only under the 'continue' rule). */
  readonly holes: Uint8Array;
  holeCount = 0;

  /** x of first painted cell scanning from the left, per row (w if none). */
  readonly fromLeft: Int32Array;
  /** x of first painted cell scanning from the right, per row (-1 if none). */
  readonly fromRight: Int32Array;
  /** y of first painted cell scanning from the top, per column (h if none). */
  readonly fromTop: Int32Array;
  /** y of first painted cell scanning from the bottom, per column (-1 if none). */
  readonly fromBottom: Int32Array;

  constructor(pic: Pick<Picture, 'w' | 'h' | 'pixels' | 'palette'>) {
    this.w = pic.w;
    this.h = pic.h;
    this.target = pic.pixels;
    this.colors = pic.palette.length;
    this.painted = new Uint8Array(this.w * this.h);
    this.remaining = this.w * this.h;
    this.holes = new Uint8Array(this.w * this.h);
    this.remainingByColor = new Array(this.colors).fill(0);
    for (const c of this.target) this.remainingByColor[c]++;
    this.fromLeft = new Int32Array(this.h).fill(this.w);
    this.fromRight = new Int32Array(this.h).fill(-1);
    this.fromTop = new Int32Array(this.w).fill(this.h);
    this.fromBottom = new Int32Array(this.w).fill(-1);
  }

  /** Lane length (cells along the lane). */
  laneLength(lane: Lane): number {
    return lane.side === 'left' || lane.side === 'right' ? this.w : this.h;
  }

  /** Number of cells reachable from the lane's edge before hitting paint. */
  reachLength(lane: Lane): number {
    const i = lane.index;
    switch (lane.side) {
      case 'left':
        return this.fromLeft[i];
      case 'right':
        return this.w - 1 - this.fromRight[i];
      case 'top':
        return this.fromTop[i];
      case 'bottom':
        return this.h - 1 - this.fromBottom[i];
    }
  }

  /** Cell index at distance p (0 = edge cell) along the lane. */
  cellAt(lane: Lane, p: number): number {
    const i = lane.index;
    switch (lane.side) {
      case 'left':
        return i * this.w + p;
      case 'right':
        return i * this.w + (this.w - 1 - p);
      case 'top':
        return p * this.w + i;
      case 'bottom':
        return (this.h - 1 - p) * this.w + i;
    }
  }

  /** Where a shot of `color` down `lane` would land; -1 if it misses. */
  landing(lane: Lane, color: number): number {
    const reach = this.reachLength(lane);
    if (reach <= 0) return -1;
    const center = (this.laneLength(lane) - 1) / 2;
    let best = -1;
    let bestDist = Infinity;
    for (let p = 0; p < reach; p++) {
      const cell = this.cellAt(lane, p);
      if (this.target[cell] !== color) continue;
      const d = Math.abs(p - center);
      // `<=` so later (farther from shooter) cells win ties.
      if (d <= bestDist) {
        bestDist = d;
        best = cell;
      }
    }
    return best;
  }

  paint(cell: number): void {
    if (this.painted[cell]) return;
    this.painted[cell] = 1;
    this.remaining--;
    this.remainingByColor[this.target[cell]]--;
    const x = cell % this.w;
    const y = (cell / this.w) | 0;
    if (x < this.fromLeft[y]) this.fromLeft[y] = x;
    if (x > this.fromRight[y]) this.fromRight[y] = x;
    if (y < this.fromTop[x]) this.fromTop[x] = y;
    if (y > this.fromBottom[x]) this.fromBottom[x] = y;
  }

  /** Is the (empty) cell at x,y reachable from at least one side? */
  isOpen(x: number, y: number): boolean {
    return x < this.fromLeft[y] || x > this.fromRight[y] || y < this.fromTop[x] || y > this.fromBottom[x];
  }

  /** Number of open sides for an empty cell. */
  openSides(x: number, y: number): number {
    return (
      (x < this.fromLeft[y] ? 1 : 0) +
      (x > this.fromRight[y] ? 1 : 0) +
      (y < this.fromTop[x] ? 1 : 0) +
      (y > this.fromBottom[x] ? 1 : 0)
    );
  }

  /**
   * Painting (x,y) can only cut off cells in its own row and column, so we
   * only need to check those. Returns sealed cell indices.
   */
  sealedAfter(cell: number): number[] {
    const x = cell % this.w;
    const y = (cell / this.w) | 0;
    const out: number[] = [];
    for (let i = 0; i < this.w; i++) {
      const c = y * this.w + i;
      if (!this.painted[c] && !this.isOpen(i, y)) out.push(c);
    }
    for (let j = 0; j < this.h; j++) {
      if (j === y) continue;
      const c = j * this.w + x;
      if (!this.painted[c] && !this.isOpen(x, j)) out.push(c);
    }
    return out;
  }

  /** Would painting `cell` seal anything? (Board is left unchanged.) */
  wouldSeal(cell: number): boolean {
    const x = cell % this.w;
    const y = (cell / this.w) | 0;
    const saved = [this.fromLeft[y], this.fromRight[y], this.fromTop[x], this.fromBottom[x]];
    this.painted[cell] = 1;
    if (x < this.fromLeft[y]) this.fromLeft[y] = x;
    if (x > this.fromRight[y]) this.fromRight[y] = x;
    if (y < this.fromTop[x]) this.fromTop[x] = y;
    if (y > this.fromBottom[x]) this.fromBottom[x] = y;
    const sealed = this.sealedAfter(cell).some((c) => !this.holes[c]);
    this.painted[cell] = 0;
    [this.fromLeft[y], this.fromRight[y], this.fromTop[x], this.fromBottom[x]] = saved;
    return sealed;
  }

  /** Mark cells as holes; returns the ones that weren't holes already. */
  markHoles(cells: number[]): number[] {
    const fresh: number[] = [];
    for (const c of cells)
      if (!this.holes[c]) {
        this.holes[c] = 1;
        this.holeCount++;
        fresh.push(c);
      }
    return fresh;
  }

  /** Empty pixels that some shot could still reach. */
  get reachableLeft(): number {
    return this.remaining - this.holeCount;
  }

  /** Percentage of the picture painted (0–100). */
  get percent(): number {
    const total = this.w * this.h;
    return ((total - this.remaining) / total) * 100;
  }

  /** Full scan for sealed cells (used after loading saves / tests). */
  allSealed(): number[] {
    const out: number[] = [];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const c = y * this.w + x;
        if (!this.painted[c] && !this.isOpen(x, y)) out.push(c);
      }
    return out;
  }

  clone(): Board {
    const b = Object.create(Board.prototype) as Board;
    Object.assign(b, {
      w: this.w,
      h: this.h,
      target: this.target,
      colors: this.colors,
      painted: this.painted.slice(),
      holes: this.holes.slice(),
      holeCount: this.holeCount,
      remaining: this.remaining,
      remainingByColor: this.remainingByColor.slice(),
      fromLeft: this.fromLeft.slice(),
      fromRight: this.fromRight.slice(),
      fromTop: this.fromTop.slice(),
      fromBottom: this.fromBottom.slice(),
    });
    return b;
  }
}

export interface ShotResult {
  /** Cell painted, or -1. */
  cell: number;
  /** Cell the shot would have hit but splatted harmlessly on ('fizzle' rule), or -1. */
  fizzled: number;
  /** Pixels newly sealed off by this shot. */
  sealed: number[];
}

/** Resolve one shot under a sealing rule, mutating the board. */
export function resolveShot(board: Board, lane: Lane, color: number, rule: SealRule): ShotResult {
  const target = board.landing(lane, color);
  if (target < 0) return { cell: -1, fizzled: -1, sealed: [] };
  if (rule === 'fizzle' && board.wouldSeal(target)) return { cell: -1, fizzled: target, sealed: [] };
  board.paint(target);
  const sealed = board.sealedAfter(target).filter((c) => !board.holes[c]);
  if (rule === 'continue') board.markHoles(sealed);
  return { cell: target, fizzled: -1, sealed };
}
