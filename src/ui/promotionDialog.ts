import { h } from './dom';
import type { PromotionPiece } from '../board/moveInput';

const CHOICES: { piece: PromotionPiece; name: string }[] = [
  { piece: 'q', name: 'Dame' },
  { piece: 'r', name: 'Turm' },
  { piece: 'b', name: 'Läufer' },
  { piece: 'n', name: 'Springer' },
];

/** Modaler Dialog zur Wahl der Umwandlungsfigur; „Abbrechen“ liefert null. */
export function openPromotionDialog(root: HTMLElement, color: 'w' | 'b'): Promise<PromotionPiece | null> {
  return new Promise((resolve) => {
    const overlay = h('div', { class: 'promotion-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Umwandlung' });
    const finish = (v: PromotionPiece | null): void => {
      overlay.remove();
      resolve(v);
    };
    const row = h('div', { class: 'promotion-choices' });
    for (const { piece, name } of CHOICES) {
      const img = h('img', {
        src: `${import.meta.env.BASE_URL}pieces/${color}${piece.toUpperCase()}.svg`,
        alt: '',
      });
      const btn = h('button', { class: 'promotion-btn', type: 'button', 'data-piece': piece }, img, h('span', {}, name));
      btn.addEventListener('click', () => finish(piece));
      row.append(btn);
    }
    const cancel = h('button', { class: 'promotion-cancel', type: 'button', 'data-action': 'cancel' }, 'Abbrechen');
    cancel.addEventListener('click', () => finish(null));
    overlay.append(h('div', { class: 'promotion-box' }, h('p', {}, 'Umwandeln in …'), row, cancel));
    root.append(overlay);
  });
}
