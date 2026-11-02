import { describe, expect, it } from 'vitest';
import { Board } from '../src/engine/board';
import { pureGreedy, ringSolve } from '../src/engine/solver';
import type { Picture } from '../src/engine/types';
import { Rng } from '../src/engine/rng';

function synth(n: number, k: number, kind: 'circle' | 'noise' | 'blobs', seed = 1): Picture {
  const px = new Uint8Array(n * n);
  const r = new Rng(seed);
  const pts = Array.from({ length: 6 }, () => [r.next() * n, r.next() * n, r.int(k)]);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let c = 0;
      if (kind === 'circle') c = Math.min(k - 1, Math.floor(Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2 / k)));
      else if (kind === 'noise') c = r.int(k);
      else {
        let bd = 1e9;
        for (const [px_, py, pc] of pts) { const d = (x - px_) ** 2 + (y - py) ** 2; if (d < bd) { bd = d; c = pc; } }
      }
      px[y * n + x] = c;
    }
  return { id: kind, name: kind, w: n, h: n, palette: Array.from({ length: k }, () => '#000'), pixels: px };
}

describe('solvers', () => {
  it('ring strategy solves anything (coast travel)', () => {
    for (const kind of ['circle', 'noise', 'blobs'] as const)
      for (const n of [5, 16, 32]) {
        const p = synth(n, 6, kind);
        const shots = ringSolve(p);
        expect(shots.length).toBe(n * n);
      }
  });
  it('pure greedy report', () => {
    const rows: string[] = [];
    for (const kind of ['circle', 'blobs', 'noise'] as const)
      for (const n of [16, 32]) {
        const t = performance.now();
        const res = [0, 0.3, 0.6, 1.5].map((dw) => pureGreedy(synth(n, 6, kind), { dangerWeight: dw })).sort((a, b) => b.painted - a.painted)[0];
        rows.push(`${kind} ${n}: solved=${res.solved} ${res.painted}/${res.total} launches=${res.launches.length} ${(performance.now() - t).toFixed(0)}ms`);
      }
    console.log(rows.join('\n'));
    expect(new Board(synth(4, 2, 'noise')).remaining).toBe(16);
  });
});
