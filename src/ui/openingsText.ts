import type { Opening, OpeningText, OpeningTrap } from '../openings/types';
import { h } from './dom';
import { button, onClick, sanToUci } from './openingsCommon';

/** Handgeschriebener Text: Idee, Pläne für beide Seiten, Fallen (auf dem Brett abspielbar). */
export function renderOpeningText(o: Opening, t: OpeningText, onTrap: (trap: OpeningTrap, line: string[]) => void): HTMLElement {
  const el = h('div', { class: 'op-text' });
  if (o.name !== t.family) el.append(h('p', { class: 'op-hint' }, `Allgemeiner Text zu: ${t.de}`));
  if (t.dubious) {
    el.append(h('p', { class: 'op-warning' },
      'Zweifelhaft: Antwortet der Gegner richtig, stehst du danach schlechter. Es lohnt sich trotzdem, sie zu kennen.'));
  }
  el.append(h('h2', {}, 'Idee'), h('p', {}, t.idea));
  for (const [title, plans] of [['Plan für Weiß', t.plansWhite], ['Plan für Schwarz', t.plansBlack]] as const) {
    if (plans.length > 0) el.append(h('h2', {}, title), h('ul', {}, ...plans.map((p) => h('li', {}, p))));
  }
  if (t.traps.length > 0) {
    el.append(h('h2', {}, 'Fallen'));
    for (const trap of t.traps) {
      const box = h('div', { class: 'op-trap' }, h('h3', {}, trap.title), h('p', {}, trap.text));
      const line = sanToUci(trap.san);
      if (line.length > 0) box.append(onClick(button('show-trap', 'Auf dem Brett zeigen'), () => onTrap(trap, line)));
      el.append(box);
    }
  }
  return el;
}
