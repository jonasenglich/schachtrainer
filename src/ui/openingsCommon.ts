import { Chess } from 'chess.js';
import { toDisplaySan } from '../chess/notation';
import type { Orientation } from '../core/types';
import type { PieceType } from '../explain/types';
import type { OpeningBook } from '../openings/book';
import { learnedShare } from '../openings/progress';
import { textFor } from '../openings/texts';
import type { Opening, OpeningText } from '../openings/types';
import { h } from './dom';

export const DUBIOUS = 'zweifelhaft';

/** Ein Halbzug einer Zugfolge ab Grundstellung. */
export interface Ply {
  uci: string;
  san: string;
  /** Stellung vor und nach dem Zug. */
  before: string;
  after: string;
  captured: PieceType | null;
  over: boolean;
}

/** Spielt UCI-Züge ab Grundstellung nach; hört beim ersten unmöglichen Zug auf. */
export function playLine(ucis: string[]): Ply[] {
  const c = new Chess();
  const out: Ply[] = [];
  for (const uci of ucis) {
    const before = c.fen();
    try {
      const mv = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      out.push({ uci, san: mv.san, before, after: c.fen(), captured: mv.captured ?? null, over: c.isGameOver() });
    } catch {
      break;
    }
  }
  return out;
}

/** Englische SAN ab Grundstellung → UCI; hört beim ersten unmöglichen Zug auf. */
export function sanToUci(san: string[]): string[] {
  const c = new Chess();
  const out: string[] = [];
  for (const s of san) {
    try {
      const mv = c.move(s);
      out.push(mv.from + mv.to + (mv.promotion ?? ''));
    } catch {
      break;
    }
  }
  return out;
}

export const startsWith = (line: string[], prefix: string[]): boolean =>
  prefix.length <= line.length && prefix.every((u, i) => line[i] === u);

/** „1. E4“ bzw. „1… E5“. */
export function moveLabel(p: Ply, forceNumber = false): string {
  const [, turn, , , , num] = p.before.split(' ');
  if (turn === 'w') return `${num}. ${toDisplaySan(p.san)}`;
  return forceNumber ? `${num}… ${toDisplaySan(p.san)}` : toDisplaySan(p.san);
}

const labels = new Map<string, string>();
/** Zugfolge einer Eröffnung zum Lesen, z. B. „1. E4 C5 2. SF3“. */
export function movesLabel(o: Opening): string {
  let s = labels.get(o.id);
  if (s === undefined) {
    s = playLine(o.moves).map((p) => moveLabel(p)).join(' ');
    labels.set(o.id, s);
  }
  return s;
}

/** Seite, die man mit dieser Eröffnung lernt: laut Text, sonst wer den letzten Zug gemacht hat. */
export function sideOf(o: Opening): Orientation {
  return textFor(o.name)?.side ?? (o.moves.length % 2 === 1 ? 'white' : 'black');
}

/** Bucheintrag zu einem Text: genauer Name vor anderen Varianten, am weitesten entlang der Hauptzugfolge. */
export function openingForText(book: OpeningBook, text: OpeningText): Opening | null {
  const family = book.family(text.family);
  const exact = family.filter((o) => o.name === text.family);
  const pool = exact.length > 0 ? exact : family.filter((o) => textFor(o.name) === text);
  const main = sanToUci(text.main);
  const onMain = pool.filter((o) => startsWith(main, o.moves)).sort((a, b) => b.moves.length - a.moves.length);
  return onMain[0] ?? [...pool].sort((a, b) => a.moves.length - b.moves.length)[0] ?? null;
}

/** Zugfolge zum Durchgehen: beim Haupteintrag eines Textes dessen Hauptzugfolge, sonst die Züge der Variante. */
export function baseLine(book: OpeningBook, o: Opening): string[] {
  const text = textFor(o.name);
  if (!text) return o.moves;
  const main = sanToUci(text.main);
  if (!startsWith(main, o.moves)) return o.moves;
  return o.name === text.family || openingForText(book, text)?.id === o.id ? main : o.moves;
}

/** Gelernter Anteil 0…1 der eigenen Züge auf der Hauptzugfolge. */
export function lineShare(line: string[], side: Orientation): number {
  const turn = side === 'white' ? 'w' : 'b';
  const fens = playLine(line).map((p) => p.before).filter((f) => f.split(' ')[1] === turn);
  return fens.length > 0 ? learnedShare(fens) : 0;
}

export function button(action: string, label: string, cls = 'btn', extra: Record<string, string> = {}): HTMLButtonElement {
  return h('button', { class: cls, type: 'button', 'data-action': action, ...extra }, label);
}

export function onClick<T extends HTMLElement>(el: T, fn: () => void): T {
  el.addEventListener('click', fn);
  return el;
}

/** Ladefehler mit „Nochmal versuchen“. */
export function loadError(retry: () => void): HTMLElement {
  return h('div', { class: 'op-status', role: 'alert' },
    h('p', {}, 'Die Eröffnungen konnten nicht geladen werden.'),
    onClick(button('retry', 'Nochmal versuchen'), retry));
}

export const loading = (): HTMLElement =>
  h('div', { class: 'op-status', role: 'status' }, h('p', {}, 'Eröffnungen werden geladen …'));

/** Neuer Inhalt beginnt oben (die Seite behält sonst die alte Rollposition). */
export function toTop(): void {
  if (window.scrollY > 0) window.scrollTo(0, 0);
}
