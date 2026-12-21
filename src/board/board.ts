import { ALL_SQUARES, isLightSquare, squareAt, squareLabel, type Square } from '../core/squares';
import type { PieceCode, Placement } from '../core/fen';
import type { Orientation } from '../core/types';
export type { Orientation } from '../core/types';
export type HighlightKind = 'selected' | 'correct' | 'wrong' | 'target';

export interface BoardOptions {
  orientation: Orientation;
  showLabels: boolean;
  placement?: Placement;
  onSquareTap?: (sq: Square) => void;
}

export interface Board {
  el: HTMLElement;
  setOrientation(o: Orientation): void;
  setLabels(on: boolean): void;
  setPlacement(p: Placement): void;
  highlight(sq: Square, kind: HighlightKind): void;
  clearHighlights(): void;
  destroy(): void;
}

const PIECE_NAMES: Record<string, { name: string; feminine: boolean }> = {
  K: { name: 'König', feminine: false },
  Q: { name: 'Dame', feminine: true },
  R: { name: 'Turm', feminine: false },
  B: { name: 'Läufer', feminine: false },
  N: { name: 'Springer', feminine: false },
  P: { name: 'Bauer', feminine: false },
};

function pieceAlt(code: PieceCode): string {
  const { name, feminine } = PIECE_NAMES[code[1]];
  const adjective = code[0] === 'w' ? 'weiß' : 'schwarz';
  return `${adjective}${feminine ? 'e' : 'er'} ${name}`;
}

/** Felder in Anzeige-Reihenfolge (oben links zuerst). */
function displayOrder(o: Orientation): Square[] {
  const out: Square[] = [];
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      out.push(o === 'white' ? squareAt(f, 7 - r) : squareAt(7 - f, r));
    }
  }
  return out;
}

export function createBoard(container: HTMLElement, opts: BoardOptions): Board {
  let orientation = opts.orientation;
  let placement: Placement = opts.placement ?? {};
  const highlights = new Map<Square, HighlightKind>();

  const el = document.createElement('div');
  el.className = 'board';
  el.classList.toggle('no-labels', !opts.showLabels);

  function render(): void {
    el.replaceChildren();
    for (const sq of displayOrder(orientation)) {
      const cell = document.createElement('div');
      cell.className = `sq ${isLightSquare(sq) ? 'light' : 'dark'}`;
      cell.dataset.square = sq;

      const label = document.createElement('span');
      label.className = 'sq-label';
      label.textContent = squareLabel(sq);
      cell.append(label);

      const code = placement[sq];
      if (code) {
        cell.classList.add('occupied');
        const img = document.createElement('img');
        img.className = 'piece';
        img.src = `${import.meta.env.BASE_URL}pieces/${code}.svg`;
        img.alt = pieceAlt(code);
        img.draggable = false;
        cell.append(img);
      }

      const kind = highlights.get(sq);
      if (kind) cell.classList.add(`hl-${kind}`);
      el.append(cell);
    }
  }

  const onPointerUp = (e: Event): void => {
    const cell = (e.target as Element).closest<HTMLElement>('.sq');
    if (cell?.dataset.square) opts.onSquareTap?.(cell.dataset.square as Square);
  };
  el.addEventListener('pointerup', onPointerUp);

  render();
  container.append(el);

  return {
    el,
    setOrientation(o) {
      orientation = o;
      render();
    },
    setLabels(on) {
      el.classList.toggle('no-labels', !on);
    },
    setPlacement(p) {
      placement = p;
      render();
    },
    highlight(sq, kind) {
      const cell = el.querySelector(`[data-square="${sq}"]`);
      const old = highlights.get(sq);
      if (old) cell?.classList.remove(`hl-${old}`);
      highlights.set(sq, kind);
      cell?.classList.add(`hl-${kind}`);
    },
    clearHighlights() {
      highlights.clear();
      for (const cell of el.querySelectorAll('.sq')) {
        cell.classList.remove(...[...cell.classList].filter((c) => c.startsWith('hl-')));
      }
    },
    destroy() {
      el.removeEventListener('pointerup', onPointerUp);
      el.remove();
    },
  };
}
