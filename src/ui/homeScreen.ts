import { h } from './dom';
import type { Go, Screen } from './router';

const ACTIVE: { label: string; hint: string; go: (go: Go) => void }[] = [
  { label: 'Brett ansehen', hint: 'Alle Felder mit Namen', go: (go) => go('board') },
  { label: 'Feld finden', hint: 'Namen sehen, Feld tippen', go: (go) => go('drill', { mode: 'find' }) },
  { label: 'Feld benennen', hint: 'Feld sehen, Namen eingeben', go: (go) => go('drill', { mode: 'name' }) },
  { label: 'Analyse', hint: 'Züge ausprobieren, KI rechnet mit', go: (go) => go('analysis') },
  { label: 'Einstellungen', hint: 'Beschriftung, Sicht, Stufe', go: (go) => go('settings') },
];
const SOON = ['Gegen die KI', 'Eröffnungen', 'Aufgaben'];

export function homeScreen(go: Go): Screen {
  let el: HTMLElement | null = null;
  return {
    mount(root) {
      const tiles = h('div', { class: 'tiles' });
      for (const t of ACTIVE) {
        const b = h('button', { class: 'tile', type: 'button' }, h('strong', {}, t.label), h('small', {}, t.hint));
        b.addEventListener('click', () => t.go(go));
        tiles.append(b);
      }
      for (const label of SOON) {
        const b = h('button', { class: 'tile soon', type: 'button', disabled: '' }, h('strong', {}, label), h('small', {}, 'kommt bald'));
        tiles.append(b);
      }
      el = h('div', { class: 'screen home' }, h('h1', {}, 'Schachtrainer'), tiles);
      root.append(el);
    },
    unmount() { el?.remove(); },
  };
}
