import { Chess, type Move, type Piece, type Square as CSquare } from 'chess.js';
import { fileIndex, rankIndex, squareAt, type Square } from '../../../core/squares';
import { exchangeGain, material, play, VALUE } from '../../position';
import type { PieceType, Side } from '../../types';

/** Ein Halbzug mit Stellung davor und danach. */
export interface Ply { fen: string; after: string; move: Move; side: Side; mate: boolean }

/** Gespielter Zug (Index 0) und die Hauptvariante dahinter; bricht beim ersten illegalen Zug ab. */
export function replay(fen: string, ucis: string[], max: number): Ply[] {
  const c = new Chess(fen);
  const out: Ply[] = [];
  let before = c.fen();
  for (const uci of ucis.slice(0, max)) {
    const move = play(c, uci);
    if (!move) break;
    const after = c.fen();
    out.push({ fen: before, after, move, side: move.color, mate: move.san.endsWith('#') });
    before = after;
  }
  return out;
}

const HORIZON = 6;

/** Was die Hauptvariante nach Halbzug `i` für dessen Seite bringt. */
export interface Outcome {
  /** Zahl der bekannten Folgezüge (höchstens HORIZON). */
  known: number;
  /** Materialgewinn ab der Stellung nach dem Zug, offene Abtäusche eingerechnet. */
  delta: number;
  /**
   * Figuren der Gegenseite, die später auf ihrem Platz geschlagen werden: Feld → Feld des Schlägers
   * (beides Stand direkt nach dem Zug). Wer vorher wegzieht und anderswo abgetauscht wird, zählt nicht.
   */
  taken: Map<Square, Square>;
  /** Die Gegenseite setzt in der Variante matt. */
  mated: boolean;
}

export function outcome(line: Ply[], i: number): Outcome {
  const { side, after } = line[i];
  const next = line.slice(i + 1, i + 1 + HORIZON);
  const taken = new Map<Square, Square>();
  const origin = new Map<string, Square>(); // heutiges Feld → Feld direkt nach dem Zug
  for (const { move, side: by } of next) {
    const from = origin.get(move.from) ?? (move.from as Square);
    const moved = origin.has(move.to);
    if (by === side && move.captured && !move.isEnPassant() && !moved) taken.set(move.to as Square, from);
    origin.delete(move.from);
    origin.set(move.to, from);
  }
  const mated = line.slice(i + 1).some((p) => p.mate && p.side !== side);
  const last = next[next.length - 1];
  if (!last) return { known: 0, delta: 0, taken, mated };
  let delta = material(new Chess(last.after), side) - material(new Chess(after), side);
  if (last.move.captured) {
    const toMove: Side = last.side === 'w' ? 'b' : 'w';
    const g = exchangeGain(last.after, last.move.to as Square, toMove);
    delta += toMove === side ? g : -g;
  }
  return { known: next.length, delta, taken, mated };
}

/** Bestätigt die Variante, dass `by` eines der Ziele schlägt und Material übrig bleibt? Ohne Variante: nichts spricht dagegen. */
export function confirms(o: Outcome, targets: Square[], by: Square | null): boolean {
  if (o.mated) return false;
  if (o.known < 2) return o.delta >= 0;
  return o.delta >= 1 && targets.some((t) => o.taken.has(t) && (by === null || o.taken.get(t) === by));
}

export interface Hit { square: Square; piece: Piece }

const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

export function directions(t: PieceType): readonly (readonly [number, number])[] {
  if (t === 'q') return [...STRAIGHT, ...DIAGONAL];
  return t === 'r' ? STRAIGHT : t === 'b' ? DIAGONAL : [];
}

/** Die ersten beiden Figuren auf einem Strahl ab `from`. */
export function ray(c: Chess, from: Square, [df, dr]: readonly [number, number]): Hit[] {
  const hits: Hit[] = [];
  let f = fileIndex(from) + df;
  let r = rankIndex(from) + dr;
  while (f >= 0 && f < 8 && r >= 0 && r < 8 && hits.length < 2) {
    const square = squareAt(f, r);
    const piece = c.get(square as CSquare);
    if (piece) hits.push({ square, piece });
    f += df;
    r += dr;
  }
  return hits;
}

/** Stellung mit `side` am Zug, auch wenn der andere König im Schach steht (nur für Schlagfolgen). */
export function forceTurn(fen: string, side: Side): Chess {
  const f = fen.split(' ');
  if (f[1] !== side) { f[1] = side; f[3] = '-'; }
  return new Chess(f.join(' '));
}

/** Materialgewinn, wenn genau diese Figur von `from` auf `to` schlägt und danach zurückgeschlagen wird. */
export function captureGain(fen: string, side: Side, from: Square, to: Square): number {
  const c = forceTurn(fen, side);
  const victim = c.get(to as CSquare);
  if (!victim || victim.color === side || victim.type === 'k' || !play(c, `${from}${to}q`)) return 0;
  return VALUE[victim.type] - exchangeGain(c.fen(), to, side === 'w' ? 'b' : 'w');
}

export function kingSquare(c: Chess, side: Side): Square {
  return c.findPiece({ type: 'k', color: side })[0] as Square;
}

export const attacks = (c: Chess, from: Square, to: Square, side: Side): boolean =>
  c.attackers(to as CSquare, side).includes(from as CSquare);
