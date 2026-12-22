import { Chess } from 'chess.js';

const PIECE_DE: Record<string, string> = { N: 'S', B: 'L', R: 'T', Q: 'D', K: 'K' };
const PIECE_EN_FROM_DE: Record<string, string> = { S: 'N', L: 'B', T: 'R', D: 'Q', K: 'K' };

/** Englische SAN (chess.js) → deutsche Anzeige (nur Zielfeld groß). */
export function toDisplaySan(san: string): string {
  if (san.startsWith('O-O')) return san;
  const upperDest = (s: string): string => {
    // Zielfeld = letztes Feld vor '=' bzw. vor Zusatzzeichen
    const m = /^(.*?)([a-h][1-8])((?:=[NBRQ])?[+#]?)$/.exec(s);
    if (!m) return s;
    const promo = m[3].replace(/=([NBRQ])/, (_, p: string) => '=' + PIECE_DE[p]);
    return m[1] + m[2].toUpperCase() + promo;
  };
  const first = san[0];
  if (PIECE_DE[first]) return PIECE_DE[first] + upperDest(san.slice(1));
  const d = upperDest(san);
  // Bauernschlag: Linienbuchstabe bleibt klein (exD5), sonst Bauernzug ganz groß (E4, E8=D)
  if (/^[a-h]x/.test(san)) return d;
  return d[0].toUpperCase() + d.slice(1);
}

export type ParseResult =
  | { kind: 'move'; uci: string }
  | { kind: 'ambiguous'; options: { uci: string; display: string }[] }
  | { kind: 'invalid' };

function norm(s: string): string {
  return s.trim().replace(/0/g, 'o').replace(/[\s+#!?x:=-]/gi, '').toLowerCase();
}

export function parseMoveInput(input: string, fen: string): ParseResult {
  const q = norm(input);
  if (q === '') return { kind: 'invalid' };
  let moves;
  try { moves = new Chess(fen).moves({ verbose: true }); } catch { return { kind: 'invalid' }; }

  const entries = moves.map(m => {
    const uci = m.from + m.to + (m.promotion ?? '');
    const castle = m.san.startsWith('O-O');
    const cands = new Set<string>([norm(m.san), norm(toDisplaySan(m.san)), norm(uci)]);
    if (m.piece !== 'p' && !castle) {
      const en = m.piece.toUpperCase();
      const de = PIECE_DE[en];
      for (const p of [en, de]) {
        cands.add(norm(p) + norm(m.from + m.to));
        cands.add(norm(p) + norm(m.to));
      }
    }
    return { uci, display: toDisplaySan(m.san), cands: [...cands], pawn: m.piece === 'p', castle };
  });

  const first = input.trim()[0] ?? '';
  const resolve = (hits: typeof entries): ParseResult => {
    if (hits.some(h => h.pawn) && hits.some(h => !h.pawn)) {
      if (/[KDTLSNBRQ]/.test(first)) hits = hits.filter(h => !h.pawn);
      else if (/[a-h]/.test(first)) hits = hits.filter(h => h.pawn);
    }
    if (hits.length === 1) return { kind: 'move', uci: hits[0].uci };
    return { kind: 'ambiguous', options: hits.map(({ uci, display }) => ({ uci, display })) };
  };

  const exact = entries.filter(e => e.cands.includes(q));
  if (exact.length > 0) return resolve(exact);
  if (q.length >= 2) {
    const pre = entries.filter(e => !e.castle && e.cands.some(c => c.startsWith(q)));
    if (pre.length > 0) return resolve(pre);
  }
  return { kind: 'invalid' };
}

function parseUci(uci: string): { from: string; to: string; promotion?: string } {
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.length > 4 ? uci[4] : undefined };
}

export function uciToSan(fen: string, uci: string): string | null {
  try { return new Chess(fen).move(parseUci(uci)).san; } catch { return null; }
}

export function lineToDisplay(fen: string, uciMoves: string[], maxPlies = 8): string {
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return ''; }
  const parts: string[] = [];
  for (let i = 0; i < Math.min(uciMoves.length, maxPlies); i++) {
    const white = chess.turn() === 'w';
    const num = Number(chess.fen().split(' ')[5]);
    let san: string;
    try { san = chess.move(parseUci(uciMoves[i])).san; } catch { break; }
    if (white) parts.push(`${num}. ${toDisplaySan(san)}`);
    else parts.push(i === 0 ? `${num}… ${toDisplaySan(san)}` : toDisplaySan(san));
  }
  return parts.join(' ');
}
