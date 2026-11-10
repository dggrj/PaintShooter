/** Tiny synthesized sound effects (WebAudio) + haptics. No asset files. */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let muted = false;
let haptics = true;
let lastSplat = 0;
let lastBuzz = 0;

export function setMuted(m: boolean) {
  muted = m;
}
export function setHaptics(h: boolean) {
  haptics = h;
}

/** Must be called from a user gesture at least once (iOS). */
export function unlockAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') void ctx.resume();
    return;
  }
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch {
    ctx = null;
  }
}

function env(g: GainNode, t: number, peak: number, dur: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}

/** Paint splat. `pitch` 0..1 varies the timbre (e.g. by colour). */
export function splat(pitch = 0.5) {
  if (muted || !ctx || !master || !noise) return;
  const now = ctx.currentTime;
  if (now - lastSplat < 0.035) return;
  lastSplat = now;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 500 + pitch * 1400 + Math.random() * 200;
  f.Q.value = 1.2;
  const g = ctx.createGain();
  env(g, now, 0.5, 0.09);
  src.connect(f).connect(g).connect(master);
  src.start(now, Math.random() * 0.2, 0.1);
}

/** Wasted shot: soft high puff. */
export function puff() {
  if (muted || !ctx || !master || !noise) return;
  const now = ctx.currentTime;
  if (now - lastSplat < 0.05) return;
  lastSplat = now;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = 3000;
  const g = ctx.createGain();
  env(g, now, 0.12, 0.05);
  src.connect(f).connect(g).connect(master);
  src.start(now, 0, 0.06);
}

function tone(freq: number, at: number, dur: number, type: OscillatorType = 'triangle', vol = 0.25) {
  if (!ctx || !master) return;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  const g = ctx.createGain();
  env(g, at, vol, dur);
  o.connect(g).connect(master);
  o.start(at);
  o.stop(at + dur + 0.05);
}

export function winJingle() {
  if (muted || !ctx) return;
  const t = ctx.currentTime + 0.05;
  [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, t + i * 0.09, 0.35));
}

export function loseSound() {
  if (muted || !ctx) return;
  const t = ctx.currentTime + 0.02;
  [392, 330, 262, 196].forEach((f, i) => tone(f, t + i * 0.12, 0.3, 'sawtooth', 0.12));
}

/** A pixel got sealed off: a short low drop. */
export function thud() {
  if (muted || !ctx || !master) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(220, t);
  o.frequency.exponentialRampToValueAtTime(70, t + 0.25);
  const g = ctx.createGain();
  env(g, t, 0.35, 0.3);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + 0.35);
}

export function click() {
  if (muted || !ctx) return;
  tone(880, ctx.currentTime, 0.04, 'square', 0.05);
}

export function buzz(ms = 8) {
  if (!haptics || !('vibrate' in navigator)) return;
  const now = performance.now();
  if (now - lastBuzz < 60) return;
  lastBuzz = now;
  try {
    navigator.vibrate(ms);
  } catch {
    /* ignore */
  }
}
