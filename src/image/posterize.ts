import { Rng } from '../engine/rng';
import { labDist, oklabToRgb, rgbToHex, rgbToOklab, type Lab } from './color';

export interface PosterizeOptions {
  /** Number of colours (5–12), or 'auto'. */
  colors: number | 'auto';
  /** Remove isolated single pixels. */
  smooth?: boolean;
  /** Merge clusters closer than this (OKLab distance) so swatches stay distinguishable. */
  minDistance?: number;
  seed?: number;
}

export interface PosterizeResult {
  palette: string[];
  pixels: Uint8Array;
  /** Mean OKLab error vs. the source. */
  error: number;
  /** Colour count chosen when colors = 'auto'. */
  chosenK: number;
}

export const MIN_COLORS = 5;
export const MAX_COLORS = 12;
/** Auto mode picks within this range (see README for the reasoning). */
export const AUTO_RANGE: [number, number] = [6, 10];

/**
 * Flatten RGBA pixels (already downscaled to the board size) into a small
 * palette. Transparent pixels are composited over white.
 */
export function posterize(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number, opts: PosterizeOptions): PosterizeResult {
  const n = w * h;
  const labs: Lab[] = new Array(n);
  const exact = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const a = rgba[i * 4 + 3] / 255;
    const r = Math.round(rgba[i * 4] * a + 255 * (1 - a));
    const g = Math.round(rgba[i * 4 + 1] * a + 255 * (1 - a));
    const b = Math.round(rgba[i * 4 + 2] * a + 255 * (1 - a));
    labs[i] = rgbToOklab(r, g, b);
    const key = (r << 16) | (g << 8) | b;
    if (exact.size <= MAX_COLORS) exact.set(key, (exact.get(key) ?? 0) + 1);
  }

  // Already flat (e.g. pixel art)? Use exact colours.
  if (exact.size <= MAX_COLORS && (opts.colors === 'auto' || exact.size <= opts.colors)) {
    const keys = [...exact.keys()];
    const centroids = keys.map((k) => rgbToOklab((k >> 16) & 255, (k >> 8) & 255, k & 255));
    return finish(labs, centroids, w, h, opts, keys.length);
  }

  const seed = opts.seed ?? 12345;
  if (opts.colors !== 'auto') {
    const k = clampK(opts.colors);
    return finish(labs, kmeans(labs, k, seed), w, h, opts, k);
  }

  // Auto: smallest k in range whose extra colour stops paying off.
  const [lo, hi] = AUTO_RANGE;
  let chosen = kmeans(labs, lo, seed);
  let chosenK = lo;
  let err = meanError(labs, chosen);
  for (let k = lo + 1; k <= hi; k++) {
    if (err < 0.028) break;
    const c = kmeans(labs, k, seed);
    const e = meanError(labs, c);
    if (e > err * 0.93) break;
    chosen = c;
    chosenK = k;
    err = e;
  }
  return finish(labs, chosen, w, h, opts, chosenK);
}

function clampK(k: number) {
  return Math.max(MIN_COLORS, Math.min(MAX_COLORS, Math.round(k)));
}

function nearest(c: Lab[], p: Lab): number {
  let best = 0;
  let bd = Infinity;
  for (let j = 0; j < c.length; j++) {
    const d = (p[0] - c[j][0]) ** 2 + (p[1] - c[j][1]) ** 2 + (p[2] - c[j][2]) ** 2;
    if (d < bd) {
      bd = d;
      best = j;
    }
  }
  return best;
}

function meanError(labs: Lab[], c: Lab[]): number {
  let s = 0;
  for (const p of labs) s += labDist(p, c[nearest(c, p)]);
  return s / labs.length;
}

