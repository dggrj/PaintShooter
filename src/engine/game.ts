import { Board, resolveShot } from './board';
import { autoFireRate, cornerOffset, laneAt, perimeterLength } from './gun';
import { Rng, randomSeed } from './rng';
import { DEFAULT_SETTINGS, type Corner, type GameSettings, type Lane, type Picture, type ShotRecord } from './types';

/**
 * playing: in progress. won: 100% painted. lost: sealed under the 'gameover'
 * rule. finished: the round ended below 100% (nothing reachable is left, no
 * safe shot remains, or the player chose to finish).
 */
export type GameStatus = 'playing' | 'won' | 'lost' | 'finished';

export interface ShotEvent {
  pos: number;
  lane: Lane;
  color: number;
  /** Landed cell index, or -1 for a miss. */
  cell: number;
  /** Cell the shot splatted on harmlessly ('fizzle' rule), or -1. */
  fizzled: number;
  /** Pixels newly sealed off by this shot. */
  sealed: number[];
}

export interface GameListener {
  shot?(e: ShotEvent): void;
  change?(): void;
  status?(s: GameStatus): void;
}

export interface GameSnapshot {
  v: 1;
  settings: GameSettings;
  log: ShotRecord[];
  launchStarts: number[];
  corner: Corner;
  selected: number;
  cycleIdx: number;
  queue: number[];
  bag: number[];
  rngState: number;
  seed: number;
}

export const QUEUE_LEN = 3;

/**
 * Game rules + timing. Pure logic, no DOM. Call press()/release() from input
 * and update(dt) every frame; listen for shot events to animate.
 */
export class Game {
  readonly pic: Picture;
  board: Board;
  readonly settings: GameSettings;
  readonly P: number;
  readonly rate: number;

  status: GameStatus = 'playing';
  corner: Corner = 'tl';

  // --- colour state ---
  selected = 0;
  cycleIdx = 0;
  queue: number[] = [];
  bag: number[] = [];
  rng: Rng;
  readonly seed: number;

  // --- launch / gun state ---
  held = false;
  launchActive = false;
  burstLeft = 0;
  /** Fractional perimeter position of the gun (unwrapped). */
  gunPos = 0;
  /** Last integer step fired in the current launch/orbit. */
  private lastStep = -Infinity;
  /** Coast mode: last step that actually fired. */
  private lastFired = -Infinity;
  /** Coast mode: gun is orbiting. */
  orbiting = false;
  /** Colour locked in for the current launch. */
  launchColor = 0;
  private launchShots = 0;

  // --- stats / log ---
  launches = 0;
  shots = 0;
  wasted = 0;
  log: ShotRecord[] = [];
  launchStarts: number[] = [];
  sealed: number[] = [];

  private listeners: GameListener[] = [];

  constructor(pic: Picture, settings: GameSettings, seed = randomSeed()) {
    this.pic = pic;
    this.board = new Board(pic);
    this.settings = { ...DEFAULT_SETTINGS, ...settings };
    if (this.settings.colorMode === 'cycle') this.settings.trigger = 'manual';
    this.P = perimeterLength(pic.w, pic.h);
    this.rate = this.settings.fireRate > 0 ? this.settings.fireRate : autoFireRate(pic.w, pic.h);
    this.seed = seed;
    this.rng = new Rng(seed);
    this.gunPos = cornerOffset(this.corner, pic.w, pic.h);
    this.selected = this.firstRemaining(0);
    this.cycleIdx = this.firstRemaining(0);
    if (this.settings.colorMode === 'random') this.fillQueue();
  }

  on(l: GameListener): () => void {
    this.listeners.push(l);
    return () => (this.listeners = this.listeners.filter((x) => x !== l));
  }

  private emitChange() {
    for (const l of this.listeners) l.change?.();
  }

  get burstSize(): number {
    const { w, h } = this.pic;
    switch (this.settings.burst) {
      case 'edge':
        return Math.max(w, h);
      case 'half':
        return w + h;
      case 'lap':
        return this.P;
      case 'custom':
        return Math.max(1, this.settings.burstCustom | 0);
    }
  }

  /** The colour the next/current launch fires. */
  get currentColor(): number {
    if (this.launchActive) return this.launchColor;
    return this.upcomingColor();
  }

  private upcomingColor(): number {
    switch (this.settings.colorMode) {
      case 'pick':
        return this.selected;
      case 'cycle':
        return this.cycleIdx;
      case 'random':
        return this.queue[0] ?? 0;
    }
  }

  private firstRemaining(from: number): number {
    const n = this.board.colors;
    for (let k = 0; k < n; k++) {
      const c = (from + k) % n;
      if (this.board.remainingByColor[c] > 0) return c;
    }
    return from % n;
  }

