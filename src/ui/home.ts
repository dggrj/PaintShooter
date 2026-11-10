import { app, type Screen } from '../main';
import { Game } from '../engine/game';
import { starsFor, type Picture } from '../engine/types';
import { deleteCustom, getBest, getWin, hasSave, loadGame, clearGame } from '../storage';
import { confirmDialog, h, modal, thumb } from './dom';
import { debugPanel } from './debug';

const TIERS: [string, (p: Picture) => boolean][] = [
  ['Quick · 16×16', (p) => Math.max(p.w, p.h) <= 16],
  ['Medium · 32×32', (p) => Math.max(p.w, p.h) > 16 && Math.max(p.w, p.h) <= 32],
  ['Long · 64×64', (p) => Math.max(p.w, p.h) > 32],
];

export function homeScreen(): Screen {
  const el = h('div', { class: 'home' });
  let taps = 0;
  let tapTimer = 0;
  const title = h('h1', {
    onclick: () => {
      taps++;
      clearTimeout(tapTimer);
      tapTimer = window.setTimeout(() => (taps = 0), 1200);
      if (taps >= 5) {
        taps = 0;
        app.setPrefs({ debug: !app.prefs.debug });
        render();
      }
    },
  }, 'PaintShooter');

  const render = () => {
    const pics = app.pictures();
    const custom = pics.filter((p) => p.custom);
    const starters = pics.filter((p) => !p.custom);
    el.replaceChildren(
      h(
        'header',
        {},
        title,
        h('div', { class: 'spacer' }),
        app.prefs.debug ? h('button', { class: 'icon', title: 'Debug settings', onclick: () => debugPanel({ onApply: render }) }, '⚙') : null,
      ),
      h('p', { class: 'tagline' }, 'Paint from the inside out. Don’t box yourself in.'),
      h('div', { class: 'section-title' }, 'Your images'),
      h(
        'div',
        { class: 'cards' },
        h('button', { class: 'card upload', onclick: () => app.go('/upload') }, h('div', { class: 'plus' }, '+'), 'Upload image'),
        ...custom.map((p) => card(p, render)),
      ),
      ...TIERS.flatMap(([label, test]) => {
        const list = starters.filter(test);
        return list.length ? [h('div', { class: 'section-title' }, label), h('div', { class: 'cards' }, ...list.map((p) => card(p, render)))] : [];
      }),
    );
  };
  render();
  return { el };
}

function card(p: Picture, rerender: () => void): HTMLElement {
  const best = getBest(p.id);
  const saved = hasSave(p.id);
  let painted: Uint8Array | undefined;
  if (saved) {
    const snap = loadGame(p.id);
    if (snap) {
      try {
        painted = Game.restore(p, snap).board.painted;
      } catch {
        painted = undefined;
      }
    }
  }
  const c = thumb(p, painted);
  const bestPct = best ? Math.floor(best.pct ?? 100) : 0;
  const stars = best ? starsFor(best.pct ?? 100, app.settings.stars) : 0;
  const badge = saved
    ? h('span', { class: 'badge resume' }, 'Resume')
    : best
      ? bestPct >= 100
        ? h('span', { class: 'badge' }, '★★★ 100%')
        : h('span', { class: 'badge stars-badge' }, `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} ${bestPct}%`)
      : null;
  const meta = best ? `Best: ${bestPct}% · ${best.launches} launches` : `${p.w}×${p.h} · ${p.palette.length} colors`;
  return h('button', { class: 'card', onclick: () => open(p, rerender) }, c, badge, h('div', { class: 'name' }, p.name), h('div', { class: 'meta' }, meta));
}

function open(p: Picture, rerender: () => void) {
  const saved = hasSave(p.id);
  const win = getWin(p.id);
  if (!saved && !win && !p.custom) {
    app.go('/play/' + encodeURIComponent(p.id));
    return;
  }
  const best = getBest(p.id);
  const close = modal(
    h(
      'div',
      {},
      h('h2', {}, p.name),
      h('p', {}, `${p.w}×${p.h} · ${p.palette.length} colors${best ? ` · best ${Math.floor(best.pct ?? 100)}% in ${best.launches} launches` : ''}`),
      h(
        'div',
        { class: 'buttons' },
        saved
          ? h('button', { class: 'primary', onclick: () => (close(), app.go('/play/' + encodeURIComponent(p.id))) }, 'Resume')
          : h('button', { class: 'primary', onclick: () => (close(), app.go('/play/' + encodeURIComponent(p.id))) }, win ? 'Play again' : 'Play'),
        saved
          ? h('button', { onclick: () => (clearGame(p.id), close(), app.go('/play/' + encodeURIComponent(p.id))) }, 'Restart')
          : null,
        win ? h('button', { onclick: () => (close(), app.go('/replay/' + encodeURIComponent(p.id))) }, '▶ Replay') : null,
        p.custom
          ? h(
              'button',
              {
                class: 'ghost',
                onclick: () => {
                  close();
                  confirmDialog('Delete image?', `“${p.name}” and its progress will be removed from this device.`, 'Delete', () => {
                    deleteCustom(p.id);
                    rerender();
                  });
                },
              },
              'Delete',
            )
          : null,
      ),
    ),
  );
}
