import { describe, expect, it } from 'vitest';
import { posterize, despeckle } from '../src/image/posterize';
import { minPaletteDistance } from '../src/image/color';

function gradient(w: number, h: number): Uint8ClampedArray {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      d[i] = (x / w) * 255;
      d[i + 1] = (y / h) * 255;
      d[i + 2] = 128 + Math.sin(x / 3) * 100;
      d[i + 3] = 255;
    }
  return d;
}

describe('posterize', () => {
  it('respects a fixed colour count', () => {
    const r = posterize(gradient(48, 48), 48, 48, { colors: 8, smooth: false });
    expect(r.palette.length).toBe(8);
    expect(r.pixels.length).toBe(48 * 48);
    expect(Math.max(...r.pixels)).toBe(7);
  });

  it('auto picks within 5..12 and keeps colours distinguishable', () => {
    const r = posterize(gradient(64, 64), 64, 64, { colors: 'auto' });
    expect(r.palette.length).toBeGreaterThanOrEqual(5);
    expect(r.palette.length).toBeLessThanOrEqual(12);
    expect(minPaletteDistance(r.palette)).toBeGreaterThanOrEqual(0.05);
  });

  it('keeps exact colours for already-flat art', () => {
    const d = new Uint8ClampedArray(4 * 4 * 4);
    const cols = [[255, 0, 0], [0, 0, 255], [255, 255, 255]];
    for (let i = 0; i < 16; i++) d.set([...cols[i % 3], 255], i * 4);
    const r = posterize(d, 4, 4, { colors: 'auto', smooth: false });
    expect(r.palette.sort()).toEqual(['#0000ff', '#ff0000', '#ffffff']);
  });

  it('despeckle removes isolated pixels', () => {
    const px = new Uint8Array([0, 0, 0, 0, 1, 0, 0, 0, 0]);
    expect(Array.from(despeckle(px, 3, 3))).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });
});