  private drawFromBag(): number {
    const rem = this.board.remainingByColor;
    for (let guard = 0; guard < 4; guard++) {
      while (this.bag.length) {
        const c = this.bag.shift()!;
        if (rem[c] > 0) return c;
      }
      const fresh: number[] = [];
      for (let c = 0; c < rem.length; c++) if (rem[c] > 0) fresh.push(c);
      if (!fresh.length) return 0;
      this.bag = this.rng.shuffle(fresh);
    }
    return 0;
  }

  private fillQueue() {
    const rem = this.board.remainingByColor;
    // Drop finished colours from the queue, then top it up.
    this.queue = this.queue.filter((c) => rem[c] > 0);
    while (this.queue.length < QUEUE_LEN) this.queue.push(this.drawFromBag());
  }

  // ---------------------------------------------------------------- input

  canChangeCorner(): boolean {
    return this.status === 'playing' && !this.launchActive;
  }

  setCorner(c: Corner) {
    if (!this.canChangeCorner()) return;
    this.corner = c;
    this.orbiting = false;
    this.gunPos = cornerOffset(c, this.pic.w, this.pic.h);
    this.lastStep = -Infinity;
    this.emitChange();
  }

  selectColor(c: number) {
    if (this.settings.colorMode !== 'pick') return;
    if (this.launchActive || this.status !== 'playing') return;
    if (c < 0 || c >= this.board.colors || this.board.remainingByColor[c] <= 0) return;
    this.selected = c;
    this.emitChange();
  }

  press() {
    if (this.status !== 'playing') return;
    this.held = true;
    const { travel, trigger } = this.settings;
    if (!this.launchActive) this.beginLaunch();
    if (travel === 'pure') {
      // Pure: shot fired at the corner lane immediately.
      if (this.launchShots === 0) {
        const step = Math.round(this.gunPos);
        this.lastStep = step;
        this.fireStep(step);
        if (trigger === 'limited') this.consumeBurst();
      }
    } else {
      if (!this.orbiting) {
        this.orbiting = true;
        this.gunPos = cornerOffset(this.corner, this.pic.w, this.pic.h);
        this.lastStep = -Infinity;
        this.lastFired = -Infinity;
      }
      // Coast: fire at the lane under the gun right away if not yet shot.
      const step = Math.floor(this.gunPos + 0.5);
      if (step !== this.lastFired) {
        this.lastStep = Math.max(this.lastStep, step);
        this.lastFired = step;
        this.fireStep(step);
        if (trigger === 'limited') this.consumeBurst();
      }
    }
    this.emitChange();
  }

  release() {
    this.held = false;
    if (this.status !== 'playing') return;
    if (this.settings.trigger === 'manual' && this.launchActive) this.endLaunch();
    this.emitChange();
  }

  private beginLaunch() {
    this.launchActive = true;
    this.launchColor = this.upcomingColor();
    this.launchShots = 0;
    this.launches++;
    this.launchStarts.push(this.log.length);
    if (this.settings.trigger === 'limited') this.burstLeft = this.burstSize;
    if (this.settings.travel === 'pure') {
      this.gunPos = cornerOffset(this.corner, this.pic.w, this.pic.h);
      this.lastStep = -Infinity;
    }
  }

  private consumeBurst() {
    this.burstLeft--;
    if (this.burstLeft <= 0 && this.launchActive) this.endLaunch();
  }

  private endLaunch() {
    if (!this.launchActive) return;
    this.launchActive = false;
    this.burstLeft = 0;
    if (this.status === 'playing') this.advanceColor();
    if (this.status === 'playing' && this.settings.sealRule === 'fizzle' && !this.hasSafeMove()) this.end('finished');
    if (this.settings.travel === 'pure') {
      this.gunPos = cornerOffset(this.corner, this.pic.w, this.pic.h);
      this.lastStep = -Infinity;
    }
  }

  private advanceColor() {
    switch (this.settings.colorMode) {
      case 'pick':
        if (this.board.remainingByColor[this.selected] <= 0) this.selected = this.firstRemaining(this.selected);
        break;
      case 'cycle':
        this.cycleIdx = this.firstRemaining(this.cycleIdx + 1);
        break;
      case 'random':
        this.queue.shift();
        this.fillQueue();
        break;
    }
  }

  // ---------------------------------------------------------------- tick

  /** Is the gun currently spending paint? */
  get firing(): boolean {
    if (!this.launchActive || this.status !== 'playing') return false;
    const { trigger, travel } = this.settings;
    if (trigger === 'manual') return this.held;
    // limited
    return travel === 'pure' ? this.burstLeft > 0 : this.held && this.burstLeft > 0;
  }

