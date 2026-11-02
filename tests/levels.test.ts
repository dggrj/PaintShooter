import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { ringSolve } from '../src/engine/solver';
import { minPaletteDistance } from '../src/image/color';
import { Game } from '../src/engine/game';
import { DEFAULT_SETTINGS } from '../src/engine/types';

describe('starter levels', () => {
  it('have unique ids', () => {
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length);
  });
  for (const p of LEVELS) {
    it(`${p.id}: size, palette and coast-solvability`, () => {
      expect(p.w).toBeLessThanOrEqual(128);
      expect(p.palette.length).toBeGreaterThanOrEqual(5);
      expect(p.palette.length).toBeLessThanOrEqual(12);
      expect(minPaletteDistance(p.palette)).toBeGreaterThan(0.06);
      const shots = ringSolve(p);
      const g = new Game(p, DEFAULT_SETTINGS, 1);
      for (const s of shots) g.applyShot(s.pos, s.color);
      expect(g.status).toBe('won');
      expect(g.wasted).toBe(0);
    });
  }
});
