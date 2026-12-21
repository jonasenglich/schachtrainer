import { loadSettings, saveSettings, type ExplainLevel, type Settings } from '../settings';
import { saveDrillStats } from '../drills/coordDrill';
import { h, toggle, topbar } from './dom';
import type { Go, Screen } from './router';

const LEVELS: [ExplainLevel, string][] = [
  ['einsteiger', 'Einsteiger'], ['fortgeschritten', 'Fortgeschritten'], ['stark', 'Stark'],
];

/** Gruppe von Auswahl-Knöpfen (genau einer aktiv). */
function choice<T extends string>(
  title: string, options: [T, string][], current: T, onPick: (v: T) => void,
): HTMLElement {
  const row = h('div', { class: 'choice' });
  const buttons = options.map(([value, label]) => {
    const b = h('button', { class: 'btn', type: 'button', 'data-value': value }, label);
    b.addEventListener('click', () => { onPick(value); mark(value); });
    row.append(b);
    return [value, b] as const;
  });
  function mark(v: T): void {
    for (const [val, b] of buttons) b.setAttribute('aria-pressed', String(val === v));
  }
  mark(current);
  return h('section', { class: 'group' }, h('h2', {}, title), row);
}

export function settingsScreen(go: Go): Screen {
  let el: HTMLElement | null = null;
  return {
    mount(root) {
      const s: Settings = loadSettings();
      const update = (patch: Partial<Settings>) => { Object.assign(s, patch); saveSettings(s); };
      const reset = h('button', { class: 'btn danger', type: 'button', 'data-action': 'reset-stats' }, 'Übungsstatistik zurücksetzen');
      reset.addEventListener('click', () => {
        if (window.confirm('Wirklich die gesamte Übungsstatistik löschen?')) {
          saveDrillStats('find', {});
          saveDrillStats('name', {});
        }
      });
      el = h('div', { class: 'screen settings' },
        topbar(go, 'Einstellungen'),
        h('section', { class: 'group' }, toggle('Beschriftung', 'toggle-labels', s.showLabels, (v) => update({ showLabels: v }))),
        choice('Standard-Sicht', [['white', 'Weiß unten'], ['black', 'Schwarz unten']], s.orientation, (v) => update({ orientation: v })),
        choice('Erklär-Stufe (wirkt ab Stufe 3)', LEVELS, s.explainLevel, (v) => update({ explainLevel: v })),
        h('section', { class: 'group' }, reset),
      );
      root.append(el);
    },
    unmount() { el?.remove(); },
  };
}
