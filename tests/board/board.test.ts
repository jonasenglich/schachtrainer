import { createBoard } from '../../src/board/board';
import { START_FEN, placementFromFen } from '../../src/core/fen';

const sqEl = (root: HTMLElement, s: string) => root.querySelector(`[data-square="${s}"]`)!;
test('renders 64 squares with uppercase labels', () => {
  const c = document.createElement('div');
  createBoard(c, { orientation: 'white', showLabels: true });
  expect(c.querySelectorAll('.sq')).toHaveLength(64);
  expect(sqEl(c, 'h1').querySelector('.sq-label')!.textContent).toBe('H1');
});
test('orientation white: first square in DOM order is a8, last is h1', () => {
  const c = document.createElement('div');
  createBoard(c, { orientation: 'white', showLabels: true });
  const all = c.querySelectorAll<HTMLElement>('.sq');
  expect(all[0].dataset.square).toBe('a8'); expect(all[63].dataset.square).toBe('h1');
});
test('orientation black maps top-left to h1', () => {
  const c = document.createElement('div');
  const taps: string[] = [];
  createBoard(c, { orientation: 'black', showLabels: true, onSquareTap: s => taps.push(s) });
  const first = c.querySelectorAll<HTMLElement>('.sq')[0];
  expect(first.dataset.square).toBe('h1');
  first.dispatchEvent(new Event('pointerup', { bubbles: true }));
  expect(taps).toEqual(['h1']);
});
test('setLabels(false) hides labels', () => {
  const c = document.createElement('div');
  const b = createBoard(c, { orientation: 'white', showLabels: true });
  b.setLabels(false);
  expect(c.querySelector('.board')!.classList.contains('no-labels')).toBe(true);
});
test('placement renders pieces and occupied label class', () => {
  const c = document.createElement('div');
  createBoard(c, { orientation: 'white', showLabels: true, placement: placementFromFen(START_FEN) });
  expect(c.querySelectorAll('img.piece')).toHaveLength(32);
  expect(sqEl(c, 'e1').classList.contains('occupied')).toBe(true);
  expect(sqEl(c, 'e4').classList.contains('occupied')).toBe(false);
});
test('highlight and clear', () => {
  const c = document.createElement('div');
  const b = createBoard(c, { orientation: 'white', showLabels: true });
  b.highlight('f6', 'wrong');
  expect(sqEl(c, 'f6').classList.contains('hl-wrong')).toBe(true);
  b.clearHighlights();
  expect(c.querySelector('[class*="hl-"]')).toBeNull();
});
