import { fileIndex, isLightSquare, rankIndex, squareAt, squareLabel, type Square } from '../core/squares';
import type { PieceCode, Placement } from '../core/fen';
import type { Orientation } from '../core/types';
export type { Orientation } from '../core/types';
export type HighlightKind = 'selected' | 'correct' | 'wrong' | 'target' | 'lastmove';
export interface BoardArrow { from: Square; to: Square; kind: 'best' | 'alt' | 'threat' }

export interface BoardOptions {
  orientation: Orientation;
  showLabels: boolean;
  placement?: Placement;
  onSquareTap?: (sq: Square) => void;
  onDragMove?: (from: Square, to: Square) => void;
  canDrag?: (sq: Square) => boolean;
}

export interface Board {
  el: HTMLElement;
  setOrientation(o: Orientation): void;
  setLabels(on: boolean): void;
  setPlacement(p: Placement): void;
  highlight(sq: Square, kind: HighlightKind): void;
  /** Ohne Argument alles, sonst nur die genannte Art. */
  clearHighlights(kind?: HighlightKind): void;
  setDots(squares: Square[]): void;
  setArrows(arrows: BoardArrow[]): void;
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
  // 'lastmove' liegt als eigene Ebene neben der übrigen Hervorhebung (eine Art je Feld).
  const highlights = new Map<Square, HighlightKind>();
  const lastmoves = new Set<Square>();
  let dots: Square[] = [];
  let arrows: BoardArrow[] = [];
  const SVG = 'http://www.w3.org/2000/svg';
  const DRAG_THRESHOLD = 6;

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
      if (lastmoves.has(sq)) cell.classList.add('hl-lastmove');
      if (dots.includes(sq)) {
        const dot = document.createElement('span');
        dot.className = code ? 'dot capture' : 'dot';
        cell.append(dot);
      }
      el.append(cell);
    }
    renderArrows();
  }

  /** Mittelpunkt eines Feldes im 0..8-Koordinatensystem der Anzeige. */
  function center(sq: Square): [number, number] {
    const f = fileIndex(sq);
    const r = rankIndex(sq);
    return orientation === 'white' ? [f + 0.5, 7 - r + 0.5] : [7 - f + 0.5, r + 0.5];
  }

  function renderArrows(): void {
    el.querySelector('svg.arrows')?.remove();
    if (arrows.length === 0) return;
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'arrows');
    svg.setAttribute('viewBox', '0 0 8 8');
    svg.setAttribute('aria-hidden', 'true');
    for (const a of arrows) {
      const [x1, y1] = center(a.from);
      const [x2, y2] = center(a.to);
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const head = 0.38;
      const bx = x2 - ux * head; // Ansatz der Spitze
      const by = y2 - uy * head;
      const g = document.createElementNS(SVG, 'g');
      g.setAttribute('class', `arrow ${a.kind}`);
      const line = document.createElementNS(SVG, 'line');
      line.setAttribute('x1', String(x1));
      line.setAttribute('y1', String(y1));
      line.setAttribute('x2', String(bx));
      line.setAttribute('y2', String(by));
      const tri = document.createElementNS(SVG, 'polygon');
      const w = 0.24;
      tri.setAttribute('points', `${x2},${y2} ${bx - uy * w},${by + ux * w} ${bx + uy * w},${by - ux * w}`);
      g.append(line, tri);
      svg.append(g);
    }
    el.append(svg);
  }

  const cellOf = (t: EventTarget | Element | null): HTMLElement | null =>
    (t as Element | null)?.closest?.<HTMLElement>('.sq') ?? null;

  interface DragState {
    from: Square;
    pointerId: number;
    startX: number;
    startY: number;
    active: boolean;
    ghost: HTMLImageElement | null;
  }
  let drag: DragState | null = null;

  function endDrag(): void {
    if (!drag) return;
    drag.ghost?.remove();
    el.querySelector('.drag-from')?.classList.remove('drag-from');
    el.classList.remove('dragging');
    drag = null;
  }

  const onPointerDown = (e: Event): void => {
    const pe = e as PointerEvent;
    const cell = cellOf(e.target);
    const sq = cell?.dataset.square as Square | undefined;
    if (!cell || !sq || !placement[sq] || !opts.canDrag?.(sq)) return;
    if (drag?.active) return;
    drag = { from: sq, pointerId: pe.pointerId, startX: pe.clientX, startY: pe.clientY, active: false, ghost: null };
  };

  const onPointerMove = (e: Event): void => {
    const pe = e as PointerEvent;
    if (!drag || pe.pointerId !== drag.pointerId) return;
    if (!drag.active) {
      if (Math.hypot(pe.clientX - drag.startX, pe.clientY - drag.startY) < DRAG_THRESHOLD) return;
      drag.active = true;
      const ghost = document.createElement('img');
      ghost.className = 'drag-ghost';
      ghost.src = `${import.meta.env.BASE_URL}pieces/${placement[drag.from]}.svg`;
      ghost.alt = '';
      ghost.draggable = false;
      const size = el.getBoundingClientRect().width / 8 || 0;
      if (size) {
        ghost.style.width = `${size * 1.2}px`;
        ghost.style.height = `${size * 1.2}px`;
      }
      document.body.append(ghost);
      drag.ghost = ghost;
      el.querySelector(`[data-square="${drag.from}"]`)?.classList.add('drag-from');
      el.classList.add('dragging');
      (el as HTMLElement & { setPointerCapture?: (id: number) => void }).setPointerCapture?.(drag.pointerId);
    }
    if (drag.ghost) {
      const half = (parseFloat(drag.ghost.style.width) || 0) / 2;
      drag.ghost.style.left = `${pe.clientX - half}px`;
      drag.ghost.style.top = `${pe.clientY - half}px`;
    }
  };

  const onPointerUp = (e: Event): void => {
    const pe = e as PointerEvent;
    if (drag && pe.pointerId !== drag.pointerId) return;
    if (drag?.active) {
      const from = drag.from;
      const target = cellOf(document.elementFromPoint(pe.clientX, pe.clientY));
      const to = target?.dataset.square as Square | undefined;
      endDrag();
      if (to && to !== from) opts.onDragMove?.(from, to);
      return;
    }
    endDrag();
    const cell = cellOf(e.target);
    if (cell?.dataset.square) opts.onSquareTap?.(cell.dataset.square as Square);
  };

  const onPointerCancel = (e: Event): void => {
    if (drag && (e as PointerEvent).pointerId !== drag.pointerId) return;
    endDrag();
  };

  el.addEventListener('pointerdown', onPointerDown);
  el.addEventListener('pointermove', onPointerMove);
  el.addEventListener('pointerup', onPointerUp);
  el.addEventListener('pointercancel', onPointerCancel);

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
      if (kind === 'lastmove') {
        lastmoves.add(sq);
        cell?.classList.add('hl-lastmove');
        return;
      }
      const old = highlights.get(sq);
      if (old) cell?.classList.remove(`hl-${old}`);
      highlights.set(sq, kind);
      cell?.classList.add(`hl-${kind}`);
    },
    clearHighlights(kind) {
      if (!kind || kind === 'lastmove') lastmoves.clear();
      for (const [sq, k] of [...highlights]) if (!kind || k === kind) highlights.delete(sq);
      for (const cell of el.querySelectorAll<HTMLElement>('.sq')) {
        const sq = cell.dataset.square as Square;
        for (const c of [...cell.classList].filter((c) => c.startsWith('hl-'))) {
          const k = c.slice(3);
          const keep = k === 'lastmove' ? lastmoves.has(sq) : highlights.get(sq) === k;
          if (!keep) cell.classList.remove(c);
        }
      }
    },
    setDots(squares) {
      dots = [...squares];
      render();
    },
    setArrows(a) {
      arrows = [...a];
      renderArrows();
    },
    destroy() {
      endDrag();
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointercancel', onPointerCancel);
      el.removeEventListener('pointerup', onPointerUp);
      el.remove();
    },
  };
}
