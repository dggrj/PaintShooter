import type { Picture } from '../engine/types';

/** Minimal palette-indexed raster for authoring starter art. Shapes are
 * sampled at pixel centres, with no anti-aliasing. */
export class Grid {
  readonly w: number;
  readonly h: number;
  readonly px: Uint8Array;
  constructor(w: number, h = w, bg = 0) {
    this.w = w;
    this.h = h;
    this.px = new Uint8Array(w * h).fill(bg);
  }
  get(x: number, y: number) {
    return this.px[y * this.w + x];
  }
  set(x: number, y: number, c: number) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c;
    return this;
  }
  /** Paint every pixel where fn returns a colour index. */
  each(fn: (x: number, y: number, cur: number) => number | undefined | false) {
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const c = fn(x + 0.5, y + 0.5, this.px[y * this.w + x]);
        if (c !== undefined && c !== false) this.px[y * this.w + x] = c;
      }
    return this;
  }
  rect(x: number, y: number, w: number, h: number, c: number) {
    return this.each((px, py) => (px >= x && px < x + w && py >= y && py < y + h ? c : undefined));
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, c: number) {
    return this.each((x, y) => (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 ? c : undefined));
  }
  circle(cx: number, cy: number, r: number, c: number) {
    return this.ellipse(cx, cy, r, r, c);
  }
  ring(cx: number, cy: number, r0: number, r1: number, c: number) {
    return this.each((x, y) => {
      const d = Math.hypot(x - cx, y - cy);
      return d >= r0 && d <= r1 ? c : undefined;
    });
  }
  poly(pts: [number, number][], c: number) {
    return this.each((x, y) => (inPoly(pts, x, y) ? c : undefined));
  }
  line(x0: number, y0: number, x1: number, y1: number, c: number, thick = 1) {
    const r = thick / 2;
    return this.each((x, y) => (segDist(x, y, x0, y0, x1, y1) <= r ? c : undefined));
  }
  /** Draw a 1px outline (colour c) around all pixels of colour `of` that touch other colours. */
  outline(of: number[], c: number, against: number[]) {
    const src = this.px.slice();
    const isOf = (x: number, y: number) => x >= 0 && y >= 0 && x < this.w && y < this.h && of.includes(src[y * this.w + x]);
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (!against.includes(src[y * this.w + x])) continue;
        if (isOf(x - 1, y) || isOf(x + 1, y) || isOf(x, y - 1) || isOf(x, y + 1)) this.px[y * this.w + x] = c;
      }
    return this;
  }
  /** Stamp a char-grid sprite at (x,y); '.' or ' ' is transparent. */
  stamp(x: number, y: number, rows: string[], legend: Record<string, number>) {
    rows.forEach((r, j) => [...r].forEach((ch, i) => ch in legend && this.set(x + i, y + j, legend[ch])));
    return this;
  }
  mirrorX() {
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w / 2; x++) this.px[y * this.w + (this.w - 1 - x)] = this.px[y * this.w + x];
    return this;
  }
}

function inPoly(pts: [number, number][], x: number, y: number) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function segDist(px: number, py: number, x0: number, y0: number, x1: number, y1: number) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / l2)) : 0;
  return Math.hypot(px - (x0 + t * dx), py - (y0 + t * dy));
}

/** Build a Picture from char rows; legend maps char -> hex colour (insertion order = palette order). */
export function fromRows(id: string, name: string, theme: string, legend: Record<string, string>, rows: string[]): Picture {
  const keys = Object.keys(legend);
  const h = rows.length;
  const w = rows[0].length;
  const pixels = new Uint8Array(w * h);
  rows.forEach((r, y) => {
    if (r.length !== w) throw new Error(`${id}: row ${y} has length ${r.length}, expected ${w}`);
    [...r].forEach((ch, x) => {
      const i = keys.indexOf(ch);
      if (i < 0) throw new Error(`${id}: unknown char '${ch}' at ${x},${y}`);
      pixels[y * w + x] = i;
    });
  });
  return { id, name, theme, w, h, palette: Object.values(legend), pixels };
}

export function fromGrid(id: string, name: string, theme: string, palette: string[], g: Grid): Picture {
  return compact({ id, name, theme, w: g.w, h: g.h, palette, pixels: g.px });
}

/** Drop unused palette entries (keeps order). */
export function compact(p: Picture): Picture {
  const used = new Set(p.pixels);
  const map: number[] = [];
  const palette: string[] = [];
  p.palette.forEach((c, i) => {
    if (used.has(i)) {
      map[i] = palette.length;
      palette.push(c);
    }
  });
  return { ...p, palette, pixels: p.pixels.map((i) => map[i]) };
}