/** k-means++ in OKLab. */
export function kmeans(labs: Lab[], k: number, seed: number, iters = 14): Lab[] {
  const rng = new Rng(seed);
  const n = labs.length;
  const cents: Lab[] = [labs[rng.int(n)].slice() as Lab];
  const d2 = new Float64Array(n).fill(Infinity);
  while (cents.length < k) {
    const last = cents[cents.length - 1];
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const p = labs[i];
      const d = (p[0] - last[0]) ** 2 + (p[1] - last[1]) ** 2 + (p[2] - last[2]) ** 2;
      if (d < d2[i]) d2[i] = d;
      sum += d2[i];
    }
    if (sum === 0) break;
    let r = rng.next() * sum;
    let pick = n - 1;
    for (let i = 0; i < n; i++) {
      r -= d2[i];
      if (r <= 0) {
        pick = i;
        break;
      }
    }
    cents.push(labs[pick].slice() as Lab);
  }
  const assign = new Int32Array(n).fill(-1);
  for (let it = 0; it < iters; it++) {
    let changed = 0;
    for (let i = 0; i < n; i++) {
      const a = nearest(cents, labs[i]);
      if (a !== assign[i]) {
        assign[i] = a;
        changed++;
      }
    }
    const sums = cents.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < n; i++) {
      const s = sums[assign[i]];
      s[0] += labs[i][0];
      s[1] += labs[i][1];
      s[2] += labs[i][2];
      s[3]++;
    }
    sums.forEach((s, j) => {
      if (s[3]) cents[j] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]];
    });
    if (!changed) break;
  }
  return cents;
}

function finish(labs: Lab[], cents: Lab[], w: number, h: number, opts: PosterizeOptions, chosenK: number): PosterizeResult {
  cents = cents.map((c) => c.slice() as Lab);
  const minD = opts.minDistance ?? 0.06;
  // Merge near-identical colours (keeps swatches distinguishable).
  for (;;) {
    if (cents.length <= MIN_COLORS) break;
    let bi = -1;
    let bj = -1;
    let bd = Infinity;
    for (let i = 0; i < cents.length; i++)
      for (let j = i + 1; j < cents.length; j++) {
        const d = labDist(cents[i], cents[j]);
        if (d < bd) {
          bd = d;
          bi = i;
          bj = j;
        }
      }
    if (bd >= minD) break;
    cents[bi] = [(cents[bi][0] + cents[bj][0]) / 2, (cents[bi][1] + cents[bj][1]) / 2, (cents[bi][2] + cents[bj][2]) / 2];
    cents.splice(bj, 1);
  }

  let pixels: Uint8Array = new Uint8Array(labs.length);
  for (let i = 0; i < labs.length; i++) pixels[i] = nearest(cents, labs[i]);
  if (opts.smooth !== false) pixels = despeckle(pixels, w, h);

  // Drop unused, sort light → dark.
  const counts = new Array(cents.length).fill(0);
  for (const p of pixels) counts[p]++;
  const order = cents
    .map((c, i) => ({ c, i }))
    .filter((e) => counts[e.i] > 0)
    .sort((a, b) => b.c[0] - a.c[0]);
  const remap = new Array(cents.length).fill(0);
  order.forEach((e, j) => (remap[e.i] = j));
  const finalCents = order.map((e) => e.c);
  const out = pixels.map((p) => remap[p]);
  const palette = finalCents.map((c) => rgbToHex(...oklabToRgb(c[0], c[1], c[2])));
  let err = 0;
  for (let i = 0; i < labs.length; i++) err += labDist(labs[i], finalCents[out[i]]);
  return { palette, pixels: out, error: err / labs.length, chosenK: Math.min(chosenK, palette.length) };
}

/** Replace pixels that share no colour with any 4-neighbour by the most common neighbour colour. */
export function despeckle(px: Uint8Array, w: number, h: number): Uint8Array {
  const out = px.slice();
  const counts = new Map<number, number>();
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const c = px[i];
      const nb: number[] = [];
      if (x > 0) nb.push(px[i - 1]);
      if (x < w - 1) nb.push(px[i + 1]);
      if (y > 0) nb.push(px[i - w]);
      if (y < h - 1) nb.push(px[i + w]);
      if (nb.includes(c)) continue;
      counts.clear();
      for (const v of nb) counts.set(v, (counts.get(v) ?? 0) + 1);
      let best = c;
      let bc = 0;
      for (const [v, n] of counts)
        if (n > bc) {
          bc = n;
          best = v;
        }
      out[i] = best;
    }
  return out;
}
