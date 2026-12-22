import type { Chess } from 'chess.js';
import type { Square } from '../../../core/squares';
import type { ExplainLevel } from '../../../settings';
import type { Side, Term } from '../../types';
import type { Outcome, Ply } from './line';

/** Ein erkanntes Motiv, noch ohne Blickrichtung (für oder gegen den gespielten Zug). */
export interface Motif {
  kind: string;
  weight: number;
  /** Satzkopf, wenn der gespielte Zug das Motiv ausführt: 'Das ist eine Gabel'. */
  own: string;
  /** Satzkopf nach „Schwarz antwortet SxD4 …“: 'mit einer Gabel'. */
  reply: string;
  /** Hauptsatz ohne Punkt. */
  body: string;
  squares: Square[];
  term?: Term;
  minLevel?: ExplainLevel;
}

/** Alles, was die Erkenner über einen Halbzug wissen. */
export interface Scene {
  ply: Ply;
  /** Folgezüge der Hauptvariante. */
  next: Ply[];
  out: Outcome;
  before: Chess;
  board: Chess;
  side: Side;
  enemy: Side;
  from: Square;
  to: Square;
  enemyKing: Square;
  /** Der Gegner gewinnt durch Schlagen auf dem Zielfeld nichts. */
  safe: boolean;
}
