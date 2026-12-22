import { isTheoryMove } from '../openings/theory';
import type { MoveNode } from '../chess/moveTree';
import { toDisplaySan, uciToSan } from '../chess/notation';
import type { Analyst } from '../engine/analyst';
import type { EngineLine } from '../engine/engineClient';
import { explainMove, suggestMove } from '../explain/explain';
import type { Explanation, PositionAnalysis, Suggestion } from '../explain/types';
import { displayName, type OpeningBook } from '../openings/book';
import type { ExplainLevel } from '../settings';
import { historyOf, lastMoveOf } from './analysisPosition';

/** Tiefen des Analysten, tiefste zuerst. */
const DEPTHS = [16, 12];

export interface NodeInsight {
  /** Fertige Analyse der Stellung (gleiche Tiefe wie die Erklärung, wenn es eine gibt). */
  analysis: PositionAnalysis | null;
  /** Erklärung des Zuges, der zu dieser Stellung geführt hat. */
  explanation: Explanation | null;
  suggestion: Suggestion | null;
}

/** Fehler in den Erklär-Regeln dürfen den Bildschirm nicht lahmlegen: dann eben keine Aussage. */
function attempt<T>(fn: () => T | null): T | null {
  try { return fn(); } catch (e) { console.error(e); return null; }
}

/** Name der Eröffnung, wenn die ganze Zugfolge bis `node` Theorie ist ('' = Theorie ohne Namen); sonst null. */
function theoryOf(node: MoveNode, book: OpeningBook | null): string | null {
  const history = historyOf(node);
  if (!book || !history || !isTheoryMove(book, history)) return null;
  const opening = book.nameOf(history);
  return opening ? displayName(opening) : '';
}

/** Vorschlag ohne Begründung, solange (oder falls) es keine gibt. */
export function plainSuggestion(fen: string, lines: EngineLine[]): Suggestion | null {
  const uci = lines[0]?.pv[0];
  const san = uci ? uciToSan(fen, uci) : null;
  return uci && san ? { uci, display: toDisplaySan(san), why: [] } : null;
}

/**
 * Erklärung und Vorschlag aus den fertigen Ergebnissen des Analysten. Vorher und nachher werden
 * nur in GLEICHER Tiefe verglichen (sonst erzeugt allein das Rechenrauschen „Fehler“).
 */
export function inspectNode(
  node: MoveNode, over: boolean, analyst: Analyst, book: OpeningBook | null, level: ExplainLevel,
): NodeInsight {
  let analysis = over ? null : analyst.cached(node.fen);
  let explanation: Explanation | null = null;
  const parent = node.parent;
  if (parent) {
    for (const depth of DEPTHS) {
      const before = analyst.cached(parent.fen, depth);
      const after = over ? null : analyst.cached(node.fen, depth);
      if (!before || (!over && !after)) continue;
      analysis = after;
      explanation = attempt(() => explainMove({
        fen: parent.fen, uci: node.uci, before, after,
        prev: lastMoveOf(parent), history: historyOf(parent), level, theory: attempt(() => theoryOf(node, book)),
      }));
      break;
    }
  }
  const current = analysis;
  const suggestion = current && (attempt(() => suggestMove(current, lastMoveOf(node), historyOf(node), level))
    ?? plainSuggestion(node.fen, current.lines));
  return { analysis, explanation, suggestion };
}
