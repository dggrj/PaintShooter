import { app } from '../main';
import { saveSettings } from '../storage';
import type { BurstPreset, ColorMode, SealRule, TravelMode, TriggerMode } from '../engine/types';
import { confirmDialog, h, modal, seg } from './dom';

export interface DebugHooks {
  /** Called after settings are applied (e.g. restart game). */
  onApply?: () => void;
  autoSolve?: () => void;
}

/** Playtest settings panel. Opened from ⚙ when debug mode is on. */
export function debugPanel(hooks: DebugHooks = {}) {
  const s = { ...app.settings };
  const p = { ...app.prefs };

  const burstCustom = h('input', { type: 'range', min: 1, max: 512, value: s.burstCustom }) as HTMLInputElement;
  const burstLabel = h('span', {}, String(s.burstCustom));
  burstCustom.oninput = () => {
    s.burstCustom = +burstCustom.value;
    burstLabel.textContent = burstCustom.value;
  };
  const rate = h('input', { type: 'range', min: 0, max: 120, value: s.fireRate }) as HTMLInputElement;
  const rateLabel = h('span', {}, s.fireRate ? `${s.fireRate}/s` : 'auto');
  rate.oninput = () => {
    s.fireRate = +rate.value;
    rateLabel.textContent = s.fireRate ? `${s.fireRate}/s` : 'auto';
  };
  s.stars = [...s.stars] as [number, number, number];
  const starLabel = h('span', {}, '');
  const showStars = () => (starLabel.textContent = `★ ${s.stars[0]}%  ★★ ${s.stars[1]}%  ★★★ ${s.stars[2]}%`);
  showStars();
  const starInputs = [0, 1, 2].map((i) => {
    const r = h('input', { type: 'range', min: 50, max: 100, value: s.stars[i], 'aria-label': `${i + 1}-star threshold` }) as HTMLInputElement;
    r.oninput = () => {
      s.stars[i] = +r.value;
      // Keep thresholds in order.
      for (let j = i + 1; j < 3; j++) if (s.stars[j] < s.stars[i]) s.stars[j] = s.stars[i];
      for (let j = i - 1; j >= 0; j--) if (s.stars[j] > s.stars[i]) s.stars[j] = s.stars[i];
      starInputs.forEach((el, k) => (el.value = String(s.stars[k])));
      showStars();
    };
    return r;
  });

  const ghostOp = h('input', { type: 'range', min: 10, max: 90, value: Math.round(p.ghostOpacity * 100) }) as HTMLInputElement;
  ghostOp.oninput = () => (p.ghostOpacity = +ghostOp.value / 100);

  const check = (label: string, key: 'overlay' | 'allowUndo' | 'haptics') => {
    const i = h('input', { type: 'checkbox' }) as HTMLInputElement;
    i.checked = p[key];
    i.onchange = () => (p[key] = i.checked);
    return h('label', { class: 'check' }, i, label);
  };

  const close = modal(
    h(
      'div',
      { class: 'form' },
      h('h2', {}, 'Playtest settings'),
      h('label', {}, 'When a pixel gets sealed off', seg<SealRule>([['continue', 'Keep going'], ['fizzle', 'Shot fizzles'], ['gameover', 'Game over']], s.sealRule, (v) => (s.sealRule = v))),
      h('div', { class: 'hint' }, 'Keep going: the pixel becomes a hole and you are scored by % painted. Shot fizzles: a shot that would seal splats harmlessly. Game over: the original strict rule.'),
      h('label', {}, h('span', {}, 'Stars: ', starLabel), ...starInputs),
      h('label', {}, 'Colour mode', seg<ColorMode>([['pick', 'Pick'], ['cycle', 'Cycle'], ['random', 'Random']], s.colorMode, (v) => (s.colorMode = v))),
      h('div', { class: 'hint' }, 'Cycle always uses Manual trigger.'),
      h('label', {}, 'Trigger', seg<TriggerMode>([['manual', 'Manual (hold)'], ['limited', 'Limited burst']], s.trigger, (v) => (s.trigger = v))),
      h('label', {}, 'Gun travel', seg<TravelMode>([['coast', 'Coast'], ['pure', 'Pure']], s.travel, (v) => (s.travel = v))),
      h('div', { class: 'hint' }, 'Pure: the gun only moves while firing and shoots every lane from the corner. Coast: it keeps orbiting and fires only while held.'),
      h('label', {}, 'Limited burst size', seg<BurstPreset>([['edge', 'One edge'], ['half', 'Half lap'], ['lap', 'Full lap'], ['custom', 'Custom']], s.burst, (v) => (s.burst = v))),
      h('label', {}, h('span', {}, 'Custom burst: ', burstLabel), burstCustom),
      h('label', {}, h('span', {}, 'Fire rate: ', rateLabel), rate),
      h('label', {}, 'Ghost opacity', ghostOp),
      check('Landing preview + danger overlay', 'overlay'),
      check('Allow undo', 'allowUndo'),
      check('Haptics (Android)', 'haptics'),
      h(
        'div',
        { class: 'buttons' },
        h(
          'button',
          {
            class: 'primary',
            onclick: () => {
              Object.assign(app.settings, s);
              saveSettings(app.settings);
              app.setPrefs(p);
              close();
              hooks.onApply?.();
            },
          },
          hooks.autoSolve ? 'Apply & restart' : 'Apply',
        ),
        hooks.autoSolve ? h('button', { onclick: () => (close(), hooks.autoSolve!()) }, 'Auto-solve') : null,
        h('button', { class: 'ghost', onclick: () => close() }, 'Cancel'),
      ),
      h(
        'button',
        {
          class: 'ghost',
          style: 'margin-top:8px',
          onclick: () => {
            close();
            confirmDialog('Reset all progress?', 'This erases every save, score, replay and uploaded image on this device.', 'Erase everything', () => {
              try {
                Object.keys(localStorage)
                  .filter((k) => k.startsWith('ps.') && k !== 'ps.settings' && k !== 'ps.prefs')
                  .forEach((k) => localStorage.removeItem(k));
              } catch {
                /* storage unavailable */
              }
              app.go('/');
            });
          },
        },
        'Reset all progress',
      ),
      h('button', { class: 'ghost', onclick: () => (app.setPrefs({ debug: false }), close(), app.go('/')) }, 'Hide debug menu'),
    ),
  );
}
