import type { Go, Screen } from './router';
import { h, topbar } from './dom';
import { createBrowserEngine } from '../engine/browserEngine';
import type { EngineClient } from '../engine/engineClient';

/** STUB */
export function openingLearnScreen(
  go: Go, _params: { id: string }, _createEngine: () => EngineClient = createBrowserEngine,
): Screen {
  let el: HTMLElement | null = null;
  return {
    mount(root) { el = h('div', { class: 'screen' }, topbar(go, 'Eröffnung lernen')); root.append(el); },
    unmount() { el?.remove(); el = null; },
  };
}
