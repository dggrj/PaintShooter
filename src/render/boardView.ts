import { trackPoint } from '../engine/gun';
import type { Corner, Picture } from '../engine/types';
import { ghostOf, hexToRgb } from '../image/color';

interface Projectile {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  t0: number;
  dur: number;
  color: number;
  cell: number;
  /** Splat harmlessly on `cell` instead of painting it. */
  fizzle?: boolean;
  /** Pixels that become holes when this shot lands. */
  holes?: number[];
}
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t0: number;
  life: number;
  color: number;
  size: number;
  grey?: boolean;
}
interface Flash {
  cell: number;
  t0: number;
  fizzle?: boolean;
}

export interface Bot {
  pos: number;
  color: number;
  firing: boolean;
  /** 0..1 recoil animation */
  recoil?: number;
  /** Override the hue of the robot body (replay team). */
  tint?: string;
}

export interface DrawState {
  bots: Bot[];
  corner?: Corner;
  showCorners?: boolean;
  sealed?: number[];
  /** Debug overlay: landing cells for the current colour (cell -> risky?). */
  preview?: { cell: number; risky: boolean }[];
  danger?: number[];
}

const CORNER_POS: Record<Corner, [number, number]> = { tl: [0, 0], tr: [1, 0], br: [1, 1], bl: [0, 1] };

/** Draws the board, ghost, paint, track, gun robots and effects on a canvas. */
export class BoardView {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly pic: Picture;
  readonly rgb: [number, number, number][];
  readonly css: string[];

  ghost = true;
  ghostOpacity = 0.5;

  // layout (device px)
  dpr = 1;
  W = 0;
  H = 0;
  cell = 1;
  ox = 0;
  oy = 0;
  /** Track distance from board edge, in cells. */
  gap = 1;
  /** Track margin in device px. */
  margin = 0;
  /** If set, render at a fixed backing size (video export). */
  fixedSize = 0;
  /** Device px reserved below the board (e.g. a caption strip). */
  padBottom = 0;

  private ghostLayer: HTMLCanvasElement;
  private paintLayer: HTMLCanvasElement;
  private paintCtx: CanvasRenderingContext2D;
  private paintData: ImageData;
  private paintDirty = true;

  private projectiles: Projectile[] = [];
  private particles: Particle[] = [];
  private flashes: Flash[] = [];
  /** Sealed-off pixels (cell -> time they appeared, for the pulse). */
  private holes = new Map<number, number>();

