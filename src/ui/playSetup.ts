import { lineToDisplay } from '../chess/notation';
import { START_FEN } from '../core/fen';
import type { ExplainMode, Game } from '../play/game';
import { STRENGTHS } from '../play/strength';
import { h } from './dom';
import type { ColorChoice, PlayPrefs } from './playStore';

export interface SetupOptions {
  prefs: PlayPrefs;
  saved: Game | null;
  /** Vorgegebene Züge (schon auf Legalität geprüft). */
  opening: string[];
  onStart: (p: PlayPrefs) => void;
  onResume: (g: Game) => void;
}

/** Eine Auswahl als Knopfgruppe; genau ein Knopf ist gedrückt. */
function choice<T extends string | number>(
  title: string, name: string, items: { value: T; label: string; hint?: string }[], current: T, onPick: (v: T) => void,
): HTMLElement {
  const buttons = items.map((it) => {
    const b = h('button', {
      class: 'play-choice', type: 'button', 'data-choice': `${name}-${it.value}`, 'aria-pressed': String(it.value === current),
    }, h('strong', {}, it.label), it.hint ? h('small', {}, it.hint) : '');
    b.addEventListener('click', () => {
      for (const other of buttons) other.setAttribute('aria-pressed', String(other === b));
      onPick(it.value);
    });
    return b;
  });
  return h('section', { class: 'group' }, h('h2', {}, title),
    h('div', { class: `play-choices by-${name}`, role: 'group', 'aria-label': title }, ...buttons));
}

export function renderSetup(o: SetupOptions): HTMLElement {
  const prefs = { ...o.prefs };
  const el = h('div', { class: 'play-setup' });
  const saved = o.saved && o.saved.moves.length > 0 ? o.saved : null;
  const open = saved !== null && saved.result === null;

  if (saved) {
    const n = Math.ceil(saved.moves.length / 2);
    const level = STRENGTHS.find((s) => s.id === saved.strength)?.name ?? '';
    const b = h('button', { class: 'play-resume', type: 'button', 'data-action': open ? 'resume' : 'last-game' },
      h('strong', {}, open ? 'Weiterspielen' : 'Letzte Partie ansehen'),
      h('small', {}, `Du hast ${saved.color === 'w' ? 'Weiß' : 'Schwarz'} · ${level} · ${n} ${n === 1 ? 'Zug' : 'Züge'}`));
    b.addEventListener('click', () => o.onResume(saved));
    el.append(b);
  }
  if (o.opening.length > 0) {
    el.append(h('p', { class: 'play-opening', 'data-testid': 'play-opening' },
      `Die Partie beginnt nach: ${lineToDisplay(START_FEN, o.opening, o.opening.length)}`));
  }
  const start = h('button', { class: 'play-start', type: 'button', 'data-action': 'start' }, 'Partie starten');
  start.addEventListener('click', () => o.onStart({ ...prefs }));
  el.append(
    choice<ColorChoice>('Deine Farbe', 'color', [
      { value: 'w', label: 'Weiß' }, { value: 'b', label: 'Schwarz' }, { value: 'random', label: 'Zufall' },
    ], prefs.color, (v) => { prefs.color = v; }),
    choice<number>('Stärke der KI', 'strength', STRENGTHS.map((s) => ({ value: s.id, label: s.name, hint: s.hint })),
      prefs.strength, (v) => { prefs.strength = v; }),
    choice<ExplainMode>('Erklärungen', 'explain', [
      { value: 'live', label: 'Nach jedem Zug' }, { value: 'after', label: 'Erst nach der Partie' },
    ], prefs.explain, (v) => { prefs.explain = v; }),
    h('div', { class: 'play-start-row' }, start,
      open ? h('small', {}, 'Eine neue Partie ersetzt die gespeicherte.') : ''),
  );
  return el;
}
