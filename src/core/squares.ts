export type File = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h';
export type Rank = '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8';
export type Square = `${File}${Rank}`;

const FILES: readonly File[] = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS: readonly Rank[] = ['1', '2', '3', '4', '5', '6', '7', '8'];

/** Alle 64 Felder, Linie für Linie: a1, b1, …, h1, a2, …, h8. */
export const ALL_SQUARES: readonly Square[] = RANKS.flatMap((rank) =>
  FILES.map((file) => `${file}${rank}` as Square),
);

/** Anzeige-Beschriftung, z.B. 'h1' → 'H1'. */
export function squareLabel(sq: Square): string {
  return sq.toUpperCase();
}

/** Akzeptiert z.B. 'H1', ' e4 ', 'E 4'; liefert kanonisches Feld oder null. */
export function parseSquare(input: string): Square | null {
  const normalized = input.replace(/\s+/g, '').toLowerCase();
  return /^[a-h][1-8]$/.test(normalized) ? (normalized as Square) : null;
}

/** a1 ist dunkel; ein Feld ist hell, wenn Datei- plus Reihenindex ungerade ist. */
export function isLightSquare(sq: Square): boolean {
  return (fileIndex(sq) + rankIndex(sq)) % 2 === 1;
}

/** a=0 … h=7 */
export function fileIndex(sq: Square): number {
  return sq.charCodeAt(0) - 'a'.charCodeAt(0);
}

/** 1→0 … 8→7 */
export function rankIndex(sq: Square): number {
  return Number(sq[1]) - 1;
}

export function squareAt(fileIdx: number, rankIdx: number): Square {
  return `${FILES[fileIdx]}${RANKS[rankIdx]}` as Square;
}
