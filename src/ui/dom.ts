/** Tiny DOM helpers. */
type Attrs = Record<string, string | number | boolean | ((e: Event) => void) | undefined>;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: (Node | string | null | undefined | false)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (k === 'style') el.setAttribute('style', String(v));
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  for (const kid of kids) if (kid !== null && kid !== undefined && kid !== false) el.append(kid);
  return el;
}

export function modal(content: HTMLElement, opts: { dismissable?: boolean; onClose?: () => void } = {}): () => void {
  const back = h('div', { class: 'modal-back' }, h('div', { class: 'modal' }, content));
  const close = () => {
    back.remove();
    opts.onClose?.();
  };
  if (opts.dismissable !== false)
    back.addEventListener('pointerdown', (e) => {
      if (e.target === back) close();
    });
  document.body.append(back);
  return close;
}

/** In-page confirmation (window.confirm is unavailable in embedded frames). */
export function confirmDialog(title: string, message: string, okLabel: string, onOk: () => void) {
  const close = modal(
    h(
      'div',
      {},
      h('h2', {}, title),
      h('p', {}, message),
      h(
        'div',
        { class: 'buttons' },
        h('button', { class: 'primary', onclick: () => (close(), onOk()) }, okLabel),
        h('button', { onclick: () => close() }, 'Cancel'),
      ),
    ),
  );
}

export function toast(msg: string, ms = 2200) {
  const t = h('div', { class: 'toast' }, msg);
  document.body.append(t);
  setTimeout(() => t.remove(), ms);
}

/** Draw a picture into a small canvas (1px per cell; CSS scales it). */
export function thumb(pic: { w: number; h: number; palette: string[]; pixels: Uint8Array }, painted?: Uint8Array): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = pic.w;
  c.height = pic.h;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(pic.w, pic.h);
  const rgb = pic.palette.map((hex) => {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  });
  for (let i = 0; i < pic.pixels.length; i++) {
    const [r, g, b] = rgb[pic.pixels[i]];
    const a = painted && !painted[i] ? 60 : 255;
    img.data.set([r, g, b, a], i * 4);
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Segmented option buttons. */
export function seg<T extends string | number>(options: [T, string][], value: T, onChange: (v: T) => void): HTMLElement {
  const row = h('div', { class: 'row' });
  const render = (cur: T) => {
    row.replaceChildren(
      ...options.map(([v, label]) =>
        h(
          'button',
          {
            class: v === cur ? 'on' : '',
            type: 'button',
            onclick: () => {
              onChange(v);
              render(v);
            },
          },
          label,
        ),
      ),
    );
  };
  render(value);
  return row;
}
