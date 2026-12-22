import type { Go, Screen } from './router';
import { h, topbar } from './dom';

/** STUB */
export function openingsScreen(go: Go): Screen {
  let el: HTMLElement | null = null;
  return {
    mount(root) { el = h('div', { class: 'screen' }, topbar(go, 'Eröffnungen')); root.append(el); },
    unmount() { el?.remove(); el = null; },
  };
}
