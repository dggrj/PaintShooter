import { Board } from './board';
import { cornerOffset, laneAt, perimeterLength } from './gun';
import type { Corner, Lane, Picture, ShotRecord } from './types';
import { CORNERS } from './types';

export function laneToPos(lane: Lane, w: number, h: number): number {
  switch (lane.side) {
    case 'top':
      return lane.index;
    case 'right':
      return w + lane.index;
    case 'bottom':
      return w + h + (w - 1 - lane.index);
    case 'left':
      return 2 * w + h + (h - 1 - lane.index);
  }
}

/** Ring depth: distance to the nearest edge. */
export function depth(x: number, y: number, w: number, h: number): number {
  return Math.min(x, y, w - 1 - x, h - 1 - y);
}

/**
 * Ring strategy: paint innermost ring first, each cell from its nearest edge.
 * Each ring-d cell's path to its nearest edge crosses only shallower (still
 * empty) cells, and a shot down that lane can only land on a ring-d cell, so
 * nothing is ever sealed. Needs arbitrary lane choice (coast travel).
 */
export function ringSolve(pic: Picture): ShotRecord[] {
  const { w, h } = pic;
  const b = new Board(pic);
  const shots: ShotRecord[] = [];
  const cells = Array.from({ length: w * h }, (_, i) => i);
  cells.sort((a, c) => depth(c % w, (c / w) | 0, w, h) - depth(a % w, (a / w) | 0, w, h));
  for (const cell of cells) {
    if (b.painted[cell]) continue;
    const x = cell % w;
    const y = (cell / w) | 0;
    const d = depth(x, y, w, h);
    const lane: Lane =
      d === y ? { side: 'top', index: x } : d === x ? { side: 'left', index: y } : d === w - 1 - x ? { side: 'right', index: y } : { side: 'bottom', index: x };
    const color = pic.pixels[cell];
    // Keep firing this lane until this cell is painted (others in the ring may land first).
    let guard = 0;
    while (!b.painted[cell] && guard++ < w + h) {
      const landed = b.landing(lane, color);
      if (landed < 0) throw new Error('ringSolve: unexpected miss');
      b.paint(landed);
      shots.push({ pos: laneToPos(lane, w, h), color });
      if (b.sealedAfter(landed).length) throw new Error('ringSolve: unexpected seal');
    }
  }
  return shots;
}

export interface PureLaunch {
  corner: Corner;
  color: number;
  shots: number;
}

export interface PureResult {
  solved: boolean;
  launches: PureLaunch[];
  painted: number;
  total: number;
  wasted: number;
}

/**
 * Greedy search for PURE travel (every lane from the corner fires). Each
 * launch picks (corner, colour, number of shots) maximising cells painted,
 * minus a penalty for cells left with only one open side. Heuristic only:
 * failure doesn't prove an image is unsolvable.
 */
export function pureGreedy(pic: Picture, opts: { dangerWeight?: number; maxLaunches?: number } = {}): PureResult {
  const { w, h } = pic;
  const P = perimeterLength(w, h);
  const dangerW = opts.dangerWeight ?? 0.6;
  const maxLaunches = opts.maxLaunches ?? w * h;
  let board = new Board(pic);
  const launches: PureLaunch[] = [];
  let wasted = 0;

  const fragileInLines = (b: Board, x: number, y: number) => {
    let n = 0;
    for (let i = 0; i < w; i++) if (!b.painted[y * w + i] && b.openSides(i, y) <= 1) n++;
    for (let j = 0; j < h; j++) if (j !== y && !b.painted[j * w + x] && b.openSides(x, j) <= 1) n++;
    return n;
  };

  while (board.remaining > 0 && launches.length < maxLaunches) {
    let best: { score: number; launch: PureLaunch; board: Board; wasted: number } | null = null;
    for (const corner of CORNERS) {
      const off = cornerOffset(corner, w, h);
      for (let color = 0; color < board.colors; color++) {
        if (board.remainingByColor[color] <= 0) continue;
        const b = board.clone();
        let gain = 0;
        let danger = 0;
        let miss = 0;
        let bestPrefix: { score: number; n: number; snap: Board; miss: number } | null = null;
        for (let n = 1; n <= P; n++) {
          const lane = laneAt(off + n - 1, w, h);
          const cell = b.landing(lane, color);
          if (cell < 0) {
            miss++;
            continue;
          }
          const x = cell % w;
          const y = (cell / w) | 0;
          const before = fragileInLines(b, x, y);
          b.paint(cell);
          if (b.sealedAfter(cell).length) break;
          danger += fragileInLines(b, x, y) - before;
          gain++;
          const score = gain - dangerW * danger - 0.01 * miss;
          if (!bestPrefix || score > bestPrefix.score) bestPrefix = { score, n, snap: b.clone(), miss };
          if (b.remaining === 0) break;
        }
        if (bestPrefix && (!best || bestPrefix.score > best.score)) {
          best = { score: bestPrefix.score, launch: { corner, color, shots: bestPrefix.n }, board: bestPrefix.snap, wasted: bestPrefix.miss };
        }
      }
    }
    if (!best) break;
    launches.push(best.launch);
    board = best.board;
    wasted += best.wasted;
  }
  return { solved: board.remaining === 0, launches, painted: w * h - board.remaining, total: w * h, wasted };
}

/** Expand pure launches into the shot log format. */
export function pureLaunchesToShots(pic: Picture, launches: PureLaunch[]): ShotRecord[] {
  const P = perimeterLength(pic.w, pic.h);
  const out: ShotRecord[] = [];
  for (const l of launches) {
    const off = cornerOffset(l.corner, pic.w, pic.h);
    for (let i = 0; i < l.shots; i++) out.push({ pos: (off + i) % P, color: l.color });
  }
  return out;
}
