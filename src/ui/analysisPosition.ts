import { Chess } from 'chess.js';
import { MoveTree, type MoveNode } from '../chess/moveTree';
import { placementFromFen, START_FEN } from '../core/fen';
import type { Orientation } from '../core/types';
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

export interface AnalysisParams {
  fen?: string;
  /** UCI ab Grundstellung; hat Vorrang vor `fen`. */
  moves?: string[];
  /** Standard: aus den Einstellungen. */
  orientation?: Orientation;
  /** Wo die geladene Zugfolge aufgeht; Standard: am Ende. */
  startAt?: 'start' | 'end';
}

/** Ab dem ersten illegalen Zug wird der Rest von `moves` verworfen. */
export function buildTree(params?: AnalysisParams): MoveTree {
  if (params?.moves?.length) {
    const tree = new MoveTree(START_FEN);
    for (const uci of params.moves) if (!tree.play(uci)) break;
    if (params.startAt === 'start') tree.toStart();
    return tree;
  }
  const fen = params?.fen;
  return new MoveTree(fen && isValidFen(fen) ? fen : START_FEN);
}

export interface GameOver {
  text: string;
  /**
   * Remis durch den Verlauf (Wiederholung, 50 Züge), nicht durch die Stellung selbst. Der letzte Zug bekommt
   * dann keine Bewertung: Die KI sieht nur die Stellung und würde das Remis falsch als 0,0 einstufen.
   */
  byHistory: boolean;
}

/** Spielende laut chess.js (nicht laut Engine); spielt die Zugfolge bis `node` nach, damit Wiederholungen zählen. */
export function gameOver(node: MoveNode): GameOver | null {
  const path: string[] = [];
  let root = node;
  for (; root.parent; root = root.parent) path.unshift(root.uci);
  const c = new Chess(root.fen);
  for (const uci of path) c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  const end = (text: string, byHistory = false): GameOver => ({ text, byHistory });
  if (c.isCheckmate()) return end(`Schachmatt – ${c.turn() === 'w' ? 'Schwarz' : 'Weiß'} gewinnt`);
  if (c.isStalemate()) return end('Patt – Remis');
  if (c.isInsufficientMaterial()) return end('Remis – zu wenig Material');
  if (c.isThreefoldRepetition()) return end('Remis – dritte Wiederholung', true);
  if (c.isDrawByFiftyMoves()) return end('Remis – 50-Züge-Regel', true);
  return null;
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
