import { describe, expect, it } from 'vitest';
import { Board } from '../src/engine/board';
import { Game } from '../src/engine/game';
import { cornerOffset, laneAt, perimeterLength } from '../src/engine/gun';
import { DEFAULT_SETTINGS as BASE, type Picture } from '../src/engine/types';

const DEFAULT_SETTINGS = { ...BASE, travel: 'pure' as const };

function pic(rows: string[], legend = 'ABCDEFGHIJKL'): Picture {
  const h = rows.length;
  const w = rows[0].length;
  const pixels = new Uint8Array(w * h);
  rows.forEach((r, y) => [...r].forEach((ch, x) => (pixels[y * w + x] = legend.indexOf(ch))));
  const n = Math.max(...pixels) + 1;
  return { id: 't', name: 't', w, h, palette: Array.from({ length: n }, (_, i) => `#${i}${i}${i}`), pixels };
}

describe('landing rule', () => {
  it('matches the agreed example: lands on the reachable match nearest centre', () => {
    // target : G R G R R G B   (G=0 R=1 B=2), col 4 already painted
    const p = pic(['ABABBAC']);
    const b = new Board(p);
    b.paint(4);
    const lane = { side: 'left' as const, index: 0 };
    expect(b.landing(lane, 1)).toBe(3);
    b.paint(3);
    expect(b.landing(lane, 1)).toBe(1);
    b.paint(1);
    expect(b.landing(lane, 1)).toBe(-1);
  });

  it('flies past the centre when nothing blocks and picks nearest centre', () => {
    const b = new Board(pic(['BAAAAAB']));
    // centre index 3 -> lands at 3 regardless of side
    expect(b.landing({ side: 'left', index: 0 }, 0)).toBe(3);
    expect(b.landing({ side: 'right', index: 0 }, 0)).toBe(3);
  });

  it('breaks ties toward the cell farther from the shooter', () => {
    const b = new Board(pic(['BAAB'])); // centre 1.5: cells 1 and 2 tie
    expect(b.landing({ side: 'left', index: 0 }, 0)).toBe(2);
    expect(b.landing({ side: 'right', index: 0 }, 0)).toBe(1);
  });

  it('works on columns from top and bottom', () => {
    const b = new Board(pic(['A', 'B', 'B', 'A', 'B']));
    expect(b.landing({ side: 'top', index: 0 }, 1)).toBe(2); // centre row 2
    b.paint(2);
    expect(b.landing({ side: 'top', index: 0 }, 1)).toBe(1);
    expect(b.landing({ side: 'bottom', index: 0 }, 1)).toBe(4);
    expect(b.landing({ side: 'bottom', index: 0 }, 0)).toBe(3);
  });
});

describe('sealing', () => {
  it('detects a cell blocked on all four sides', () => {
    const b = new Board(pic(['AAA', 'AAA', 'AAA']));
    b.paint(1); // top-middle
    b.paint(3); // middle-left
    b.paint(5); // middle-right
    expect(b.sealedAfter(5)).toEqual([]);
    b.paint(7); // bottom-middle
    expect(b.sealedAfter(7)).toEqual([4]);
    expect(b.allSealed()).toEqual([4]);
  });

  it('edge cells can never be sealed', () => {
    const b = new Board(pic(['AAA', 'AAA', 'AAA']));
    for (const c of [1, 3, 4, 5, 7]) b.paint(c);
    expect(b.allSealed()).toEqual([]);
  });
});

describe('gun path', () => {
  it('walks clockwise from top-left', () => {
    const w = 3,
      h = 2;
    const seq = Array.from({ length: perimeterLength(w, h) }, (_, i) => laneAt(i, w, h));
    expect(seq.map((l) => `${l.side[0]}${l.index}`).join(' ')).toBe('t0 t1 t2 r0 r1 b2 b1 b0 l1 l0');
  });
  it('corner offsets', () => {
    expect(laneAt(cornerOffset('tr', 3, 2), 3, 2)).toEqual({ side: 'right', index: 0 });
    expect(laneAt(cornerOffset('br', 3, 2), 3, 2)).toEqual({ side: 'bottom', index: 2 });
    expect(laneAt(cornerOffset('bl', 3, 2), 3, 2)).toEqual({ side: 'left', index: 1 });
  });
});

