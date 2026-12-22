/** Bewertung aus Sicht der Seite am Zug (wie UCI). */
export type Score = { kind: 'cp'; value: number } | { kind: 'mate'; value: number };

export interface EngineLine {
  multipv: number;
  depth: number;
  score: Score;
  /** Hauptvariante in UCI-Notation (z. B. `e2e4`). */
  pv: string[];
}

function intAfter(tokens: string[], key: string): number | null {
  const i = tokens.indexOf(key);
  if (i < 0 || i + 1 >= tokens.length) return null;
  const n = Number(tokens[i + 1]);
  return Number.isInteger(n) ? n : null;
}

/**
 * Liest eine UCI-`info`-Zeile. Nur Zeilen mit `multipv`, `score` und `pv` zählen;
 * Schranken-Zeilen (`lowerbound`/`upperbound`) sind unsicher und werden verworfen.
 */
export function parseInfo(line: string): EngineLine | null {
  const tokens = line.trim().split(/\s+/);
  if (tokens[0] !== 'info') return null;
  if (tokens.includes('lowerbound') || tokens.includes('upperbound')) return null;

  const multipv = intAfter(tokens, 'multipv');
  const depth = intAfter(tokens, 'depth');
  const pvAt = tokens.indexOf('pv');
  const scoreAt = tokens.indexOf('score');
  if (multipv === null || depth === null || pvAt < 0 || scoreAt < 0) return null;

  const kind = tokens[scoreAt + 1];
  const value = Number(tokens[scoreAt + 2]);
  if ((kind !== 'cp' && kind !== 'mate') || !Number.isInteger(value)) return null;

  const pv = tokens.slice(pvAt + 1);
  if (pv.length === 0) return null;
  return { multipv, depth, score: { kind, value }, pv };
}

/** `bestmove e2e4 …` → `{ best: 'e2e4' }`, `bestmove (none)` → `{ best: null }`, sonst `null`. */
export function parseBestMove(line: string): { best: string | null } | null {
  const tokens = line.trim().split(/\s+/);
  if (tokens[0] !== 'bestmove' || tokens.length < 2) return null;
  return { best: tokens[1] === '(none)' ? null : tokens[1] };
}
