import { strawberry } from '../src/levels/small';
import { hexToRgb, writePng } from './png';

/** Render the strawberry starter as app icons (with a rounded dark backdrop). */
export async function main() {
  for (const size of [192, 512]) {
    const img = new Uint8Array(size * size * 4);
    const pad = Math.round(size * 0.12);
    const s = Math.floor((size - 2 * pad) / 16);
    const off = Math.floor((size - s * 16) / 2);
    const rgb = strawberry.palette.map(hexToRgb);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const o = (y * size + x) * 4;
        let c: [number, number, number] = [0x16, 0x13, 0x1f];
        const cx = Math.floor((x - off) / s);
        const cy = Math.floor((y - off) / s);
        if (cx >= 0 && cy >= 0 && cx < 16 && cy < 16) {
          const idx = strawberry.pixels[cy * 16 + cx];
          if (idx !== 0) c = rgb[idx];
        }
        img.set([...c, 255], o);
      }
    writePng(`public/icon-${size}.png`, size, size, img);
  }
  console.log('icons written');
}
