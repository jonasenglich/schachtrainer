import type { Orientation } from '../core/types';
import { displayName } from '../openings/book';
import type { Opening } from '../openings/types';
import { h } from './dom';
import { button, movesLabel, onClick, sideOf } from './openingsCommon';
import type { Go } from './router';

/** Auswahl zu einer Eröffnung: Lernen, Üben (mit Seite), gegen die KI. Gibt eine Funktion zum Schließen zurück. */
export function openOpeningSheet(root: HTMLElement, go: Go, o: Opening): () => void {
  let side: Orientation = sideOf(o);
  const before = document.activeElement as HTMLElement | null;

  const sideButton = (s: Orientation, label: string) => {
    const b = h('button', { class: 'toggle', type: 'button', 'data-side': s, 'aria-pressed': String(s === side) }, label);
    b.addEventListener('click', () => {
      side = s;
      for (const x of [white, black]) x.setAttribute('aria-pressed', String(x === b));
    });
    return b;
  };
  const white = sideButton('white', 'Weiß');
  const black = sideButton('black', 'Schwarz');

  const learn = onClick(button('learn', 'Lernen', 'btn primary'), () => go('opening-learn', { id: o.id }));
  const box = h('div', { class: 'op-sheet-box', role: 'dialog', 'aria-modal': 'true', 'aria-label': displayName(o) },
    h('h2', {}, displayName(o)),
    h('p', { class: 'op-moves' }, `${o.eco} · ${movesLabel(o)}`),
    learn,
    h('div', { class: 'op-side', role: 'group', 'aria-label': 'Deine Seite beim Üben' },
      h('span', {}, 'Üben mit'), white, black),
    onClick(button('practice', 'Üben'), () => go('opening-practice', { id: o.id, side })),
    onClick(button('play', 'Gegen die KI spielen'), () => go('play', { moves: o.moves })),
    onClick(button('close', 'Abbrechen', 'btn quiet'), () => close()));
  const overlay = h('div', { class: 'op-sheet' }, box);

  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
  function close(): void {
    document.removeEventListener('keydown', onKey);
    overlay.remove();
    if (before?.isConnected) before.focus({ preventScroll: true });
  }
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  document.addEventListener('keydown', onKey);
  root.append(overlay);
  learn.focus({ preventScroll: true });
  return close;
}
