import './styles.css';
import type { Picture } from './engine/types';
import { LEVELS } from './levels';
import { loadCustom, loadPrefs, loadSettings, savePrefs, type Prefs } from './storage';
import { setHaptics, setMuted, unlockAudio } from './audio';
import { homeScreen } from './ui/home';
import { gameScreen } from './ui/gameScreen';

export interface Screen {
  el: HTMLElement;
  destroy?(): void;
}

/** Built for embedding as a claude.ai page (single file, in-memory routing, no SW). */
export const EMBEDDED = import.meta.env.MODE === 'artifact';
if (EMBEDDED) document.documentElement.classList.add('embedded');
let memPath = '/';

export const app = {
  embedded: EMBEDDED,
  settings: loadSettings(),
  prefs: loadPrefs(),
  setPrefs(p: Partial<Prefs>) {
    Object.assign(this.prefs, p);
    savePrefs(this.prefs);
    setMuted(this.prefs.muted);
    setHaptics(this.prefs.haptics);
  },
  pictures(): Picture[] {
    return [...loadCustom(), ...LEVELS];
  },
  picture(id: string): Picture | undefined {
    return this.pictures().find((p) => p.id === id);
  },
  go(path: string) {
    if (EMBEDDED) {
      memPath = path;
      void route();
    } else if (location.hash === '#' + path) void route();
    else location.hash = path;
  },
};

try {
  if (new URLSearchParams(location.search).has('debug')) app.setPrefs({ debug: true });
} catch {
  /* no query string access */
}
setMuted(app.prefs.muted);
setHaptics(app.prefs.haptics);

const root = document.getElementById('app')!;
let current: Screen | null = null;

async function route() {
  const path = EMBEDDED ? memPath : location.hash.replace(/^#/, '') || '/';
  const [, name, arg] = path.split('/');
  current?.destroy?.();
  current = null;
  root.replaceChildren();
  window.scrollTo(0, 0);
  let next: Screen;
  const pic = arg ? app.picture(decodeURIComponent(arg)) : undefined;
  if (name === 'play' && pic) next = gameScreen(pic);
  else if (name === 'upload') next = (await import('./ui/uploadScreen')).uploadScreen();
  else if (name === 'replay' && pic) next = (await import('./ui/replayScreen')).replayScreen(pic);
  else next = homeScreen();
  current = next;
  root.append(next.el);
}

if (!EMBEDDED) window.addEventListener('hashchange', () => void route());
// iOS needs audio unlocked inside a gesture.
window.addEventListener('pointerdown', unlockAudio, { capture: true });
window.addEventListener('keydown', unlockAudio, { capture: true });
void route();

if ('serviceWorker' in navigator && import.meta.env.PROD && !EMBEDDED) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
