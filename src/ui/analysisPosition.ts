import { Chess } from 'chess.js';
import { MoveTree, type MoveNode } from '../chess/moveTree';
import { placementFromFen, START_FEN } from '../core/fen';
import type { MoveContext } from '../explain/types';

/**
 * Gültig für chess.js und das Brett, und die Seite, die NICHT am Zug ist, steht nicht im Schach
 * (chess.js erlaubt das, Stockfish bricht dabei ab).
 */
export function isValidFen(fen: string): boolean {
  try {
    const f = new Chess(fen).fen().split(' ');
    placementFromFen(fen);
    f[1] = f[1] === 'w' ? 'b' : 'w';
    f[3] = '-';
    return !new Chess(f.join(' ')).isCheck();
  } catch {
    return false;
  }
}

/** `moves` (UCI ab Grundstellung) hat Vorrang vor `fen`; ab dem ersten illegalen Zug wird der Rest verworfen. */
export function buildTree(params?: { fen?: string; moves?: string[] }): MoveTree {
  if (params?.moves?.length) {
    const tree = new MoveTree(START_FEN);
    for (const uci of params.moves) if (!tree.play(uci)) break;
    return tree;
  }
  const fen = params?.fen;
  return new MoveTree(fen && isValidFen(fen) ? fen : START_FEN);
}

/** Alle Züge (UCI) von der Grundstellung bis einschließlich `node`; null bei eigener Startstellung. */
export function historyOf(node: MoveNode): string[] | null {
  const moves: string[] = [];
  let n = node;
  for (; n.parent; n = n.parent) moves.unshift(n.uci);
  return n.fen === START_FEN ? moves : null;
}

/** Der Zug, der zu `node` geführt hat, mit geschlagener Figur; null am Anfang. */
export function lastMoveOf(node: MoveNode): MoveContext['prev'] {
  if (!node.parent) return null;
  const m = new Chess(node.parent.fen).move({
    from: node.uci.slice(0, 2), to: node.uci.slice(2, 4), promotion: node.uci[4],
  });
  return { uci: node.uci, captured: m.captured ?? null };
}
