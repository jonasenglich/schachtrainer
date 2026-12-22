import type { ExplainLevel } from '../settings';
import type { Explanation, MoveContext, PositionAnalysis, Suggestion } from './types';

export interface ExplainInput {
  fen: string;
  uci: string;
  before: PositionAnalysis;
  /** null, wenn die Partie nach dem Zug zu Ende ist. Sonst gleiche Tiefe wie `before`. */
  after: PositionAnalysis | null;
  prev: MoveContext['prev'];
  history: string[] | null;
  level: ExplainLevel;
  /** Name der Eröffnung, wenn der Zug Theorie ist: wird dann nie Fehler genannt. */
  theory?: string | null;
}

/** STUB */
export function explainMove(_input: ExplainInput): Explanation | null {
  return null;
}

/** STUB: begründeter bester Zug für die Seite am Zug. */
export function suggestMove(
  _before: PositionAnalysis, _prev: MoveContext['prev'], _history: string[] | null, _level: ExplainLevel,
): Suggestion | null {
  return null;
}
