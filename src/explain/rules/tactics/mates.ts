import { Chess, type Move, type Square as CSquare } from 'chess.js';
import { fileIndex, squareAt, type Square } from '../../../core/squares';
import { exchangeGain, withTurn } from '../../position';
import type { Side } from '../../types';
import { kingSquare } from './line';

export interface BackRank { king: Square; blocked: Square[]; covered: Square[] }

/**
 * Matt auf der Grundreihe: Turm oder Dame gibt entlang der Reihe matt, mindestens zwei eigene Figuren verstellen die
 * Flucht nach vorn (`blocked`), die übrigen Felder davor sind angegriffen (`covered`). Sonst null.
 */
export function backRank(fenMate: string): BackRank | null {
  const c = new Chess(fenMate);
  if (!c.isCheckmate()) return null;
  const loser = c.turn();
  const king = kingSquare(c, loser);
  const home = loser === 'w' ? '1' : '8';
  if (king[1] !== home) return null;
  const checkers = c.attackers(king as CSquare, loser === 'w' ? 'b' : 'w');
  if (checkers.length !== 1 || checkers[0][1] !== home || !['r', 'q'].includes(c.get(checkers[0])!.type)) return null;
  const front = [-1, 0, 1].map((d) => fileIndex(king) + d).filter((f) => f >= 0 && f < 8)
    .map((f) => squareAt(f, loser === 'w' ? 1 : 6));
  const own = (s: Square): boolean => c.get(s as CSquare)?.color === loser;
  const blocked = front.filter(own);
  return blocked.length >= 2 ? { king, blocked, covered: front.filter((s) => !own(s)) } : null;
}

/** Matt in einem Zug für die Seite am Zug. */
export function mateInOne(c: Chess): Move | null {
  const san = c.moves().find((m) => m.endsWith('#'));
  if (!san) return null;
  const move = c.move(san);
  c.undo();
  return move;
}

/**
 * Neue Mattdrohung durch den Zug `fen` → `after`: Dürfte `side` gleich noch einmal ziehen, wäre es matt.
 * Null, wenn der Gegner im Schach steht, die Drohung schon vorher bestand oder die Mattfigur einfach hängt.
 */
export function newMateThreat(fen: string, after: string, side: Side, to: Square): Move | null {
  const enemy: Side = side === 'w' ? 'b' : 'w';
  const c = withTurn(after, side);
  if (!c || new Chess(after).isGameOver()) return null;
  const mate = mateInOne(c);
  if (!mate || exchangeGain(after, to, enemy) > 0 || exchangeGain(after, mate.from as Square, enemy) > 0) return null;
  const before = new Chess(fen);
  // Stand die Seite selbst im Schach, lässt sich nicht prüfen, ob eine fremde Figur schon vorher drohte.
  if (before.isCheck() && mate.from !== to) return null;
  return mateInOne(before) ? null : mate;
}
