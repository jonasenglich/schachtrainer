import type { Go } from './router';

type Props = Record<string, string | undefined>;

/** Kleiner DOM-Helfer: h('button', { class: 'x', 'data-action': 'y' }, 'Text'). */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (v !== undefined) el.setAttribute(k, v);
  el.append(...children);
  return el;
}

/** Obere Leiste mit „‹ Menü“ links und optionalem Titel. */
export function topbar(go: Go, title: string): HTMLElement {
  const back = h('button', { class: 'back', 'data-action': 'menu', type: 'button' }, '‹ Menü');
  back.addEventListener('click', () => go('home'));
  return h('header', { class: 'topbar' }, back, h('span', { class: 'topbar-title' }, title));
}

/** Schalter-Knopf (an/aus) mit Beschriftung. */
export function toggle(label: string, action: string, on: boolean, onChange: (v: boolean) => void): HTMLButtonElement {
  const b = h('button', { class: 'toggle', type: 'button', 'data-action': action, 'aria-pressed': String(on) });
  const render = (v: boolean) => {
    b.setAttribute('aria-pressed', String(v));
    b.textContent = `${label}: ${v ? 'an' : 'aus'}`;
  };
  let value = on;
  render(value);
  b.addEventListener('click', () => { value = !value; render(value); onChange(value); });
  return b;
}
