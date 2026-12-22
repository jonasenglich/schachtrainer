import { isTheoryMove } from '../openings/theory';
import { Chess } from 'chess.js';
import { explainMove, suggestMove } from '../explain/explain';
import type { Explanation, MoveContext, Suggestion } from '../explain/types';
import { displayName, type OpeningBook } from '../openings/book';
import type { Game } from '../play/game';
import { loadSettings } from '../settings';
import { toDisplaySan, uciToSan } from '../chess/notation';
import { DEPTHS, type EngineHost } from './playEngine';
import { insteadOfRepeat } from './playThink';

export type Who = 'own' | 'ki';
export type MoveView =
  | { kind: 'pending' }
  | { kind: 'text'; text: string }
  | { kind: 'done'; key: string; explanation: Explanation };

const isOver = (fen: string): boolean => new Chess(fen).isGameOver();

/** Index des zuletzt gespielten Zuges einer Seite (ohne vorgegebene Eröffnungszüge), sonst null. */
export function lastIndex(game: Game, who: Who): number | null {
  for (let i = game.plies.length - 1; i >= game.openingPlies; i--) {
    if ((game.plies[i].mover === game.color) === (who === 'own')) return i;
  }
  return null;
}

function prevOf(game: Game, index: number): MoveContext['prev'] {
  const p = game.plies[index - 1];
  return p ? { uci: p.uci, captured: p.captured } : null;
}

/** Bei Remis durch Verlauf gilt die Engine-Bewertung der Endstellung nicht; darum keine Erklärung dazu. */
function endsByHistory(game: Game, index: number): boolean {
  const r = game.result?.reason;
  return index === game.plies.length - 1 && (r === 'repetition' || r === 'fifty');
}

/** Stellungen, die für die aktuelle Anzeige gebraucht werden, wichtigste zuerst; ein offener Tipp geht vor. */
export function neededFens(game: Game, live: boolean, hint: boolean): string[] {
  if (hint && game.playerToMove) return [game.fen];
  const fens: string[] = [];
  if (live) {
    for (const who of ['own', 'ki'] as const) {
      const i = lastIndex(game, who);
      if (i !== null && !endsByHistory(game, i)) fens.push(game.plies[i].before, game.plies[i].after);
    }
    // Vorarbeit für den nächsten eigenen Zug
    if (game.playerToMove) fens.push(game.fen);
  }
  return [...new Set(fens)].filter((f) => !isOver(f));
}

/** Name der Eröffnung; '' = Theorie ohne Namen, null = keine Theorie (oder Buch noch nicht da). */
function theoryName(book: OpeningBook | null, history: string[]): string | null {
  try {
    if (!book || !isTheoryMove(book, history)) return null;
    const o = book.nameOf(history);
    return o ? displayName(o) : '';
  } catch {
    return null;
  }
}

/** Erklärung eines Zuges aus den fertigen Ergebnissen; beide Stellungen immer in derselben Tiefe. */
export function viewMove(game: Game, index: number, host: EngineHost, book: OpeningBook | null): MoveView {
  const ply = game.plies[index];
  if (endsByHistory(game, index)) {
    return { kind: 'text', text: 'Mit diesem Zug endet die Partie unentschieden.' };
  }
  const over = isOver(ply.after);
  for (const depth of [...DEPTHS].reverse()) {
    const before = host.analyst?.cached(ply.before, depth) ?? null;
    const after = over ? null : host.analyst?.cached(ply.after, depth) ?? null;
    if (!before || (!over && !after)) continue;
    const history = game.moves.slice(0, index);
    let explanation: Explanation | null = null;
    try {
      explanation = explainMove({
        fen: ply.before, uci: ply.uci, before, after, prev: prevOf(game, index), history,
        level: loadSettings().explainLevel, theory: theoryName(book, [...history, ply.uci]),
      });
    } catch (err) {
      console.error(err);
    }
    if (!explanation) return { kind: 'text', text: 'Zu diesem Zug gibt es gerade keine Erklärung.' };
    return { kind: 'done', key: `${index}:${ply.before}:${ply.uci}:${depth}:${book ? 1 : 0}`, explanation };
  }
  return { kind: 'pending' };
}

export interface Hint { suggestion: Suggestion; depth: number }

/** Tipp für die aktuelle Stellung aus dem tiefsten Ergebnis ab `minDepth`; null, solange keins da ist. */
export function hintFor(game: Game, host: EngineHost, minDepth: number): Hint | null {
  const depth = [...DEPTHS].reverse().find((d) => d >= minDepth && host.analyst?.cached(game.fen, d));
  const found = depth === undefined ? null : host.analyst?.cached(game.fen, depth);
  if (depth === undefined || !found) return null;
  const top = found.lines[0]?.pv[0];
  const other = top ? insteadOfRepeat(game, top, found.lines) : null;
  const a = other ? { ...found, lines: found.lines.slice(found.lines.indexOf(other)) } : found;
  try {
    const s = suggestMove(a, prevOf(game, game.plies.length), game.moves, loadSettings().explainLevel);
    if (s) return { suggestion: s, depth };
  } catch (err) {
    console.error(err);
  }
  // Ohne Begründung wenigstens der Zug, den die KI für den besten hält.
  const uci = a.lines[0]?.pv[0];
  const san = uci ? uciToSan(game.fen, uci) : null;
  return uci && san ? { suggestion: { uci, display: toDisplaySan(san), why: [] }, depth } : null;
}
