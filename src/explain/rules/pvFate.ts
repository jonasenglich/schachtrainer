import { Chess, type Square as CSquare } from 'chess.js';
import type { Square } from '../../core/squares';
import { play } from '../position';
import type { MoveContext } from '../types';

/**
 * Geht die eigene Figur auf `square` in den ersten `plies` Halbzügen der Hauptvariante verloren, ohne dass
 * zurückgeschlagen wird? Zieht sie selbst weiter, gilt sie als nicht verloren.
 */
export function lostInLine(ctx: MoveContext, square: Square, plies: number): boolean {
  const c = new Chess(ctx.fenAfter);
  for (let i = 0; i < Math.min(plies, ctx.pv.length); i++) {
    const m = play(c, ctx.pv[i]);
    if (!m) return false;
    if (m.color === ctx.mover) {
      if (m.from === square) return false;
      continue;
    }
    if (!m.captured || (m.isEnPassant() ? m.to[0] + m.from[1] : m.to) !== square) continue;
    const back = ctx.pv[i + 1];
    return back ? back.slice(2, 4) !== m.to : c.attackers(m.to as CSquare, ctx.mover).length === 0;
  }
  return false;
}