describe('game', () => {
  const p = pic(['AAAA', 'ABBA', 'ABBA', 'AAAA']);

  it('pure manual: holding fires lanes in order from the corner', () => {
    const g = new Game(p, { ...DEFAULT_SETTINGS, fireRate: 10 }, 1);
    g.selectColor(1);
    g.press();
    expect(g.shots).toBe(1);
    g.update(0.35); // 3 more lanes
    expect(g.log.map((s) => s.pos)).toEqual([0, 1, 2, 3]);
    g.release();
    expect(g.launches).toBe(1);
    // col 0 and col 3 have no B -> wasted
    expect(g.wasted).toBe(2);
    expect(g.board.remainingByColor[1]).toBe(2);
  });

  it('pure limited: burst runs to completion even after release', () => {
    const g = new Game(p, { ...DEFAULT_SETTINGS, trigger: 'limited', burst: 'custom', burstCustom: 5, fireRate: 10 }, 1);
    g.press();
    g.release();
    g.update(1);
    expect(g.shots).toBe(5);
    expect(g.launchActive).toBe(false);
  });

  it('cycle mode advances colour per launch and forces manual', () => {
    const g = new Game(p, { ...DEFAULT_SETTINGS, colorMode: 'cycle', trigger: 'limited' }, 1);
    expect(g.settings.trigger).toBe('manual');
    expect(g.currentColor).toBe(0);
    g.press();
    g.release();
    expect(g.currentColor).toBe(1);
  });

  it('random mode is deterministic for a seed and only offers remaining colours', () => {
    const a = new Game(p, { ...DEFAULT_SETTINGS, colorMode: 'random' }, 42);
    const b = new Game(p, { ...DEFAULT_SETTINGS, colorMode: 'random' }, 42);
    expect(a.queue).toEqual(b.queue);
    expect(a.queue.length).toBe(3);
  });

  it('snapshot/restore reproduces the board', () => {
    const g = new Game(p, { ...DEFAULT_SETTINGS, fireRate: 10 }, 7);
    g.selectColor(1);
    g.press();
    g.update(0.2);
    g.release();
    expect(g.status).toBe('playing');
    g.setCorner('br');
    g.selectColor(1);
    g.press();
    g.update(0.3);
    g.release();
    const r = Game.restore(p, JSON.parse(JSON.stringify(g.snapshot())));
    expect(Array.from(r.board.painted)).toEqual(Array.from(g.board.painted));
    expect(r.launches).toBe(g.launches);
    expect(r.corner).toBe('br');
  });

  it('coast mode keeps orbiting between holds and only fires while held', () => {
    const g = new Game(p, { ...DEFAULT_SETTINGS, travel: 'coast', fireRate: 10 }, 1);
    g.press(); // fires lane 0
    g.release();
    g.update(0.5); // coasts ~5 lanes without firing
    expect(g.shots).toBe(1);
    g.press();
    expect(g.shots).toBe(2);
    expect(g.log[1].pos).toBe(5);
  });

  it('loses when a cell is sealed', () => {
    // 3x3 all A: pure fire from tl hits col0,col1,col2,row0,... centre gets sealed? Use explicit shots.
    const q = pic(['BAB', 'AAA', 'BAB']);
    const g = new Game(q, { ...DEFAULT_SETTINGS, sealRule: 'gameover' }, 1);
    // Paint the four edge-middles (A) without painting the centre first.
    g.applyShot(0, 0); // col0 from top: A at row1 (centre of column)
    expect(g.board.painted[3]).toBe(1);
    g.applyShot(3, 0); // row0 from right -> (1,0)
    g.applyShot(5, 0); // row2 from right -> (1,2)
    // col 2 from top -> (2,1): now centre (1,1) is closed on all sides
    g.applyShot(2, 0);
    // centre is A and nearest-centre... column 2 from top lands at row 1 (2,1)
    expect(g.status).toBe('lost');
    expect(g.sealed).toEqual([4]);
  });
});
