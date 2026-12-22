import { Chess } from 'chess.js';
import type { Board } from './board';
import type { Square } from '../core/squares';

export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

export interface MoveInputOptions {
  board: Board;
  getFen: () => string;
  onMove: (uci: string) => void;
  choosePromotion: (color: 'w' | 'b') => Promise<PromotionPiece | null>;
}

export interface MoveInput {
  onTap(sq: Square): void;
  onDrag(from: Square, to: Square): void;
  canDrag(sq: Square): boolean;
  clear(): void;
}

export function createMoveInput(o: MoveInputOptions): MoveInput {
  let selected: Square | null = null;

  function clear(): void {
    selected = null;
    o.board.clearHighlights('selected');
    o.board.setDots([]);
  }

  const ownPiece = (chess: Chess, sq: Square): boolean => chess.get(sq)?.color === chess.turn();

  async function play(chess: Chess, from: Square, to: Square): Promise<void> {
    const legal = chess.moves({ square: from, verbose: true }).filter((m) => m.to === to);
    if (legal.length === 0) return;
    if (legal.some((m) => m.promotion)) {
      const piece = await o.choosePromotion(chess.turn());
      clear();
      if (piece) o.onMove(from + to + piece);
      return;
    }
    clear();
    o.onMove(from + to);
  }

  function select(chess: Chess, sq: Square): void {
    o.board.clearHighlights('selected');
    selected = sq;
    o.board.highlight(sq, 'selected');
    o.board.setDots(chess.moves({ square: sq, verbose: true }).map((m) => m.to as Square));
  }

  return {
    onTap(sq) {
      const chess = new Chess(o.getFen());
      if (selected) {
        const targets = chess.moves({ square: selected, verbose: true }).map((m) => m.to);
        if (targets.includes(sq)) {
          void play(chess, selected, sq);
          return;
        }
      }
      if (ownPiece(chess, sq) && sq !== selected) select(chess, sq);
      else clear();
    },
    onDrag(from, to) {
      void play(new Chess(o.getFen()), from, to);
    },
    canDrag(sq) {
      return ownPiece(new Chess(o.getFen()), sq);
    },
    clear,
  };
}
