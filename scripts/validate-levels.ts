import { LEVELS } from '../src/levels';
import { pureGreedy, ringSolve } from '../src/engine/solver';
import { minPaletteDistance } from '../src/image/color';

export async function main(args: string[]) {
  const quick = args.includes('--quick');
  let bad = 0;
  for (const p of LEVELS) {
    const issues: string[] = [];
    if (p.w > 128 || p.h > 128) issues.push('too large');
    if (p.palette.length < 5 || p.palette.length > 12) issues.push(`palette ${p.palette.length} not in 5..12`);
    const md = minPaletteDistance(p.palette);
    if (md < 0.06) issues.push(`two colours too similar (ΔOK ${md.toFixed(3)})`);
    const ring = ringSolve(p);
    let pure = '';
    if (!quick) {
      const t = performance.now();
      const best = [0, 0.3, 0.6, 1.5]
        .map((dangerWeight) => pureGreedy(p, { dangerWeight }))
        .sort((a, b) => b.painted - a.painted || a.launches.length - b.launches.length)[0];
      pure = best.solved
        ? `pure: SOLVED in ${best.launches.length} launches`
        : `pure: greedy reached ${((best.painted / best.total) * 100).toFixed(0)}%`;
      pure += ` (${(performance.now() - t).toFixed(0)}ms)`;
    }
    if (issues.length) bad++;
    console.log(`${issues.length ? '✗' : '✓'} ${p.name.padEnd(16)} ${p.w}x${p.h} ${p.palette.length} colors, min ΔOK ${md.toFixed(3)}, coast: ${ring.length} shots  ${pure} ${issues.join('; ')}`);
  }
  if (bad) process.exitCode = 1;
}