  constructor(canvas: HTMLCanvasElement, pic: Picture) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.pic = pic;
    this.rgb = pic.palette.map(hexToRgb);
    this.css = pic.palette.slice();
    this.ghostLayer = document.createElement('canvas');
    this.paintLayer = document.createElement('canvas');
    for (const c of [this.ghostLayer, this.paintLayer]) {
      c.width = pic.w;
      c.height = pic.h;
    }
    this.paintCtx = this.paintLayer.getContext('2d')!;
    this.paintData = this.paintCtx.createImageData(pic.w, pic.h);
    this.buildGhost();
    this.resize();
  }

  private buildGhost() {
    const g = this.ghostLayer.getContext('2d')!;
    const img = g.createImageData(this.pic.w, this.pic.h);
    const ghosts = this.pic.palette.map((c) => ghostOf(c, 0.3));
    for (let i = 0; i < this.pic.pixels.length; i++) {
      const [r, gg, b] = ghosts[this.pic.pixels[i]];
      img.data.set([r, gg, b, 255], i * 4);
    }
    g.putImageData(img, 0, 0);
  }

  resize() {
    const n = Math.max(this.pic.w, this.pic.h);
    if (this.fixedSize) {
      this.dpr = 1;
      this.W = this.H = this.fixedSize;
    } else {
      this.dpr = Math.min(window.devicePixelRatio || 1, 3);
      const r = this.canvas.getBoundingClientRect();
      this.W = Math.max(50, Math.round(r.width * this.dpr));
      this.H = Math.max(50, Math.round(r.height * this.dpr));
    }
    if (this.canvas.width !== this.W) this.canvas.width = this.W;
    if (this.canvas.height !== this.H) this.canvas.height = this.H;
    const availH = this.H - this.padBottom;
    const min = Math.min(this.W, availH);
    this.margin = Math.round(Math.max(18 * this.dpr, Math.min(min * 0.085, 46 * this.dpr)));
    this.cell = Math.max(1, Math.floor((min - 2 * this.margin) / n));
    const bw = this.cell * this.pic.w;
    const bh = this.cell * this.pic.h;
    this.ox = Math.round((this.W - bw) / 2);
    this.oy = Math.round((availH - bh) / 2);
    this.gap = (this.margin * 0.52) / this.cell;
  }

  /** Cell-space → device px. */
  sx(x: number) {
    return this.ox + x * this.cell;
  }
  sy(y: number) {
    return this.oy + y * this.cell;
  }

  /** Device px → which corner (if near one). */
  cornerAt(px: number, py: number): Corner | null {
    const { w, h } = this.pic;
    let best: Corner | null = null;
    let bd = Infinity;
    for (const c of Object.keys(CORNER_POS) as Corner[]) {
      const [cx, cy] = CORNER_POS[c];
      const x = this.sx(cx * w + (cx ? this.gap : -this.gap));
      const y = this.sy(cy * h + (cy ? this.gap : -this.gap));
      const d = Math.hypot(px - x, py - y);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    return bd < this.margin * 2.2 ? best : null;
  }

  // ------------------------------------------------------------ paint layer

  resetPaint(painted?: Uint8Array, holes?: Uint8Array) {
    this.paintData.data.fill(0);
    if (painted) for (let i = 0; i < painted.length; i++) if (painted[i]) this.setPixel(i);
    this.holes.clear();
    if (holes) for (let i = 0; i < holes.length; i++) if (holes[i]) this.holes.set(i, -Infinity);
    this.projectiles = [];
    this.particles = [];
    this.flashes = [];
    this.paintDirty = true;
  }

  private setPixel(cell: number) {
    const [r, g, b] = this.rgb[this.pic.pixels[cell]];
    this.paintData.data.set([r, g, b, 255], cell * 4);
    this.paintDirty = true;
  }

  /**
   * Launch a projectile from perimeter `pos` to `cell` (or a miss). `fizzled`
   * is a cell the shot splats on without painting; `sealed` are pixels that
   * turn into holes when it lands.
   */
  shoot(pos: number, cell: number, color: number, now: number, fx: { fizzled?: number; sealed?: number[] } = {}) {
    const { w, h } = this.pic;
    const p = trackPoint(pos, w, h, this.gap);
    const fizzle = cell < 0 && fx.fizzled !== undefined && fx.fizzled >= 0;
    if (fizzle) cell = fx.fizzled!;
    let x1: number;
    let y1: number;
    if (cell >= 0) {
      x1 = (cell % w) + 0.5;
      y1 = Math.floor(cell / w) + 0.5;
    } else {
      // Miss: fizzles just inside the edge.
      x1 = p.x + p.nx * (this.gap + 1.2);
      y1 = p.y + p.ny * (this.gap + 1.2);
    }
    const dist = Math.hypot(x1 - p.x, y1 - p.y);
    const n = Math.max(w, h);
    const dur = cell >= 0 ? 0.07 + 0.16 * Math.min(1, dist / n) : 0.08;
    this.projectiles.push({ x0: p.x, y0: p.y, x1, y1, t0: now, dur, color, cell: fizzle ? -1 : cell, fizzle, holes: fx.sealed?.length ? fx.sealed : undefined });
    if (this.projectiles.length > 400) this.land(this.projectiles.shift()!, now);
  }

  /** Instantly reveal a cell (no projectile). */
  reveal(cell: number) {
    this.setPixel(cell);
  }

  private land(p: Projectile, now: number) {
    if (p.cell >= 0) {
      this.setPixel(p.cell);
      if (this.flashes.length < 200) this.flashes.push({ cell: p.cell, t0: now });
    }
    if (p.fizzle) {
      const cell = Math.floor(p.y1) * this.pic.w + Math.floor(p.x1);
      if (this.flashes.length < 200) this.flashes.push({ cell, t0: now, fizzle: true });
    }
    if (p.holes) for (const c of p.holes) this.holes.set(c, now);
    const count = p.cell >= 0 ? 5 : p.fizzle ? 6 : 2;
    if (this.particles.length < 500)
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 2 + Math.random() * 5;
        this.particles.push({ x: p.x1, y: p.y1, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t0: now, life: 0.25 + Math.random() * 0.2, color: p.color, size: 0.18 + Math.random() * 0.22, grey: p.fizzle });
      }
  }

  get holeCount(): number {
    return this.holes.size;
  }

  get busy(): boolean {
    return this.projectiles.length > 0;
  }

  /** Finish all in-flight projectiles immediately. */
  flush(now: number) {
    for (const p of this.projectiles) this.land(p, now);
    this.projectiles = [];
  }

  // ------------------------------------------------------------ drawing

  draw(now: number, st: DrawState) {
    const { ctx, pic } = this;
    const { w, h } = pic;
    const cell = this.cell;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#16131f';
    ctx.fillRect(0, 0, this.W, this.H);

    // Track
    const g = this.gap * cell;
    const tx = this.ox - g;
    const ty = this.oy - g;
    const tw = w * cell + 2 * g;
    const th = h * cell + 2 * g;
    ctx.strokeStyle = '#2f2944';
    ctx.lineWidth = Math.max(2, this.margin * 0.42);
    ctx.lineJoin = 'round';
    roundRect(ctx, tx, ty, tw, th, Math.max(4, this.margin * 0.3));
    ctx.stroke();
    ctx.setLineDash([this.dpr * 3, this.dpr * 7]);
    ctx.strokeStyle = '#4a4266';
    ctx.lineWidth = this.dpr * 1.5;
    ctx.stroke();
    ctx.setLineDash([]);

    // Board background + ghost + paint
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0e0c15';
    ctx.fillRect(this.ox, this.oy, w * cell, h * cell);
    if (this.ghost) {
      ctx.globalAlpha = this.ghostOpacity;
      ctx.drawImage(this.ghostLayer, this.ox, this.oy, w * cell, h * cell);
      ctx.globalAlpha = 1;
    }
    if (this.paintDirty) {
      this.paintCtx.putImageData(this.paintData, 0, 0);
      this.paintDirty = false;
    }
    // Land due projectiles first so their pixels appear this frame.
    const still: Projectile[] = [];
    for (const p of this.projectiles) {
      if (now - p.t0 >= p.dur) this.land(p, now);
      else still.push(p);
    }
    this.projectiles = still;
    if (this.paintDirty) {
      this.paintCtx.putImageData(this.paintData, 0, 0);
      this.paintDirty = false;
    }
    ctx.drawImage(this.paintLayer, this.ox, this.oy, w * cell, h * cell);

    // Grid for small boards
    if (cell >= 12 * this.dpr) {
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 1; x < w; x++) {
        ctx.moveTo(this.ox + x * cell + 0.5, this.oy);
        ctx.lineTo(this.ox + x * cell + 0.5, this.oy + h * cell);
      }
      for (let y = 1; y < h; y++) {
        ctx.moveTo(this.ox, this.oy + y * cell + 0.5);
        ctx.lineTo(this.ox + w * cell, this.oy + y * cell + 0.5);
      }
      ctx.stroke();
    }

    // Landing flashes (pixel "pops")
    const fl: Flash[] = [];
    for (const f of this.flashes) {
      const t = (now - f.t0) / 0.18;
      if (t >= 1) continue;
      fl.push(f);
      const x = f.cell % w;
      const y = Math.floor(f.cell / w);
      if (f.fizzle) {
        // Harmless splat: a grey ring that bursts outward over the pixel it spared.
        ctx.strokeStyle = `rgba(200,195,220,${0.9 * (1 - t)})`;
        ctx.lineWidth = Math.max(1.5, cell * 0.15);
        ctx.beginPath();
        ctx.arc(this.sx(x + 0.5), this.sy(y + 0.5), cell * (0.35 + 0.6 * t), 0, Math.PI * 2);
        ctx.stroke();
        continue;
      }
      const grow = cell * 0.45 * (1 - t);
      ctx.fillStyle = this.css[pic.pixels[f.cell]];
      ctx.fillRect(this.sx(x) - grow / 2, this.sy(y) - grow / 2, cell + grow, cell + grow);
      ctx.fillStyle = `rgba(255,255,255,${0.5 * (1 - t)})`;
      ctx.fillRect(this.sx(x), this.sy(y), cell, cell);
    }
    this.flashes = fl;

    // Holes: pixels sealed off for good (the 'continue' rule)
    if (this.holes.size) {
      const lw = Math.max(1, cell * 0.12);
      for (const [c, t0] of this.holes) {
        const x = this.sx(c % w);
        const y = this.sy(Math.floor(c / w));
        ctx.fillStyle = '#07060b';
        ctx.fillRect(x, y, cell, cell);
        if (cell >= 5 * this.dpr) {
          ctx.strokeStyle = '#5a4f78';
          ctx.lineWidth = lw;
          ctx.beginPath();
          ctx.moveTo(x + cell * 0.28, y + cell * 0.28);
          ctx.lineTo(x + cell * 0.72, y + cell * 0.72);
          ctx.moveTo(x + cell * 0.72, y + cell * 0.28);
          ctx.lineTo(x + cell * 0.28, y + cell * 0.72);
          ctx.stroke();
        }
        const age = now - t0;
        if (age < 0.9) {
          const u = age / 0.9;
          ctx.strokeStyle = `rgba(255,92,92,${1 - u})`;
          ctx.lineWidth = this.dpr * 2;
          ctx.beginPath();
          ctx.arc(x + cell / 2, y + cell / 2, cell * (0.7 + 2.2 * u), 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = `rgba(255,92,92,${0.55 * (1 - u)})`;
          ctx.fillRect(x, y, cell, cell);
        }
      }
    }

    // Debug overlays
    if (st.danger)
      for (const c of st.danger) {
        ctx.strokeStyle = 'rgba(255,209,102,0.9)';
        ctx.lineWidth = Math.max(1, cell * 0.12);
        ctx.strokeRect(this.sx(c % w) + 1, this.sy(Math.floor(c / w)) + 1, cell - 2, cell - 2);
      }
    if (st.preview)
      for (const p of st.preview) {
        ctx.fillStyle = p.risky ? '#ff3b3b' : '#ffffff';
        const r = Math.max(1.5, cell * 0.22);
        ctx.beginPath();
        ctx.arc(this.sx((p.cell % w) + 0.5), this.sy(Math.floor(p.cell / w) + 0.5), r, 0, Math.PI * 2);
        ctx.fill();
      }

    // Sealed cells
    if (st.sealed?.length) {
      const pulse = 0.55 + 0.45 * Math.sin(now * 10);
      for (const c of st.sealed) {
        const x = this.sx(c % w);
        const y = this.sy(Math.floor(c / w));
        ctx.fillStyle = `rgba(255,60,60,${0.35 + 0.4 * pulse})`;
        ctx.fillRect(x, y, cell, cell);
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = Math.max(1.5, cell * 0.14);
        ctx.beginPath();
        ctx.moveTo(x + cell * 0.25, y + cell * 0.25);
        ctx.lineTo(x + cell * 0.75, y + cell * 0.75);
        ctx.moveTo(x + cell * 0.75, y + cell * 0.25);
        ctx.lineTo(x + cell * 0.25, y + cell * 0.75);
        ctx.stroke();
        const ring = cell * (1.5 + 2 * ((now * 1.5) % 1));
        ctx.strokeStyle = `rgba(255,80,80,${1 - ((now * 1.5) % 1)})`;
        ctx.lineWidth = this.dpr * 2;
        ctx.beginPath();
        ctx.arc(x + cell / 2, y + cell / 2, ring, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Projectiles
    for (const p of this.projectiles) {
      const t = (now - p.t0) / p.dur;
      const x = p.x0 + (p.x1 - p.x0) * t;
      const y = p.y0 + (p.y1 - p.y0) * t;
      const r = Math.max(2 * this.dpr, Math.min(cell * 0.45, this.margin * 0.16));
      ctx.fillStyle = this.css[p.color];
      ctx.beginPath();
      ctx.arc(this.sx(x), this.sy(y), r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = this.dpr;
      ctx.stroke();
    }

    // Particles
    const keep: Particle[] = [];
    for (const p of this.particles) {
      const t = (now - p.t0) / p.life;
      if (t >= 1) continue;
      keep.push(p);
      const dt = now - p.t0;
      const x = p.x + p.vx * dt;
      const y = p.y + p.vy * dt;
      ctx.globalAlpha = 1 - t;
      ctx.fillStyle = p.grey ? '#c8c3dc' : this.css[p.color];
      const s = Math.max(1.5 * this.dpr, p.size * cell);
      ctx.fillRect(this.sx(x) - s / 2, this.sy(y) - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
    this.particles = keep;

    // Corner markers
    if (st.showCorners) {
      for (const c of Object.keys(CORNER_POS) as Corner[]) {
        const [cx, cy] = CORNER_POS[c];
        const x = this.sx(cx * w + (cx ? this.gap : -this.gap));
        const y = this.sy(cy * h + (cy ? this.gap : -this.gap));
        const on = c === st.corner;
        ctx.fillStyle = on ? '#ffd166' : '#3a3352';
        ctx.beginPath();
        ctx.arc(x, y, this.margin * (on ? 0.34 : 0.22), 0, Math.PI * 2);
        ctx.fill();
        if (on) this.drawClockwiseArrow(c, x, y);
      }
    }

    // Robots
    for (const b of st.bots) this.drawBot(b, now);
  }

  private drawClockwiseArrow(c: Corner, x: number, y: number) {
    const ctx = this.ctx;
    const dir: Record<Corner, [number, number]> = { tl: [1, 0], tr: [0, 1], br: [-1, 0], bl: [0, -1] };
    const [dx, dy] = dir[c];
    const L = this.margin * 0.9;
    const ex = x + dx * L;
    const ey = y + dy * L;
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = this.dpr * 2;
    ctx.beginPath();
    ctx.moveTo(x + dx * this.margin * 0.4, y + dy * this.margin * 0.4);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    const s = this.margin * 0.18;
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(ex + dx * s, ey + dy * s);
    ctx.lineTo(ex - dy * s, ey + dx * s);
    ctx.lineTo(ex + dy * s, ey - dx * s);
    ctx.closePath();
    ctx.fill();
  }

  /** Cute paint-gun robot on the track, barrel pointing inward. */
  drawBot(b: Bot, now: number) {
    const { w, h } = this.pic;
    const p = trackPoint(b.pos, w, h, this.gap);
    const ctx = this.ctx;
    const R = this.margin * 0.4;
    const recoil = (b.recoil ?? 0) * R * 0.25;
    const x = this.sx(p.x) - p.nx * recoil;
    const y = this.sy(p.y) - p.ny * recoil;
    const ang = Math.atan2(p.ny, p.nx);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    // barrel
    ctx.fillStyle = '#20202a';
    ctx.fillRect(R * 0.3, -R * 0.24, R * 0.95, R * 0.48);
    ctx.fillStyle = this.css[b.color];
    ctx.fillRect(R * 1.0, -R * 0.2, R * 0.28, R * 0.4);
    // body
    ctx.fillStyle = b.tint ?? '#e8e4f4';
    roundRect(ctx, -R * 0.8, -R * 0.85, R * 1.4, R * 1.7, R * 0.45);
    ctx.fill();
    ctx.strokeStyle = '#141220';
    ctx.lineWidth = Math.max(1, R * 0.12);
    ctx.stroke();
    // paint tank (shows current colour)
    ctx.fillStyle = this.css[b.color];
    ctx.beginPath();
    ctx.arc(-R * 0.15, 0, R * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // antenna light
    const blink = b.firing ? 0.5 + 0.5 * Math.sin(now * 30) : 0.3;
    ctx.fillStyle = `rgba(255,93,143,${blink})`;
    ctx.beginPath();
    ctx.arc(-R * 0.85, 0, R * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
