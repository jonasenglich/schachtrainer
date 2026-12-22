import { Chess } from 'chess.js';
import { buildContext } from '../../src/explain/position';
import { tacticReasons } from '../../src/explain/rules/tactics';
import type { Reason } from '../../src/explain/types';

const swapCase = (s: string): string => s.replace(/[a-z]/gi, (x) => (x === x.toLowerCase() ? x.toUpperCase() : x.toLowerCase()));
const flipSquare = (s: string): string => s.replace(/([a-h])([1-8])/g, (_, f: string, r: string) => f + (9 - Number(r)));

/** Dieselbe Stellung mit vertauschten Farben. */
export function mirrorFen(fen: string): string {
  const [board, turn, castling, ep, half, full] = fen.split(' ');
  return [swapCase(board.split('/').reverse().join('/')), turn === 'w' ? 'b' : 'w',
    castling === '-' ? '-' : [...swapCase(castling)].sort().join(''), flipSquare(ep), half, full].join(' ');
}

/** Gründe für den Zug; wirft, wenn Stellung, Zug oder Variante nicht legal ist. */
export function reasons(fen: string, uci: string, pv = '', mirrored = false): Reason[] {
  const f = mirrored ? mirrorFen(fen) : fen;
  const [move, ...rest] = [uci, ...pv.split(' ').filter(Boolean)].map((u) => (mirrored ? flipSquare(u) : u));
  const c = new Chess(f);
  for (const u of [move, ...rest]) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  return tacticReasons(buildContext(f, move, rest)!);
}
