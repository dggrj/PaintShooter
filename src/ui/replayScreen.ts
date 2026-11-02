import type { Screen } from '../main';
import type { Picture } from '../engine/types';
import { h } from './dom';
export function replayScreen(pic: Picture): Screen {
  return { el: h('div', { class: 'replay-screen' }, 'Replay of ' + pic.name) };
}
