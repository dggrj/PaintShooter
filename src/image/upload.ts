/** Browser-side image loading + high-quality downscaling. */

export type ShapeMode = 'square' | 'whole';

export async function loadImage(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
}

/** Board dimensions for a source image: longest side = size. */
export function targetDims(srcW: number, srcH: number, size: number, shape: ShapeMode): { w: number; h: number } {
  if (shape === 'square') return { w: size, h: size };
  const s = size / Math.max(srcW, srcH);
  return { w: Math.max(4, Math.round(srcW * s)), h: Math.max(4, Math.round(srcH * s)) };
}

/**
 * Downscale with repeated halving (area-average-ish) for clean results.
 * 'square' centre-crops; 'whole' keeps the aspect ratio.
 */
export function downscale(src: CanvasImageSource & { width: number; height: number }, size: number, shape: ShapeMode): { data: Uint8ClampedArray; w: number; h: number } {
  const sw = src.width;
  const sh = src.height;
  let sx = 0;
  let sy = 0;
  let cw = sw;
  let ch = sh;
  if (shape === 'square') {
    const m = Math.min(sw, sh);
    sx = (sw - m) / 2;
    sy = (sh - m) / 2;
    cw = ch = m;
  }
  const { w, h } = targetDims(cw, ch, size, shape);
  // First pass: crop into a canvas no larger than 8× the target.
  let curW = Math.min(cw, w * 8);
  let curH = Math.min(ch, h * 8);
  let cur = document.createElement('canvas');
  cur.width = Math.round(curW);
  cur.height = Math.round(curH);
  let ctx = cur.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, sx, sy, cw, ch, 0, 0, cur.width, cur.height);
  while (cur.width / 2 >= w && cur.height / 2 >= h) {
    const next = document.createElement('canvas');
    next.width = Math.max(w, Math.round(cur.width / 2));
    next.height = Math.max(h, Math.round(cur.height / 2));
    const nctx = next.getContext('2d')!;
    nctx.imageSmoothingEnabled = true;
    nctx.imageSmoothingQuality = 'high';
    nctx.drawImage(cur, 0, 0, next.width, next.height);
    cur = next;
    ctx = nctx;
  }
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const octx = out.getContext('2d', { willReadFrequently: true })!;
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(cur, 0, 0, w, h);
  return { data: octx.getImageData(0, 0, w, h).data, w, h };
}
