import type { Screen } from '../main';
import { h } from './dom';
export function uploadScreen(): Screen {
  return { el: h('div', { class: 'upload-screen' }, 'Upload coming soon') };
}
