import { describe, expect, it } from 'vitest';
import { planReplay, circDelta } from '../src/replay/schedule';
import { ringSolve } from '../src/engine/solver';
import { LEVELS } from '../src/levels';
import { encodeLog, decodeLog } from '../src/storage';

describe('replay plan', () => {
  it('schedules every shot in order with robots that never double-book', () => {
    const pic = LEVELS.find((l) => l.id === 'frog')!;
    const log = ringSolve(pic);
    const plan = planReplay(pic, log);
    expect(plan.shots.length).toBe(log.length);
    expect(plan.shots.every((s) => s.cell >= 0)).toBe(true);
    for (let i = 1; i < plan.shots.length; i++) expect(plan.shots[i].fireAt).toBeGreaterThan(plan.shots[i - 1].fireAt);
    expect(new Set(plan.shots.map((s) => s.robot)).size).toBeGreaterThan(1);
  });
  it('circDelta takes the short way round', () => {
    expect(circDelta(1, 63, 64)).toBe(-2);
    expect(circDelta(63, 1, 64)).toBe(2);
  });
  it('log encoding round-trips', () => {
    const log = [{ pos: 0, color: 1 }, { pos: 511, color: 11 }];
    expect(decodeLog(encodeLog(log))).toEqual(log);
  });
});
