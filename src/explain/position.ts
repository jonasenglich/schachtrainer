import { Chess, type Move, type Square as CSquare } from 'chess.js';
import { ALL_SQUARES, type Square } from '../core/squares';
import type { MoveContext, PieceType, Side } from './types';

export const VALUE: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

/** Führt einen UCI-Zug aus; null, wenn er nicht legal ist. */
export function play(c: Chess, uci: string): Move | null {
  try {
    return c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  } catch {
    return null;
  }
}

/** Material aus Sicht von `side` (ohne König). */
export function material(c: Chess, side: Side): number {
  let sum = 0;
  for (const row of c.board()) {
    for (const p of row) if (p && p.type !== 'k') sum += p.color === side ? VALUE[p.type] : -VALUE[p.type];
  }
  return sum;
}

/** Brett mit `side` am Zug (Nullzug); null, wenn das nicht geht, weil die andere Seite im Schach steht. */
export function withTurn(fen: string, side: Side): Chess | null {
  const f = fen.split(' ');
  if (f[1] !== side) { f[1] = side; f[3] = '-'; }
  try {
    const c = new Chess(f.join(' '));
    f[1] = side === 'w' ? 'b' : 'w';
    f[3] = '-';
    return new Chess(f.join(' ')).isCheck() ? null : c;
  } catch {
    return null;
  }
}

/**
 * Reiner Materialgewinn für `by`, wenn auf `square` geschlagen und zurückgeschlagen wird
 * (jeweils mit der billigsten Figur, nur legale Züge – gefesselte Verteidiger zählen nicht).
 * 0 heißt: Schlagen lohnt sich nicht oder geht nicht.
 */
export function exchangeGain(fen: string, square: Square, by: Side): number {
  const c = withTurn(fen, by);
  return c ? gain(c, square) : 0;
}

function gain(c: Chess, square: Square): number {
  const victim = c.get(square as CSquare);
  if (!victim || victim.color === c.turn()) return 0;
  const from = c.attackers(square as CSquare, c.turn())
    .sort((x, y) => VALUE[c.get(x)!.type] - VALUE[c.get(y)!.type]);
  for (const f of from) {
    const m = play(c, `${f}${square}q`);
    if (!m) continue;
    const g = VALUE[victim.type] + (m.promotion ? VALUE.q - VALUE.p : 0) - gain(c, square);
    c.undo();
    return Math.max(0, g);
  }
  return 0;
}

export interface Hanging { square: Square; type: PieceType; gain: number; defended: boolean }

/** Figuren von `side`, bei denen die Gegenseite durch Schlagen Material gewinnt; teuerste zuerst. */
export function hanging(fen: string, side: Side): Hanging[] {
  const by: Side = side === 'w' ? 'b' : 'w';
  const c = withTurn(fen, by);
  if (!c) return [];
  const out: Hanging[] = [];
  for (const s of ALL_SQUARES) {
    const p = c.get(s as CSquare);
    if (!p || p.color !== side || p.type === 'k') continue;
    const g = gain(c, s);
    if (g > 0) out.push({ square: s, type: p.type, gain: g, defended: c.attackers(s as CSquare, side).length > 0 });
  }
  return out.sort((x, y) => y.gain - x.gain);
}

export function buildContext(
  fen: string, uci: string, pv: string[], prev: MoveContext['prev'] = null, history: string[] | null = null,
): MoveContext | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  const mover = c.turn();
  if (!play(c, uci)) return null;
  return { fen, uci, fenAfter: c.fen(), mover, pv, prev, history };
}
