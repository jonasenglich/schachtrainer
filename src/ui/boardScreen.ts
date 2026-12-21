import { createBoard, type Board } from '../board/board';
import { placementFromFen, START_FEN } from '../core/fen';
import { squareLabel } from '../core/squares';
import { loadSettings } from '../settings';
import { h, toggle, topbar } from './dom';
import type { Go, Screen } from './router';

export function boardScreen(go: Go): Screen {
  let el: HTMLElement | null = null;
  let board: Board | null = null;
  return {
    mount(root) {
      const settings = loadSettings();
      let orientation = settings.orientation;
      const name = h('div', { class: 'big-name', 'data-testid': 'square-name' }, 'Tippe auf ein Feld');
      const holder = h('div', { class: 'board-holder' });
      el = h('div', { class: 'screen board-screen' }, topbar(go, 'Brett ansehen'), name, holder);
      root.append(el);
      board = createBoard(holder, {
        orientation, showLabels: settings.showLabels, placement: placementFromFen(START_FEN),
        onSquareTap: (sq) => {
          name.textContent = squareLabel(sq);
          board!.clearHighlights();
          board!.highlight(sq, 'selected');
        },
      });
      const flip = h('button', { class: 'btn', type: 'button', 'data-action': 'flip' }, 'Brett drehen');
      flip.addEventListener('click', () => {
        orientation = orientation === 'white' ? 'black' : 'white';
        board!.setOrientation(orientation);
      });
      const labels = toggle('Beschriftung', 'toggle-labels', settings.showLabels, (v) => board!.setLabels(v));
      el.append(h('div', { class: 'controls' }, flip, labels));
    },
    unmount() { board?.destroy(); el?.remove(); },
  };
}
