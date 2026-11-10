import { Board, resolveShot } from '../engine/board';
import { laneAt, perimeterLength } from '../engine/gun';
import type { Picture, SealRule, ShotRecord } from '../engine/types';

export interface ScheduledShot {
  pos: number;
  cell: number;
  /** Cell the shot splatted on harmlessly, or -1. */
  fizzled: number;
  /** Pixels this shot sealed off (they show as holes). */
  sealed: number[];
  color: number;
  robot: number;
  /** When the robot starts moving toward this lane (s). */
  moveAt: number;
  /** When it fires (s). */
  fireAt: number;
  /** Unwrapped perimeter position the robot starts from / ends at. */
  from: number;
  to: number;
}

export interface ReplayPlan {
  shots: ScheduledShot[];
  robots: number;
  duration: number;
  P: number;
}

export const TEAM_TINTS = ['#ffd6e0', '#c8f7dc', '#d6e4ff', '#fff1b8', '#e9d5ff', '#ffd8b8', '#c9f2f2', '#f0f0f0', '#ffe0f7', '#dcffc8', '#d0d7ff', '#ffe9c2'];

/**
 * Turn a winning shot log into a choreographed replay: a team of robots
 * share the work, each taking the next shot it can reach soonest, so the
 * picture blooms from the inside out while robots zip around the track.
 */
export function planReplay(pic: Picture, log: ShotRecord[], rule: SealRule = 'continue', duration?: number): ReplayPlan {
  const { w, h } = pic;
  const P = perimeterLength(w, h);
  const n = Math.max(w, h);
  const robots = n <= 16 ? 5 : n <= 32 ? 8 : n <= 64 ? 12 : 16;
  const total = duration ?? Math.max(8, Math.min(30, log.length / 40));
  const dt = total / Math.max(1, log.length);
  const board = new Board(pic);

  // Robots start evenly spaced around the track.
  const home = Array.from({ length: robots }, (_, i) => (i * P) / robots + P / robots / 2);
  const rPos = home.slice();
  const rFree = new Array(robots).fill(0);
  // Each robot needs a few slots between shots so motion stays readable.
  const cooldown = dt * Math.max(2, robots * 0.6);

  const shots: ScheduledShot[] = [];
  log.forEach((s, i) => {
    const lane = laneAt(s.pos, w, h);
    const { cell, fizzled, sealed } = resolveShot(board, lane, s.color, rule);
    const fireAt = (i + 1) * dt;
    // Pick the robot that can get there with least travel, preferring free ones.
    let best = 0;
    let bestCost = Infinity;
    for (let r = 0; r < robots; r++) {
      const d = circDelta(rPos[r], s.pos, P);
      const late = Math.max(0, rFree[r] - fireAt);
      // Stay near your own stretch of track so the team spreads out.
      const cost = Math.abs(d) + 0.8 * Math.abs(circDelta(home[r], s.pos, P)) + late * 1e4;
      if (cost < bestCost) {
        bestCost = cost;
        best = r;
      }
    }
    const from = rPos[best];
    const to = from + circDelta(from, s.pos, P);
    const moveAt = Math.min(fireAt, Math.max(rFree[best] - cooldown * 0.5, fireAt - cooldown));
    shots.push({ pos: s.pos, cell, fizzled, sealed, color: s.color, robot: best, moveAt, fireAt, from, to });
    rPos[best] = to;
    rFree[best] = fireAt + cooldown;
  });
  return { shots, robots, duration: total, P };
}

/** Signed shortest distance from a to b around a loop of length P. */
export function circDelta(a: number, b: number, P: number): number {
  let d = (((b - a) % P) + P) % P;
  if (d > P / 2) d -= P;
  return d;
}
