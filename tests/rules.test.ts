import { describe, expect, it } from 'vitest';
import { Game } from '../src/engine/game';
import { DEFAULT_SETTINGS, starsFor, type Picture, type SealRule } from '../src/engine/types';
import { planReplay } from '../src/replay/schedule';
import { isBetter } from '../src/storage';

// 3x3: centre is B, everything else A. Painting the 4 edge-middles (A) first seals the centre.
const q: Picture = { id: 'q', name: 'q', w: 3, h: 3, palette: ['#000', '#fff'], pixels: new Uint8Array([0, 0, 0, 0, 1, 0, 0, 0, 0]) };
// Lane positions on a 3x3 track: col0 from top=0, row0 from right=3, row2 from right=5, col2 from top=2
const sealing = [
  { pos: 0, color: 0 },
  { pos: 3, color: 0 },
  { pos: 5, color: 0 },
  { pos: 2, color: 0 },
];
const game = (sealRule: SealRule) => new Game(q, { ...DEFAULT_SETTINGS, sealRule }, 1);

describe('seal rules', () => {
  it('continue: sealed pixel becomes a hole and play goes on', () => {
    const g = game('continue');
    const evs = sealing.map((s) => g.applyShot(s.pos, s.color));
    expect(evs[3].sealed).toEqual([4]);
    expect(g.board.holeCount).toBe(1);
    expect(g.status).toBe('playing');
    // Fill the remaining corners; once only the hole is left, the round finishes.
    for (const pos of [0, 2, 6, 8, 0, 2]) g.applyShot(pos, 0);
    expect(g.board.remaining).toBe(1);
    expect(g.status).toBe('finished');
    expect(Math.round(g.percent)).toBe(89);
  });

  it('continue: a hole is reported only once', () => {
    const g = game('continue');
    sealing.forEach((s) => g.applyShot(s.pos, s.color));
    const ev = g.applyShot(0, 0); // another A in col 0
    expect(ev.sealed).toEqual([]);
  });

  it('fizzle: the shot that would seal splats and paints nothing', () => {
    const g = game('fizzle');
    const evs = sealing.map((s) => g.applyShot(s.pos, s.color));
    expect(evs[3].cell).toBe(-1);
    expect(evs[3].fizzled).toBe(5);
    expect(g.board.painted[5]).toBe(0);
    expect(g.wasted).toBe(1);
    expect(g.board.allSealed()).toEqual([]);
    expect(g.status).toBe('playing');
  });

  it('fizzle: a perfect finish is still possible', () => {
    const g = game('fizzle');
    expect(g.hasSafeMove()).toBe(true);
    g.applyShot(0, 1); // col0 from top, colour B -> reaches centre? no: col0 has no B
    g.applyShot(1, 1); // col1 from top, B lands at centre
    expect(g.board.painted[4]).toBe(1);
    for (const pos of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 2, 6, 8]) g.applyShot(pos, 0);
    expect(g.status).toBe('won');
  });

  it('gameover: original strict rule', () => {
    const g = game('gameover');
    sealing.forEach((s) => g.applyShot(s.pos, s.color));
    expect(g.status).toBe('lost');
  });

  it('finish() ends the round with the current percentage', () => {
    const g = game('continue');
    g.applyShot(1, 1);
    let ended = '';
    g.on({ status: (s) => (ended = s) });
    g.finish();
    expect(g.status).toBe('finished');
    expect(ended).toBe('finished');
    expect(g.percent).toBeCloseTo(100 / 9);
  });

  it('finish() is not available under the game-over rule', () => {
    const g = game('gameover');
    g.finish();
    expect(g.status).toBe('playing');
  });
});

describe('scoring', () => {
  it('stars by threshold', () => {
    expect(starsFor(79, [80, 95, 100])).toBe(0);
    expect(starsFor(80, [80, 95, 100])).toBe(1);
    expect(starsFor(99.9, [80, 95, 100])).toBe(2);
    expect(starsFor(100, [80, 95, 100])).toBe(3);
  });
  it('best score ranks completion, then launches, then waste', () => {
    expect(isBetter({ pct: 90, launches: 50, shots: 0, wasted: 9 }, { pct: 80, launches: 5, shots: 0, wasted: 0 })).toBe(true);
    expect(isBetter({ pct: 90, launches: 6, shots: 0, wasted: 0 }, { pct: 90, launches: 5, shots: 0, wasted: 0 })).toBe(false);
    expect(isBetter({ pct: 100, launches: 5, shots: 0, wasted: 1 }, { launches: 5, shots: 0, wasted: 2 })).toBe(true);
  });
});

describe('replay with holes', () => {
  it('replay applies the same rule and reports holes', () => {
    const plan = planReplay(q, sealing, 'continue');
    expect(plan.shots[3].sealed).toEqual([4]);
    const fz = planReplay(q, sealing, 'fizzle');
    expect(fz.shots[3].fizzled).toBe(5);
    expect(fz.shots[3].cell).toBe(-1);
  });
});
