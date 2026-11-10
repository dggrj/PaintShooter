import { app, type Screen } from '../main';
import { Game, type GameStatus, type ShotEvent } from '../engine/game';
import { laneAt } from '../engine/gun';
import { ringSolve } from '../engine/solver';
import { starsFor, type Corner, type Picture, type ShotRecord } from '../engine/types';
import { BoardView, type DrawState } from '../render/boardView';
import { buzz, click, loseSound, puff, splat, thud, winJingle } from '../audio';
import { clearGame, getBest, getWin, loadGame, recordBest, saveGame, setWin } from '../storage';
import { confirmDialog, h, modal, toast } from './dom';
import { debugPanel } from './debug';
import { LEVELS } from '../levels';

const CORNER_LABEL: Record<Corner, string> = { tl: '↖', tr: '↗', bl: '↙', br: '↘' };

export function gameScreen(pic: Picture): Screen {
  let game: Game;
  const snap = loadGame(pic.id);
  try {
    game = snap ? Game.restore(pic, snap) : new Game(pic, app.settings);
  } catch {
    game = new Game(pic, app.settings);
  }

  // ------------------------------------------------------------ DOM
  const canvas = h('canvas', { 'aria-label': `${pic.name} canvas` });
  const stage = h('div', { class: 'stage' }, canvas);
  const stats = h('div', { class: 'stats' });
  const paletteEl = h('div', { class: 'palette' });
  const fireBtn = h('button', { class: 'fire', 'aria-label': 'Fire' });
  const cornersEl = h('div', { class: 'corners' });
  const btnGhost = h('button', { class: 'icon', title: 'Toggle guide image' }, '👁');
  const btnMute = h('button', { class: 'icon', title: 'Sound' });
  const btnUndo = h('button', { class: 'icon', title: 'Undo last launch (debug)' }, '⤺');
  const btnDebug = h('button', { class: 'icon', title: 'Playtest settings' }, '⚙');
  const btnFinish = h('button', { class: 'icon', title: 'Finish and score this round' }, '🏁');

  const el = h(
    'div',
    { class: 'game' },
    h(
      'div',
      { class: 'topbar' },
      h('button', { class: 'icon', title: 'Back', onclick: () => app.go('/') }, '←'),
      h('div', { class: 'title' }, pic.name),
      app.prefs.allowUndo && app.prefs.debug ? btnUndo : null,
      btnFinish,
      btnGhost,
      btnMute,
      h('button', { class: 'icon', title: 'Restart', onclick: () => confirmRestart() }, '↻'),
      app.prefs.debug ? btnDebug : null,
    ),
    stats,
    stage,
    h('div', { class: 'controls' }, paletteEl, h('div', { class: 'action-row' }, cornersEl, fireBtn)),
  );

  const view = new BoardView(canvas, pic);
  view.ghost = app.prefs.ghost;
  view.ghostOpacity = app.prefs.ghostOpacity;
  view.resetPaint(game.board.painted, game.board.holes);

  // ------------------------------------------------------------ game wiring
  let lastShotAt = -1;
  let endHandled = false;
  let unsub: () => void = () => {};
  let autoplay: ShotRecord[] | null = null;
  let autoIdx = 0;
  let saveTimer = 0;
  let overlayKey = '';
  let overlay: Pick<DrawState, 'preview' | 'danger'> = {};

  const now = () => performance.now() / 1000;

  // One-time explanations the first time each thing happens in a round.
  let toldHole = false;
  let toldFizzle = false;

  const onShot = (e: ShotEvent) => {
    view.shoot(e.pos, e.cell, e.color, now(), { fizzled: e.fizzled, sealed: e.sealed });
    lastShotAt = now();
    if (e.cell >= 0) {
      splat(e.color / Math.max(1, pic.palette.length - 1));
      buzz(6);
    } else puff();
    if (e.sealed.length && game.settings.sealRule === 'continue') {
      setTimeout(() => {
        thud();
        buzz(30);
      }, 120);
      if (!toldHole) {
        toldHole = true;
        toast(e.sealed.length > 1 ? `${e.sealed.length} pixels got sealed off. They stay blank; keep going!` : 'A pixel got sealed off. It stays blank; keep going!', 3200);
      }
    }
    if (e.fizzled >= 0 && !toldFizzle) {
      toldFizzle = true;
      toast('Blocked! That shot would have sealed a pixel, so it splatted.', 3200);
    }
  };

  const attach = () => {
    unsub();
    unsub = game.on({
      shot: onShot,
      change: () => {
        renderHud();
        if (!game.launchActive) scheduleSave();
      },
      status: (s) => onStatus(s),
    });
  };
  attach();

  const scheduleSave = () => {
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(persist, 250);
  };
  const persist = () => {
    if (game.status === 'playing' && game.shots > 0 && !autoplay) saveGame(pic.id, game.snapshot());
  };

  const onStatus = (s: GameStatus) => {
    renderHud();
    if (endHandled || s === 'playing') return;
    endHandled = true;
    clearGame(pic.id);
    if (s === 'won' || s === 'finished') {
      const pct = Math.floor(game.percent * 10) / 10;
      const score = { launches: game.launches, shots: game.shots, wasted: game.wasted, pct };
      const newBest = !autoplay && recordBest(pic.id, score);
      if (newBest || autoplay || !getWin(pic.id)) setWin(pic.id, { settings: { ...game.settings }, log: game.log.slice(), ...score, at: Date.now() });
      setTimeout(() => {
        if (starsFor(pct, game.settings.stars) > 0) winJingle();
        buzz(40);
        showResult(newBest);
      }, 900);
    } else {
      setTimeout(() => {
        loseSound();
        buzz(120);
      }, 150);
      setTimeout(showLose, 1300);
    }
  };

  const restart = () => {
    clearGame(pic.id);
    game = new Game(pic, app.settings);
    endHandled = false;
    autoplay = null;
    attach();
    toldHole = toldFizzle = false;
    view.resetPaint();
    renderHud();
  };

  const confirmFinish = () => {
    if (game.status !== 'playing' || game.shots === 0) return;
    const pct = Math.floor(game.percent);
    confirmDialog('Finish this round?', `You'll be scored on what's painted so far: ${pct}%.`, 'Finish', () => game.finish());
  };

  const confirmRestart = () => {
    if (game.shots === 0 || game.status !== 'playing') return restart();
    const close = modal(
      h(
        'div',
        {},
        h('h2', {}, 'Restart?'),
        h('p', {}, 'Your progress on this image will be lost.'),
        h('div', { class: 'buttons' }, h('button', { class: 'primary', onclick: () => (close(), restart()) }, 'Restart'), h('button', { onclick: () => close() }, 'Cancel')),
      ),
    );
  };

  const starRow = (n: number) => h('div', { class: 'stars', 'aria-label': `${n} of 3 stars` }, '★'.repeat(n) + '☆'.repeat(3 - n));

  const showResult = (newBest: boolean) => {
    const best = getBest(pic.id);
    const idx = LEVELS.findIndex((l) => l.id === pic.id);
    const next = idx >= 0 ? LEVELS[idx + 1] : undefined;
    const pct = Math.floor(game.percent * 10) / 10;
    const stars = starsFor(pct, game.settings.stars);
    const perfect = game.board.remaining === 0;
    const title = perfect ? '🎨 Masterpiece!' : stars >= 2 ? 'So close!' : stars === 1 ? 'Nicely painted' : 'Round over';
    const why = perfect
      ? `${pic.name} is complete.`
      : game.board.reachableLeft === 0
        ? 'Every pixel left was sealed off, so the round ended.'
        : game.settings.sealRule === 'fizzle' && !game.hasSafeMove()
          ? 'No safe shots were left, so the round ended.'
          : 'You finished the round early.';
    const bestPct = best?.pct ?? 100;
    const close = modal(
      h(
        'div',
        {},
        h('h2', {}, title),
        h('p', {}, why),
        h('div', { class: 'bigpct' }, `${Math.floor(pct)}%`),
        starRow(stars),
        h(
          'div',
          { class: 'scoreline' },
          h('div', {}, h('b', {}, String(game.launches)), h('span', {}, 'launches')),
          game.settings.sealRule === 'continue'
            ? h('div', {}, h('b', {}, String(game.board.holeCount)), h('span', {}, 'sealed off'))
            : h('div', {}, h('b', {}, String(game.shots)), h('span', {}, 'shots')),
          h('div', {}, h('b', {}, String(game.wasted)), h('span', {}, 'wasted')),
        ),
        best ? h('div', { class: 'best' }, newBest ? '★ New best!' : `Best: ${Math.floor(bestPct)}% in ${best.launches} launches`) : null,
        h(
          'div',
          { class: 'buttons' },
          h('button', { class: 'primary', onclick: () => (close(), app.go('/replay/' + encodeURIComponent(pic.id))) }, '▶ Watch replay'),
          !perfect ? h('button', { onclick: () => (close(), restart()) }, 'Try again') : null,
          next ? h('button', { onclick: () => (close(), app.go('/play/' + encodeURIComponent(next.id))) }, 'Next image') : null,
          h('button', { class: 'ghost', onclick: () => (close(), app.go('/')) }, 'Menu'),
        ),
      ),
      { dismissable: false },
    );
  };

  const showLose = () => {
    const pct = Math.round(((pic.w * pic.h - game.board.remaining) / (pic.w * pic.h)) * 100);
    const close = modal(
      h(
        'div',
        {},
        h('h2', {}, '🧱 Sealed in!'),
        h('p', {}, `A pixel got boxed in on all four sides, so no shot can reach it now. You got ${pct}% of the way.`),
        h(
          'div',
          { class: 'buttons' },
          h('button', { class: 'primary', onclick: () => (close(), restart()) }, 'Try again'),
          app.prefs.allowUndo && app.prefs.debug ? h('button', { onclick: () => (close(), doUndo()) }, 'Undo') : null,
          h('button', { class: 'ghost', onclick: () => (close(), app.go('/')) }, 'Menu'),
        ),
      ),
      { dismissable: false },
    );
  };

  const doUndo = () => {
    if (game.undo()) {
      endHandled = false;
      view.resetPaint(game.board.painted, game.board.holes);
      renderHud();
      scheduleSave();
    }
  };

  // ------------------------------------------------------------ HUD
  const renderHud = () => {
    const total = pic.w * pic.h;
    const pct = Math.floor(((total - game.board.remaining) / total) * 100);
    const s = game.settings;
    stats.replaceChildren(
      h('span', {}, 'Launches ', h('b', {}, String(game.launches))),
      s.sealRule === 'continue' ? h('span', {}, 'Sealed ', h('b', {}, String(game.board.holeCount))) : h('span', {}, 'Shots ', h('b', {}, String(game.shots))),
      h('span', {}, 'Wasted ', h('b', {}, String(game.wasted))),
      h('span', {}, h('b', {}, `${pct}%`)),
    );
    btnFinish.hidden = s.sealRule === 'gameover';
    btnFinish.disabled = game.status !== 'playing' || game.shots === 0 || game.launchActive;

    const cur = game.currentColor;
    const rem = game.board.remainingByColor;
    if (s.colorMode === 'random') {
      paletteEl.className = 'queue';
      paletteEl.replaceChildren(
        h('span', {}, 'Loaded'),
        h('div', { class: 'swatch selected', style: `background:${pic.palette[cur]}` }),
        h('span', {}, 'Next'),
        ...game.queue.slice(1).map((c) => h('div', { class: 'swatch next', style: `background:${pic.palette[c]}` })),
      );
    } else {
      paletteEl.className = 'palette';
      paletteEl.replaceChildren(
        ...pic.palette.map((col, i) => {
          const b = h(
            'button',
            {
              class: `swatch${i === cur ? ' selected' : ''}${rem[i] <= 0 ? ' done' : ''}`,
              style: `background:${col}`,
              title: `Colour ${i + 1}`,
              disabled: s.colorMode !== 'pick' || rem[i] <= 0,
              onclick: () => {
                click();
                game.selectColor(i);
              },
            },
            h('span', { class: 'count' }, String(rem[i])),
          );
          return b;
        }),
      );
    }

    cornersEl.replaceChildren(
      ...(['tl', 'tr', 'bl', 'br'] as Corner[]).map((c) =>
        h(
          'button',
          {
            class: c === game.corner ? 'on' : '',
            title: `Start from ${c.toUpperCase()} corner`,
            disabled: !game.canChangeCorner(),
            onclick: () => {
              click();
              game.setCorner(c);
            },
          },
          CORNER_LABEL[c],
        ),
      ),
    );

    fireBtn.style.background = pic.palette[cur];
    fireBtn.style.color = luminance(pic.palette[cur]) > 0.5 ? '#16131f' : '#ffffff';
    const sub =
      s.trigger === 'limited'
        ? game.launchActive
          ? `${game.burstLeft} shots left`
          : `burst of ${game.burstSize}`
        : s.travel === 'coast'
          ? 'hold to fire · gun keeps circling'
          : 'hold to fire';
    fireBtn.replaceChildren(document.createTextNode('FIRE'), h('small', {}, sub));
    btnMute.textContent = app.prefs.muted ? '🔇' : '🔊';
    btnGhost.style.opacity = app.prefs.ghost ? '1' : '0.45';
  };

  // ------------------------------------------------------------ input
  let firePointer: number | null = null;
  const down = () => {
    if (game.status !== 'playing' || autoplay) return;
    fireBtn.classList.add('held');
    game.press();
  };
  const up = () => {
    fireBtn.classList.remove('held');
    game.release();
  };
  fireBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    firePointer = e.pointerId;
    fireBtn.setPointerCapture(e.pointerId);
    down();
  });
  const endPointer = (e: PointerEvent) => {
    if (e.pointerId !== firePointer) return;
    firePointer = null;
    up();
  };
  fireBtn.addEventListener('pointerup', endPointer);
  fireBtn.addEventListener('pointercancel', endPointer);
  fireBtn.addEventListener('lostpointercapture', endPointer);
  fireBtn.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    const c = view.cornerAt((e.clientX - r.left) * view.dpr, (e.clientY - r.top) * view.dpr);
    if (c && game.canChangeCorner()) {
      click();
      game.setCorner(c);
    }
  });

  let spaceDown = false;
  const onKey = (e: KeyboardEvent) => {
    if (document.querySelector('.modal-back')) return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (e.type === 'keydown' && !spaceDown) {
        spaceDown = true;
        down();
      } else if (e.type === 'keyup') {
        spaceDown = false;
        up();
      }
      return;
    }
    if (e.type !== 'keydown') return;
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= 9) game.selectColor(n - 1);
    const map: Record<string, Corner> = { q: 'tl', e: 'tr', z: 'bl', c: 'br' };
    if (map[e.key]) game.setCorner(map[e.key]);
  };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);

  btnGhost.onclick = () => {
    app.setPrefs({ ghost: !app.prefs.ghost });
    view.ghost = app.prefs.ghost;
    renderHud();
  };
  btnMute.onclick = () => {
    app.setPrefs({ muted: !app.prefs.muted });
    renderHud();
  };
  btnUndo.onclick = doUndo;
  btnFinish.onclick = confirmFinish;
  btnDebug.onclick = () =>
    debugPanel({
      onApply: () => {
        view.ghostOpacity = app.prefs.ghostOpacity;
        restart();
      },
      autoSolve: () => {
        restart();
        autoplay = ringSolve(pic);
        autoIdx = 0;
      },
    });

  const onHide = () => {
    if (document.visibilityState === 'hidden') {
      up();
      persist();
    }
  };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('pagehide', persist);
  const ro = new ResizeObserver(() => view.resize());
  ro.observe(stage);

  // ------------------------------------------------------------ loop
  let raf = 0;
  let last = now();
  const frame = () => {
    raf = requestAnimationFrame(frame);
    const t = now();
    const dt = Math.min(0.05, t - last);
    last = t;

    if (autoplay && game.status === 'playing') {
      const perFrame = Math.max(1, Math.ceil(autoplay.length / 240));
      for (let k = 0; k < perFrame && autoIdx < autoplay.length && game.status === 'playing'; k++) {
        const s = autoplay[autoIdx++];
        const ev = game.applyShot(s.pos, s.color);
        game.launches = 1;
        view.shoot(ev.pos, ev.cell, ev.color, t, { fizzled: ev.fizzled, sealed: ev.sealed });
        if (k === 0) splat(0.5);
      }
      renderHud();
      if (game.status !== 'playing') onStatus(game.status);
    } else {
      const wasActive = game.launchActive;
      game.update(dt);
      if (wasActive !== game.launchActive || game.firing) renderHudThrottled(t);
    }

    const recoil = lastShotAt > 0 ? Math.max(0, 1 - (t - lastShotAt) / 0.07) : 0;
    const showGun = !autoplay;
    const gunPos = autoplay && autoIdx > 0 ? autoplay[autoIdx - 1].pos : game.gunPos;
    view.draw(t, {
      bots: showGun || autoplay ? [{ pos: gunPos, color: game.currentColor, firing: game.firing || !!autoplay, recoil }] : [],
      corner: game.corner,
      showCorners: game.status === 'playing' && !autoplay,
      sealed: game.status === 'lost' ? game.sealed : undefined,
      ...computeOverlay(),
    });
  };
  let hudAt = 0;
  const renderHudThrottled = (t: number) => {
    if (t - hudAt > 0.1) {
      hudAt = t;
      renderHud();
    }
  };

  const computeOverlay = (): Pick<DrawState, 'preview' | 'danger'> => {
    if (!(app.prefs.debug && app.prefs.overlay) || game.status !== 'playing') return {};
    const key = `${game.shots}:${game.currentColor}`;
    if (key === overlayKey) return overlay;
    overlayKey = key;
    const b = game.board;
    const color = game.currentColor;
    const preview: { cell: number; risky: boolean }[] = [];
    const seen = new Set<number>();
    for (let pos = 0; pos < game.P; pos++) {
      const cell = b.landing(laneAt(pos, pic.w, pic.h), color);
      if (cell < 0 || seen.has(cell)) continue;
      seen.add(cell);
      preview.push({ cell, risky: b.wouldSeal(cell) });
    }
    const danger: number[] = [];
    for (let y = 0; y < pic.h; y++)
      for (let x = 0; x < pic.w; x++) if (!b.painted[y * pic.w + x] && b.openSides(x, y) === 1) danger.push(y * pic.w + x);
    overlay = { preview, danger };
    return overlay;
  };

  renderHud();
  raf = requestAnimationFrame(frame);
  // Size once attached.
  requestAnimationFrame(() => view.resize());

  return {
    el,
    destroy() {
      cancelAnimationFrame(raf);
      persist();
      clearTimeout(saveTimer);
      unsub();
      ro.disconnect();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', persist);
      document.querySelectorAll('.modal-back').forEach((m) => m.remove());
    },
  };
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}
