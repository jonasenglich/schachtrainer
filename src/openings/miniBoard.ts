/**
 * Sehr schlankes Brett nur für die Eröffnungssuche: führt bekannte Züge aus und liefert einen
 * Stellungsschlüssel. Prüft keine Legalität; chess.js wäre für Tausende Züge am Handy zu langsam.
 */
export interface MiniBoard {
  /** 64 Felder ab a8, Figuren wie in der FEN, leer = ''. */
  squares: string[];
  white: boolean;
  castling: string;
  /** Feld für En passant, nur wenn ein gegnerischer Bauer daneben steht. */
  ep: number;
}

const FILES = 'abcdefgh';

export function squareIndex(square: string): number {
  return (8 - Number(square[1])) * 8 + FILES.indexOf(square[0]);
}

export function startBoard(): MiniBoard {
  return {
    squares: [...'rnbqkbnrpppppppp', ...Array<string>(32).fill(''), ...'PPPPPPPPRNBQKBNR'],
    white: true, castling: 'KQkq', ep: -1,
  };
}

const LOST_RIGHTS: Record<number, string> = { 0: 'q', 4: 'kq', 7: 'k', 56: 'Q', 60: 'KQ', 63: 'K' };

/** Neue Stellung nach dem Zug; null bei unsinniger Eingabe (keine eigene Figur, eigenes Zielfeld). */
export function applyUci(b: MiniBoard, uci: string): MiniBoard | null {
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return null;
  const from = squareIndex(uci.slice(0, 2));
  const to = squareIndex(uci.slice(2, 4));
  const isWhite = (p: string): boolean => p === p.toUpperCase();
  const piece = b.squares[from];
  const target = b.squares[to];
  if (!piece || isWhite(piece) !== b.white || (target && isWhite(target) === b.white)) return null;

  const squares = b.squares.slice();
  squares[from] = '';
  squares[to] = uci[4] ? (b.white ? uci[4].toUpperCase() : uci[4]) : piece;
  const kind = piece.toLowerCase();
  let ep = -1;
  if (kind === 'p') {
    if (to === b.ep) squares[to + (b.white ? 8 : -8)] = '';
    if (Math.abs(to - from) === 16) {
      const enemy = b.white ? 'p' : 'P';
      const file = to % 8;
      if ((file > 0 && squares[to - 1] === enemy) || (file < 7 && squares[to + 1] === enemy)) ep = (from + to) / 2;
    }
  } else if (kind === 'k' && Math.abs(to - from) === 2) {
    const rookFrom = to > from ? to + 1 : to - 2;
    squares[(from + to) / 2] = squares[rookFrom];
    squares[rookFrom] = '';
  }
  let castling = b.castling;
  for (const sq of [from, to]) {
    for (const right of LOST_RIGHTS[sq] ?? '') castling = castling.replace(right, '');
  }
  return { squares, white: !b.white, castling, ep };
}

export function boardKey(b: MiniBoard): string {
  return `${b.squares.map(p => p || '.').join('')}${b.white ? 'w' : 'b'}${b.castling}${b.ep}`;
}
