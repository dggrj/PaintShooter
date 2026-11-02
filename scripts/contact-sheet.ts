import { LEVELS } from '../src/levels';
import { hexToRgb, writePng } from './png';

export async function main(args: string[]) {
  const out = args[0] ?? 'contact-sheet.png';
  const filter = args[1];
  const list = filter ? LEVELS.filter((l) => l.id.includes(filter)) : LEVELS;
  const cell = 256;
  const pad = 12;
  const cols = Math.min(4, list.length);
  const rows = Math.ceil(list.length / cols);
  const W = cols * (cell + pad) + pad;
  const H = rows * (cell + pad) + pad;
  const img = new Uint8Array(W * H * 4).fill(40);
  for (let i = 3; i < img.length; i += 4) img[i] = 255;
  list.forEach((p, i) => {
    const ox = pad + (i % cols) * (cell + pad);
    const oy = pad + Math.floor(i / cols) * (cell + pad);
    const s = Math.floor(cell / Math.max(p.w, p.h));
    const rgb = p.palette.map(hexToRgb);
    for (let y = 0; y < p.h * s; y++)
      for (let x = 0; x < p.w * s; x++) {
        const c = rgb[p.pixels[Math.floor(y / s) * p.w + Math.floor(x / s)]];
        const o = ((oy + y) * W + ox + x) * 4;
        img[o] = c[0];
        img[o + 1] = c[1];
        img[o + 2] = c[2];
      }
  });
  writePng(out, W, H, img);
  list.forEach((p, i) => console.log(`${i + 1}. ${p.name} (${p.w}x${p.h}, ${p.palette.length} colors)`));
  console.log('wrote', out);
}
