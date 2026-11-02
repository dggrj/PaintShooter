import type { Corner, Lane } from './types';

/**
 * The gun travels clockwise on a track around the image. Perimeter position
 * 0 is the top-left corner; positions advance clockwise:
 *   top edge   L→R  : fire DOWN columns 0..w-1          (side 'top')
 *   right edge T→B  : fire LEFT into rows 0..h-1        (side 'right')
 *   bottom edge R→L : fire UP columns w-1..0            (side 'bottom')
 *   left edge  B→T  : fire RIGHT into rows h-1..0       (side 'left')
 */
export function perimeterLength(w: number, h: number): number {
  return 2 * (w + h);
}

export function cornerOffset(corner: Corner, w: number, h: number): number {
  switch (corner) {
    case 'tl':
      return 0;
    case 'tr':
      return w;
    case 'br':
      return w + h;
    case 'bl':
      return 2 * w + h;
  }
}

export function laneAt(pos: number, w: number, h: number): Lane {
  const P = perimeterLength(w, h);
  let p = ((pos % P) + P) % P;
  if (p < w) return { side: 'top', index: p };
  p -= w;
  if (p < h) return { side: 'right', index: p };
  p -= h;
  if (p < w) return { side: 'bottom', index: w - 1 - p };
  p -= w;
  return { side: 'left', index: h - 1 - p };
}

/**
 * Point on the track (in cell units, board origin at 0,0, board spans w×h)
 * for a fractional perimeter position. `gap` is the track's distance from
 * the board edge in cells. Integer positions sit at lane centres.
 */
export function trackPoint(pos: number, w: number, h: number, gap: number): { x: number; y: number; nx: number; ny: number } {
  const P = perimeterLength(w, h);
  const p = ((pos % P) + P) % P;
  // Lane centres at +0.5; corners between edges are interpolated smoothly.
  const at = (q: number) => {
    const i = Math.floor(q);
    const lane = laneAt(i, w, h);
    switch (lane.side) {
      case 'top':
        return { x: lane.index + 0.5, y: -gap, nx: 0, ny: 1 };
      case 'right':
        return { x: w + gap, y: lane.index + 0.5, nx: -1, ny: 0 };
      case 'bottom':
        return { x: lane.index + 0.5, y: h + gap, nx: 0, ny: -1 };
      case 'left':
        return { x: -gap, y: lane.index + 0.5, nx: 1, ny: 0 };
    }
  };
  const a = at(Math.floor(p));
  const b = at(Math.floor(p) + 1);
  const t = p - Math.floor(p);
  const sameEdge = a.nx === b.nx && a.ny === b.ny;
  if (sameEdge || t === 0) {
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, nx: a.nx, ny: a.ny };
  }
  // Turning a corner: go via the corner point of the track.
  const cx = a.nx === 0 ? (a.ny === 1 ? w + gap : -gap) : a.nx === -1 ? w + gap : -gap;
  const cy = a.nx === 0 ? (a.ny === 1 ? -gap : h + gap) : a.nx === -1 ? h + gap : -gap;
  if (t < 0.5) {
    const u = t * 2;
    return { x: a.x + (cx - a.x) * u, y: a.y + (cy - a.y) * u, nx: a.nx, ny: a.ny };
  }
  const u = (t - 0.5) * 2;
  return { x: cx + (b.x - cx) * u, y: cy + (b.y - cy) * u, nx: b.nx, ny: b.ny };
}

/** Auto fire rate (lanes/second): ~6 s per lap, clamped. */
export function autoFireRate(w: number, h: number): number {
  return Math.max(10, Math.min(60, perimeterLength(w, h) / 6));
}
