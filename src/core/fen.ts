import { squareAt, type Square } from './squares';

export type PieceCode =
  | 'wK' | 'wQ' | 'wR' | 'wB' | 'wN' | 'wP'
  | 'bK' | 'bQ' | 'bR' | 'bB' | 'bN' | 'bP';
export type Placement = Partial<Record<Square, PieceCode>>;

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** Liest nur den Stellungsteil der FEN; wirft bei ungültigem Aufbau. */
export function placementFromFen(fen: string): Placement {
  const rows = fen.trim().split(/\s+/)[0].split('/');
  if (rows.length !== 8) throw new Error(`Ungültige FEN: ${rows.length} Reihen statt 8`);
  const placement: Placement = {};
  rows.forEach((row, i) => {
    const rankIdx = 7 - i;
    let file = 0;
    for (const ch of row) {
      if (/[1-8]/.test(ch)) {
        file += Number(ch);
      } else if (/[KQRBNPkqrbnp]/.test(ch)) {
        if (file > 7) throw new Error(`Ungültige FEN: Reihe "${row}" zu lang`);
        const color = ch === ch.toUpperCase() ? 'w' : 'b';
        placement[squareAt(file, rankIdx)] = `${color}${ch.toUpperCase()}` as PieceCode;
        file += 1;
      } else {
        throw new Error(`Ungültige FEN: Zeichen "${ch}"`);
      }
    }
    if (file !== 8) throw new Error(`Ungültige FEN: Reihe "${row}" hat ${file} Felder`);
  });
  return placement;
}
