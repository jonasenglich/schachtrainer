import type { BookGraph } from './book';
import { applyUci, squareIndex, startBoard, type MiniBoard } from './miniBoard';

const LETTERS: Record<string, string> = { n: 'ns', b: 'bl', r: 'rt', q: 'qd', k: 'k' };

interface Spot { node: number; board: MiniBoard }

/** Alle Schreibweisen eines Zuges, deutsch und englisch, klein und ohne x + # = -. */
function notations(board: MiniBoard, uci: string): string[] {
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const piece = board.squares[squareIndex(from)].toLowerCase();
  if (piece === 'k' && from[0] === 'e' && 'gc'.includes(to[0]) && from[1] === to[1]) {
    return [to[0] === 'g' ? 'oo' : 'ooo', uci];
  }
  if (piece === 'p') {
    const promo = uci[4] ? [...LETTERS[uci[4]]] : [''];
    return [uci, ...promo.map(p => (from[0] === to[0] ? '' : from[0]) + to + p)];
  }
  return [uci, ...[...LETTERS[piece]].flatMap(l => ['', from[0], from[1], from].map(d => l + d + to))];
}

/**
 * Liest `text` als einen oder mehrere aneinandergeschriebene Züge („e4c5“).
 * `partial`: Der Rest darf der Anfang eines Zuges sein, den man gerade tippt.
 */
function readToken(graph: BookGraph, spot: Spot, text: string, partial: boolean): Spot[] {
  if (text === '') return [spot];
  const lower = text.toLowerCase();
  const pawns: Spot[] = [];
  const pieces: Spot[] = [];
  for (const [uci, node] of graph.edges[spot.node]) {
    const written = notations(spot.board, uci);
    const lengths = new Set(written.filter(n => lower.startsWith(n)).map(n => n.length));
    const unfinished = partial && lengths.size === 0 && written.some(n => n.startsWith(lower));
    if (lengths.size === 0 && !unfinished) continue;
    const next = { node, board: applyUci(spot.board, uci)! };
    const into = spot.board.squares[squareIndex(uci)].toLowerCase() === 'p' ? pawns : pieces;
    if (unfinished) into.push(next);
    // Nach einem fertigen Zug darf auch im selben Wort ein unfertiger folgen („e4e5S“).
    for (const length of lengths) into.push(...readToken(graph, next, text.slice(length), partial));
  }
  // „Bc4“ ist der Läufer, „bc4“ der Bauer – falls beides möglich ist.
  const [wanted, other] = /^[a-h]/.test(text) ? [pawns, pieces] : [pieces, pawns];
  return wanted.length > 0 ? wanted : other;
}

/** Knoten nach der eingetippten Zugfolge; null, wenn es keine ist oder sie das Buch verlässt. */
export function readMoves(graph: BookGraph, query: string): number[] | null {
  const tokens = query.replace(/\d+\s*(\.+|…)/g, ' ').replace(/…/g, ' ').split(/[\s,]+/)
    .map(t => t.replace(/0/g, 'o').replace(/[-+#!?x:=]/gi, '')).filter(t => /[a-z]/i.test(t));
  // Ohne wenigstens einen fertigen Zug am Anfang ist es ein Name („d“, „ben“).
  if (tokens.length === 0 || !/^[a-z]{0,2}[1-8]?[a-h][1-8]/i.test(tokens[0])) return null;
  let spots: Spot[] = [{ node: 0, board: startBoard() }];
  for (const [i, token] of tokens.entries()) {
    spots = spots.flatMap(spot => readToken(graph, spot, token, i === tokens.length - 1));
  }
  return spots.length > 0 ? [...new Set(spots.map(s => s.node))] : null;
}
