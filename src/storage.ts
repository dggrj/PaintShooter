import type { GameSnapshot } from './engine/game';
import { DEFAULT_SETTINGS, type GameSettings, type Picture, type ShotRecord } from './engine/types';

/** Per-device preferences (not game rules). */
export interface Prefs {
  ghost: boolean;
  ghostOpacity: number;
  muted: boolean;
  haptics: boolean;
  debug: boolean;
  /** Debug overlay: landing preview + danger cells. */
  overlay: boolean;
  allowUndo: boolean;
}

export const DEFAULT_PREFS: Prefs = {
  ghost: true,
  ghostOpacity: 0.5,
  muted: false,
  haptics: true,
  debug: false,
  overlay: false,
  allowUndo: false,
};

export interface BestScore {
  launches: number;
  shots: number;
  wasted: number;
  /** % of the picture painted (older records: 100). */
  pct?: number;
}

/** Is score `a` better than `b`? Completion first, then launches, then waste. */
export function isBetter(a: BestScore, b: BestScore | null): boolean {
  if (!b) return true;
  const ap = a.pct ?? 100;
  const bp = b.pct ?? 100;
  if (ap !== bp) return ap > bp;
  if (a.launches !== b.launches) return a.launches < b.launches;
  return a.wasted < b.wasted;
}

export interface WinRecord {
  settings: GameSettings;
  log: ShotRecord[];
  launches: number;
  shots: number;
  wasted: number;
  pct?: number;
  at: number;
}

const K = 'ps.';

function get<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(K + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function set(key: string, value: unknown) {
  try {
    localStorage.setItem(K + key, JSON.stringify(value));
  } catch (e) {
    console.warn('storage full or unavailable', e);
  }
}
function del(key: string) {
  try {
    localStorage.removeItem(K + key);
  } catch {
    /* ignore */
  }
}

// ---- compact encodings -------------------------------------------------------

function bytesToB64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
function b64ToBytes(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
export function encodeLog(log: ShotRecord[]): string {
  const u = new Uint16Array(log.length * 2);
  log.forEach((s, i) => {
    u[i * 2] = s.pos;
    u[i * 2 + 1] = s.color;
  });
  return bytesToB64(new Uint8Array(u.buffer));
}
export function decodeLog(s: string): ShotRecord[] {
  const b = b64ToBytes(s);
  const u = new Uint16Array(b.buffer, b.byteOffset, b.byteLength / 2);
  const out: ShotRecord[] = [];
  for (let i = 0; i < u.length; i += 2) out.push({ pos: u[i], color: u[i + 1] });
  return out;
}

// ---- settings & prefs --------------------------------------------------------

export function loadSettings(): GameSettings {
  return { ...DEFAULT_SETTINGS, ...get<Partial<GameSettings>>('settings', {}) };
}
export function saveSettings(s: GameSettings) {
  set('settings', s);
}
export function loadPrefs(): Prefs {
  return { ...DEFAULT_PREFS, ...get<Partial<Prefs>>('prefs', {}) };
}
export function savePrefs(p: Prefs) {
  set('prefs', p);
}

// ---- in-progress games -------------------------------------------------------

type StoredSnap = Omit<GameSnapshot, 'log'> & { log: string };

export function loadGame(id: string): GameSnapshot | null {
  const s = get<StoredSnap | null>('save.' + id, null);
  if (!s || s.v !== 1) return null;
  try {
    return { ...s, log: decodeLog(s.log) };
  } catch {
    return null;
  }
}
export function saveGame(id: string, snap: GameSnapshot) {
  set('save.' + id, { ...snap, log: encodeLog(snap.log) });
}
export function clearGame(id: string) {
  del('save.' + id);
}
export function hasSave(id: string): boolean {
  try {
    return localStorage.getItem(K + 'save.' + id) !== null;
  } catch {
    return false;
  }
}

// ---- scores & wins -----------------------------------------------------------

export function getBest(id: string): BestScore | null {
  return get<BestScore | null>('best.' + id, null);
}
/** Returns true if this is a new best. */
export function recordBest(id: string, s: BestScore): boolean {
  const better = isBetter(s, getBest(id));
  if (better) set('best.' + id, s);
  return better;
}

export function getWin(id: string): WinRecord | null {
  const w = get<(Omit<WinRecord, 'log'> & { log: string }) | null>('win.' + id, null);
  if (!w) return null;
  try {
    return { ...w, log: decodeLog(w.log) };
  } catch {
    return null;
  }
}
export function setWin(id: string, w: WinRecord) {
  set('win.' + id, { ...w, log: encodeLog(w.log) });
}

// ---- custom pictures ---------------------------------------------------------

interface StoredPic {
  id: string;
  name: string;
  w: number;
  h: number;
  palette: string[];
  pixels: string;
}

export function loadCustom(): Picture[] {
  return get<StoredPic[]>('custom', []).map((p) => ({ ...p, pixels: b64ToBytes(p.pixels), custom: true, theme: 'custom' }));
}
export function addCustom(p: Picture) {
  const list = get<StoredPic[]>('custom', []);
  list.unshift({ id: p.id, name: p.name, w: p.w, h: p.h, palette: p.palette, pixels: bytesToB64(p.pixels) });
  set('custom', list);
}
export function deleteCustom(id: string) {
  set(
    'custom',
    get<StoredPic[]>('custom', []).filter((p) => p.id !== id),
  );
  clearGame(id);
  del('best.' + id);
  del('win.' + id);
}
