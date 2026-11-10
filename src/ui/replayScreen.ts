import { app, type Screen } from '../main';
import type { Picture } from '../engine/types';
import { BoardView, type Bot } from '../render/boardView';
import { planReplay, TEAM_TINTS, type ReplayPlan } from '../replay/schedule';
import { getWin } from '../storage';
import { splat, winJingle } from '../audio';
import { h, seg, toast } from './dom';

const VIDEO_SIZE = 720;

export function replayScreen(pic: Picture): Screen {
  const win = getWin(pic.id);
  const back = h('button', { class: 'icon', onclick: () => app.go('/') }, '←');
  if (!win) {
    return {
      el: h('div', { class: 'replay-screen' }, h('div', { class: 'topbar' }, back, h('div', { class: 'title' }, pic.name)), h('p', {}, 'Finish this image to unlock its replay.')),
    };
  }

  const canvas = h('canvas', { 'aria-label': 'Replay' });
  const view = new BoardView(canvas, pic);
  view.fixedSize = VIDEO_SIZE;
  view.padBottom = Math.round(VIDEO_SIZE * 0.06);
  view.ghost = false;
  view.resize();

  let speed = 1;
  let plan: ReplayPlan = planReplay(pic, win.log, win.settings.sealRule ?? 'continue');
  let T = 0;
  let next = 0;
  let playing = true;
  let ended = false;
  let endAt = 0;
  let recorder: MediaRecorder | null = null;
  let chunks: Blob[] = [];
  const startPos = (i: number) => (i * plan.P) / plan.robots + plan.P / plan.robots / 2;
  const robots: Bot[] = Array.from({ length: plan.robots }, (_, i) => ({ pos: startPos(i), color: 0, firing: false, tint: TEAM_TINTS[i % TEAM_TINTS.length] }));
  const lastFire = new Array(plan.robots).fill(-1);
  // Per-robot shot lists for position interpolation.
  let perRobot: number[][] = [];
  const index = () => {
    perRobot = Array.from({ length: plan.robots }, () => []);
    plan.shots.forEach((s, i) => perRobot[s.robot].push(i));
  };
  index();
  const cursor = new Array(plan.robots).fill(0);

  const playBtn = h('button', { class: 'primary', onclick: () => togglePlay() }, 'Pause');
  const recBtn = h('button', { onclick: () => record() }, '⏺ Save video');
  const progress = h('div', { class: 'hint', style: 'text-align:center' });

  const restart = () => {
    T = 0;
    next = 0;
    ended = false;
    cursor.fill(0);
    lastFire.fill(-1);
    view.resetPaint();
    robots.forEach((r, i) => {
      r.pos = startPos(i);
      r.firing = false;
    });
    playing = true;
    playBtn.textContent = 'Pause';
  };

  const togglePlay = () => {
    if (ended) return restart();
    playing = !playing;
    playBtn.textContent = playing ? 'Pause' : 'Play';
  };

  const el = h(
    'div',
    { class: 'replay-screen' },
    h('div', { class: 'topbar' }, back, h('div', { class: 'title' }, `${pic.name} · replay`)),
    canvas,
    progress,
    h('div', { class: 'form' }, h('label', {}, 'Speed', seg<number>([[0.5, '½×'], [1, '1×'], [2, '2×'], [4, '4×']], speed, (v) => (speed = v)))),
    h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, playBtn, h('button', { onclick: () => restart() }, '↺ Restart'), recBtn),
    h('p', { class: 'hint' }, `${Math.floor(win.pct ?? 100)}% painted · ${win.launches} launches · ${win.shots} shots · ${win.wasted} wasted`),
    app.embedded ? h('p', { class: 'hint' }, 'Saving the replay as a video works in the installed app, not in this preview page.') : null,
  );

  // ------------------------------------------------------------ video export
  const pickMime = (): string | null => {
    if (typeof MediaRecorder === 'undefined' || !('captureStream' in canvas)) return null;
    for (const m of ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'])
      if (MediaRecorder.isTypeSupported(m)) return m;
    return null;
  };
  if (app.embedded) {
    recBtn.hidden = true;
  } else if (!pickMime()) {
    recBtn.setAttribute('disabled', '');
    recBtn.title = 'Video recording is not supported in this browser';
  }

  const record = () => {
    const mime = pickMime();
    if (!mime || recorder) return;
    restart();
    const stream = canvas.captureStream(30);
    chunks = [];
    recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.onstop = () => void finishVideo(mime);
    recorder.start(250);
    recBtn.textContent = '⏺ Recording…';
    recBtn.setAttribute('disabled', '');
  };

  const finishVideo = async (mime: string) => {
    const ext = mime.includes('mp4') ? 'mp4' : 'webm';
    const blob = new Blob(chunks, { type: mime.split(';')[0] });
    recorder = null;
    recBtn.textContent = '⏺ Save video';
    recBtn.removeAttribute('disabled');
    const name = `paintshooter-${pic.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.${ext}`;
    const file = new File([blob], name, { type: blob.type });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: `${pic.name}, painted by robots` });
        return;
      } catch {
        /* fall through to download */
      }
    }
    const a = h('a', { href: URL.createObjectURL(blob), download: name });
    document.body.append(a);
    a.click();
    a.remove();
    toast('Video saved');
  };

  // ------------------------------------------------------------ loop
  const now = () => performance.now() / 1000;
  let last = now();
  let raf = 0;
  const frame = () => {
    raf = requestAnimationFrame(frame);
    const t = now();
    const dtReal = Math.min(0.05, t - last);
    last = t;
    if (playing && !ended) {
      T += dtReal * speed;
      let fired = 0;
      while (next < plan.shots.length && plan.shots[next].fireAt <= T) {
        const s = plan.shots[next];
        view.shoot(s.pos, s.cell, s.color, t, { fizzled: s.fizzled, sealed: s.sealed });
        lastFire[s.robot] = t;
        robots[s.robot].color = s.color;
        next++;
        fired++;
      }
      if (fired) splat(Math.random());
      if (next >= plan.shots.length && !view.busy) {
        ended = true;
        endAt = t;
        playBtn.textContent = 'Replay';
        winJingle();
      }
    }
    // Robot positions
    for (let r = 0; r < plan.robots; r++) {
      const list = perRobot[r];
      while (cursor[r] < list.length && plan.shots[list[cursor[r]]].fireAt < T) cursor[r]++;
      const bot = robots[r];
      if (cursor[r] < list.length) {
        const s = plan.shots[list[cursor[r]]];
        const u = s.fireAt <= s.moveAt ? 1 : Math.max(0, Math.min(1, (T - s.moveAt) / (s.fireAt - s.moveAt)));
        const e = u * u * (3 - 2 * u);
        bot.pos = s.from + (s.to - s.from) * e;
        if (u > 0) bot.color = s.color;
      } else if (list.length) {
        bot.pos = plan.shots[list[list.length - 1]].to;
      }
      const since = t - lastFire[r];
      bot.recoil = lastFire[r] > 0 ? Math.max(0, 1 - since / 0.08) : 0;
      bot.firing = since < 0.15;
    }
    view.draw(t, { bots: robots });
    // Caption for the video.
    const ctx = view.ctx;
    ctx.fillStyle = 'rgba(244,240,255,0.85)';
    ctx.font = `600 ${Math.round(VIDEO_SIZE * 0.028)}px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(pic.name, VIDEO_SIZE * 0.03, VIDEO_SIZE - VIDEO_SIZE * 0.022);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,93,143,0.85)';
    ctx.fillText('PaintShooter', VIDEO_SIZE * 0.97, VIDEO_SIZE - VIDEO_SIZE * 0.022);
    progress.textContent = `Shot ${next} of ${plan.shots.length} · ${plan.robots} robots`;
    if (ended && recorder && recorder.state === 'recording' && t - endAt > 1.5) recorder.stop();
  };
  raf = requestAnimationFrame(frame);

  return {
    el,
    destroy() {
      cancelAnimationFrame(raf);
      if (recorder && recorder.state === 'recording') recorder.stop();
      plan = { ...plan, shots: [] };
    },
  };
}