  update(dt: number) {
    if (this.status !== 'playing') return;
    const { travel, trigger } = this.settings;
    if (travel === 'pure') {
      if (!this.firing) return;
      this.gunPos += dt * this.rate;
      while (this.firing && Math.floor(this.gunPos) > this.lastStep) {
        const step = this.lastStep + 1;
        this.lastStep = step;
        this.fireStep(step);
        if (trigger === 'limited') this.consumeBurst();
      }
      if (this.launchActive) this.gunPos = Math.min(this.gunPos, this.lastStep + 0.999);
    } else {
      if (!this.orbiting) return;
      this.gunPos += dt * this.rate;
      const target = Math.floor(this.gunPos + 0.5);
      while (this.lastStep < target) {
        const step = this.lastStep === -Infinity ? target : this.lastStep + 1;
        this.lastStep = step;
        if (this.firing && step !== this.lastFired) {
          this.lastFired = step;
          this.fireStep(step);
          if (trigger === 'limited') this.consumeBurst();
        }
        if (this.status !== 'playing') break;
      }
      // Keep numbers small.
      if (this.gunPos > this.P * 1000) {
        this.gunPos -= this.P * 1000;
        this.lastStep -= this.P * 1000;
        this.lastFired -= this.P * 1000;
      }
    }
  }

  // ---------------------------------------------------------------- shots

  private fireStep(step: number) {
    const pos = ((step % this.P) + this.P) % this.P;
    this.launchShots++;
    const ev = this.applyShot(pos, this.launchColor);
    for (const l of this.listeners) l.shot?.(ev);
    if (this.status !== 'playing') {
      this.launchActive = false;
      for (const l of this.listeners) l.status?.(this.status);
    }
  }

  /** Apply one shot to the board, update stats/log/status. */
  applyShot(pos: number, color: number): ShotEvent {
    const lane = laneAt(pos, this.pic.w, this.pic.h);
    const rule = this.settings.sealRule;
    const { cell, fizzled, sealed } = resolveShot(this.board, lane, color, rule);
    this.shots++;
    this.log.push({ pos, color });
    if (cell < 0) this.wasted++;
    if (sealed.length && rule === 'gameover') {
      this.status = 'lost';
      this.sealed = sealed;
    } else if (this.board.remaining === 0) {
      this.status = 'won';
    } else if (rule === 'continue' && this.board.reachableLeft === 0) {
      // Every pixel left is a hole: nothing more can be painted.
      this.status = 'finished';
    }
    return { pos, lane, color, cell, fizzled, sealed };
  }

  /** Completion percentage (0–100). */
  get percent(): number {
    return this.board.percent;
  }

  /** Is there any lane + colour whose shot would paint without sealing? */
  hasSafeMove(): boolean {
    const b = this.board;
    for (let c = 0; c < b.colors; c++) {
      if (b.remainingByColor[c] <= 0) continue;
      for (let pos = 0; pos < this.P; pos++) {
        const cell = b.landing(laneAt(pos, this.pic.w, this.pic.h), c);
        if (cell >= 0 && !b.wouldSeal(cell)) return true;
      }
    }
    return false;
  }

  /** End the round now and score what's painted (not under 'gameover'). */
  finish() {
    if (this.status !== 'playing' || this.settings.sealRule === 'gameover') return;
    this.held = false;
    this.launchActive = false;
    this.end(this.board.remaining === 0 ? 'won' : 'finished');
  }

  private end(s: GameStatus) {
    this.status = s;
    this.launchActive = false;
    for (const l of this.listeners) l.status?.(s);
    this.emitChange();
  }

  // ---------------------------------------------------------------- saves

  snapshot(): GameSnapshot {
    return {
      v: 1,
      settings: { ...this.settings },
      log: this.log.slice(),
      launchStarts: this.launchStarts.slice(),
      corner: this.corner,
      selected: this.selected,
      cycleIdx: this.cycleIdx,
      queue: this.queue.slice(),
      bag: this.bag.slice(),
      rngState: this.rng.state,
      seed: this.seed,
    };
  }

  static restore(pic: Picture, snap: GameSnapshot): Game {
    const g = new Game(pic, snap.settings, snap.seed);
    g.replayLog(snap.log);
    g.launchStarts = snap.launchStarts.slice();
    g.launches = g.launchStarts.length;
    g.corner = snap.corner;
    g.gunPos = cornerOffset(g.corner, pic.w, pic.h);
    g.selected = snap.selected;
    g.cycleIdx = snap.cycleIdx;
    g.queue = snap.queue.slice();
    g.bag = snap.bag.slice();
    g.rng.state = snap.rngState;
    return g;
  }

  private replayLog(log: ShotRecord[]) {
    for (const s of log) {
      this.applyShot(s.pos, s.color);
      if (this.status !== 'playing') break;
    }
  }

  /** Debug: undo the last launch. */
  undo(): boolean {
    if (this.launchActive || !this.launchStarts.length) return false;
    const start = this.launchStarts.pop()!;
    const log = this.log.slice(0, start);
    this.board = new Board(this.pic);
    this.log = [];
    this.shots = 0;
    this.wasted = 0;
    this.status = 'playing';
    this.sealed = [];
    this.replayLog(log);
    this.launches = this.launchStarts.length;
    if (this.settings.colorMode === 'random') this.fillQueue();
    this.emitChange();
    return true;
  }
}
