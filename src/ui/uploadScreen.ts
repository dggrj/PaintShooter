import { app, type Screen } from '../main';
import type { Picture } from '../engine/types';
import { posterize, type PosterizeResult } from '../image/posterize';
import { downscale, loadImage, type ShapeMode } from '../image/upload';
import { addCustom } from '../storage';
import { h, seg, thumb, toast } from './dom';

export function uploadScreen(): Screen {
  let source: ImageBitmap | HTMLImageElement | null = null;
  let srcUrl = '';
  let size = 48;
  let colors: number | 'auto' = 'auto';
  let shape: ShapeMode = 'square';
  let smooth = true;
  let result: (PosterizeResult & { w: number; h: number }) | null = null;
  let timer = 0;

  const fileInput = h('input', { type: 'file', accept: 'image/*', style: 'display:none' }) as HTMLInputElement;
  const drop = h('div', { class: 'drop', onclick: () => fileInput.click() }, h('div', { style: 'font-size:32px' }, '🖼️'), h('div', {}, 'Tap to choose a photo or picture'), h('div', { class: 'hint' }, 'Or drop an image here. It never leaves your device.'));
  const editor = h('div', { class: 'form', style: 'display:none' });
  const original = h('img', { alt: 'Original' }) as HTMLImageElement;
  const previewWrap = h('figure', {});
  const palStrip = h('div', { class: 'pal-strip' });
  const info = h('div', { class: 'hint' });
  const nameInput = h('input', { type: 'text', value: 'My picture', maxlength: 40 }) as HTMLInputElement;

  const sizeLabel = h('span', {}, `${size}×${size}`);
  const sizeRange = h('input', { type: 'range', min: 16, max: 128, step: 8, value: size }) as HTMLInputElement;
  sizeRange.oninput = () => {
    size = +sizeRange.value;
    sizeLabel.textContent = `${size}×${size}`;
    schedule();
  };
  const colorLabel = h('span', {}, 'Auto');
  const colorRange = h('input', { type: 'range', min: 4, max: 12, step: 1, value: 4 }) as HTMLInputElement;
  colorRange.oninput = () => {
    colors = +colorRange.value === 4 ? 'auto' : +colorRange.value;
    colorLabel.textContent = colors === 'auto' ? 'Auto' : String(colors);
    schedule();
  };
  const smoothBox = h('input', { type: 'checkbox' }) as HTMLInputElement;
  smoothBox.checked = smooth;
  smoothBox.onchange = () => {
    smooth = smoothBox.checked;
    schedule();
  };

  editor.append(
    h('div', { class: 'upload-preview' }, h('figure', {}, original, 'Original'), previewWrap),
    palStrip,
    info,
    h('label', {}, h('span', {}, 'Size: ', sizeLabel), sizeRange),
    h('div', { class: 'hint' }, '16–32 is a quick game, 48–64 is a long one, and 96+ is an epic.'),
    h('label', {}, h('span', {}, 'Colours: ', colorLabel), colorRange),
    h('div', { class: 'hint' }, 'Auto picks 6–10. Fewer colours means bigger regions and an easier, calmer game.'),
    h('label', {}, 'Shape', seg<ShapeMode>([['square', 'Square crop'], ['whole', 'Whole image']], shape, (v) => ((shape = v), schedule()))),
    h('label', { class: 'check' }, smoothBox, 'Clean up stray pixels'),
    h('label', {}, 'Name', nameInput),
    h('div', { class: 'buttons', style: 'display:flex;gap:8px' }, h('button', { class: 'primary', style: 'flex:1', onclick: () => save() }, 'Save & play'), h('button', { onclick: () => fileInput.click() }, 'Choose another')),
  );

  const el = h(
    'div',
    { class: 'upload-screen' },
    h('div', { class: 'topbar' }, h('button', { class: 'icon', onclick: () => app.go('/') }, '←'), h('div', { class: 'title' }, 'Upload image')),
    drop,
    editor,
    fileInput,
  );

  const schedule = () => {
    clearTimeout(timer);
    timer = window.setTimeout(process, 120);
  };

  const process = () => {
    if (!source) return;
    const { data, w, h: hh } = downscale(source, size, shape);
    const r = posterize(data, w, hh, { colors, smooth });
    result = { ...r, w, h: hh };
    const c = thumb({ w, h: hh, palette: r.palette, pixels: r.pixels });
    previewWrap.replaceChildren(c, `Game board · ${w}×${hh}`);
    palStrip.replaceChildren(...r.palette.map((p) => h('span', { style: `background:${p}` })));
    const few = r.palette.length < 5 ? ' This image has very few colours, so it will be a simple one.' : '';
    info.textContent = `${r.palette.length} colours · ${w * hh} pixels.${few}`;
  };

  const take = async (file: File | undefined | null) => {
    if (!file || !file.type.startsWith('image/')) return;
    try {
      source = await loadImage(file);
    } catch {
      toast('Could not read that image.');
      return;
    }
    if (srcUrl) URL.revokeObjectURL(srcUrl);
    srcUrl = URL.createObjectURL(file);
    original.src = srcUrl;
    nameInput.value = file.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'My picture';
    drop.style.display = 'none';
    editor.style.display = '';
    process();
  };

  fileInput.onchange = () => void take(fileInput.files?.[0]);
  drop.addEventListener('dragover', (e) => {
    e.preventDefault();
    drop.classList.add('over');
  });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('over');
    void take(e.dataTransfer?.files?.[0]);
  });

  const save = () => {
    if (!result) return;
    const pic: Picture = {
      id: 'u' + Date.now().toString(36),
      name: nameInput.value.trim() || 'My picture',
      w: result.w,
      h: result.h,
      palette: result.palette,
      pixels: result.pixels,
      custom: true,
      theme: 'custom',
    };
    addCustom(pic);
    app.go('/play/' + encodeURIComponent(pic.id));
  };

  return {
    el,
    destroy() {
      clearTimeout(timer);
      if (srcUrl) URL.revokeObjectURL(srcUrl);
    },
  };
}
