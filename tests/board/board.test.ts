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

// ---------- Stufe 2: Punkte, Pfeile, Ziehen ----------
const ptr = (type: string, x = 0, y = 0, pointerId = 1) =>
  Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y }), { pointerId });

test('setDots draws dots on empty and rings on occupied squares, [] clears', () => {
  const c = document.createElement('div');
  const b = createBoard(c, { orientation: 'white', showLabels: true, placement: placementFromFen(START_FEN) });
  b.setDots(['e4', 'e7']);
  expect(sqEl(c, 'e4').querySelector('span.dot')).not.toBeNull();
  expect(sqEl(c, 'e4').querySelector('span.dot.capture')).toBeNull();
  expect(sqEl(c, 'e7').querySelector('span.dot.capture')).not.toBeNull();
  b.setOrientation('black'); // überlebt Neuaufbau
  expect(c.querySelectorAll('span.dot')).toHaveLength(2);
  b.setDots([]);
  expect(c.querySelectorAll('span.dot')).toHaveLength(0);
});

test('setArrows creates one overlay with one arrow per entry, [] clears', () => {
  const c = document.createElement('div');
  const b = createBoard(c, { orientation: 'white', showLabels: true });
  b.setArrows([{ from: 'e2', to: 'e4', kind: 'best' }, { from: 'g1', to: 'f3', kind: 'alt' }]);
  expect(c.querySelectorAll('svg.arrows')).toHaveLength(1);
  expect(c.querySelectorAll('svg.arrows .arrow')).toHaveLength(2);
  expect(c.querySelectorAll('svg.arrows .arrow.best')).toHaveLength(1);
  expect(c.querySelectorAll('svg.arrows .arrow.alt')).toHaveLength(1);
  b.setOrientation('black');
  expect(c.querySelectorAll('svg.arrows .arrow')).toHaveLength(2);
  b.setArrows([]);
  expect(c.querySelectorAll('svg.arrows .arrow')).toHaveLength(0);
});

test('threat arrow has its own class and keeps the given order (last on top)', () => {
  const c = document.createElement('div');
  const b = createBoard(c, { orientation: 'white', showLabels: true });
  b.setArrows([{ from: 'e2', to: 'e4', kind: 'best' }, { from: 'd8', to: 'h4', kind: 'threat' }]);
  const kinds = [...c.querySelectorAll('svg.arrows .arrow')].map((a) => a.getAttribute('class'));
  expect(kinds).toEqual(['arrow best', 'arrow threat']);
});

test('arrow coordinates respect orientation', () => {
  const c = document.createElement('div');
  const b = createBoard(c, { orientation: 'white', showLabels: true });
  b.setArrows([{ from: 'a1', to: 'a2', kind: 'best' }]);
  const line = () => c.querySelector('svg.arrows .arrow line')!;
  expect(line().getAttribute('x1')).toBe('0.5');
  expect(line().getAttribute('y1')).toBe('7.5');
  b.setOrientation('black');
  expect(line().getAttribute('x1')).toBe('7.5');
  expect(line().getAttribute('y1')).toBe('0.5');
});

describe('drag', () => {
  const setup = () => {
    const c = document.createElement('div');
    const taps: string[] = [];
    const drags: string[] = [];
    createBoard(c, {
      orientation: 'white', showLabels: true, placement: placementFromFen(START_FEN),
      onSquareTap: (s) => taps.push(s),
      onDragMove: (f, t) => drags.push(`${f}${t}`),
      canDrag: (s) => s[1] === '2',
    });
    return { c, taps, drags };
  };
  const orig = document.elementFromPoint;
  afterEach(() => { document.elementFromPoint = orig; });

  test('drag e2 → e4 calls onDragMove, no tap', () => {
    const { c, taps, drags } = setup();
    const e2 = sqEl(c, 'e2'); const e4 = sqEl(c, 'e4');
    document.elementFromPoint = vi.fn(() => e4);
    e2.dispatchEvent(ptr('pointerdown', 100, 100));
    e2.dispatchEvent(ptr('pointermove', 100, 70));
    expect(c.ownerDocument.querySelector('img.drag-ghost')).not.toBeNull();
    e2.dispatchEvent(ptr('pointerup', 100, 70));
    expect(drags).toEqual(['e2e4']);
    expect(taps).toEqual([]);
    expect(document.querySelector('img.drag-ghost')).toBeNull();
  });

  test('pointerdown + pointerup without movement is a tap', () => {
    const { c, taps, drags } = setup();
    const e2 = sqEl(c, 'e2');
    e2.dispatchEvent(ptr('pointerdown', 100, 100));
    e2.dispatchEvent(ptr('pointerup', 102, 101));
    expect(taps).toEqual(['e2']);
    expect(drags).toEqual([]);
  });

  test('small movement (< 6px) stays a tap', () => {
    const { c, taps } = setup();
    const e2 = sqEl(c, 'e2');
    e2.dispatchEvent(ptr('pointerdown', 100, 100));
    e2.dispatchEvent(ptr('pointermove', 103, 103));
    e2.dispatchEvent(ptr('pointerup', 103, 103));
    expect(taps).toEqual(['e2']);
  });

  test('no drag when canDrag is false', () => {
    const { c, drags } = setup();
    const e7 = sqEl(c, 'e7');
    document.elementFromPoint = vi.fn(() => sqEl(c, 'e5'));
    e7.dispatchEvent(ptr('pointerdown', 100, 100));
    e7.dispatchEvent(ptr('pointermove', 100, 60));
    e7.dispatchEvent(ptr('pointerup', 100, 60));
    expect(drags).toEqual([]);
    expect(document.querySelector('img.drag-ghost')).toBeNull();
  });

  test('pointercancel aborts the drag', () => {
    const { c, taps, drags } = setup();
    const e2 = sqEl(c, 'e2');
    document.elementFromPoint = vi.fn(() => sqEl(c, 'e4'));
    e2.dispatchEvent(ptr('pointerdown', 100, 100));
    e2.dispatchEvent(ptr('pointermove', 100, 60));
    e2.dispatchEvent(ptr('pointercancel', 100, 60));
    expect(document.querySelector('img.drag-ghost')).toBeNull();
    expect(drags).toEqual([]);
    expect(taps).toEqual([]);
  });

  test('dropping on the origin square calls neither', () => {
    const { c, taps, drags } = setup();
    const e2 = sqEl(c, 'e2');
    document.elementFromPoint = vi.fn(() => e2);
    e2.dispatchEvent(ptr('pointerdown', 100, 100));
    e2.dispatchEvent(ptr('pointermove', 100, 90));
    e2.dispatchEvent(ptr('pointerup', 100, 90));
    expect(drags).toEqual([]);
    expect(taps).toEqual([]);
  });
});

test('lastmove survives selected/clear(selected) and re-render', () => {
  const c = document.createElement('div');
  const b = createBoard(c, { orientation: 'white', showLabels: true, placement: placementFromFen(START_FEN) });
  b.highlight('e2', 'lastmove'); b.highlight('e4', 'lastmove');
  b.highlight('e2', 'selected');
  expect(sqEl(c, 'e2').classList.contains('hl-lastmove')).toBe(true);
  expect(sqEl(c, 'e2').classList.contains('hl-selected')).toBe(true);
  b.clearHighlights('selected');
  expect(sqEl(c, 'e2').classList.contains('hl-selected')).toBe(false);
  expect(sqEl(c, 'e2').classList.contains('hl-lastmove')).toBe(true);
  expect(sqEl(c, 'e4').classList.contains('hl-lastmove')).toBe(true);
  b.setOrientation('black');
  expect(sqEl(c, 'e4').classList.contains('hl-lastmove')).toBe(true);
  b.clearHighlights();
  expect(c.querySelector('[class*="hl-"]')).toBeNull();
});

test('second pointer is ignored during a drag', () => {
  const c = document.createElement('div');
  const taps: string[] = []; const drags: string[] = [];
  createBoard(c, { orientation: 'white', showLabels: true, placement: placementFromFen(START_FEN),
    onSquareTap: (s) => taps.push(s), onDragMove: (f, t) => drags.push(f + t), canDrag: () => true });
  const e2 = sqEl(c, 'e2'); const e4 = sqEl(c, 'e4'); const d4 = sqEl(c, 'd4');
  const orig = document.elementFromPoint;
  document.elementFromPoint = vi.fn(() => e4);
  e2.dispatchEvent(ptr('pointerdown', 100, 100, 1));
  e2.dispatchEvent(ptr('pointermove', 100, 60, 1));
  d4.dispatchEvent(ptr('pointerdown', 10, 10, 2));
  d4.dispatchEvent(ptr('pointermove', 10, 50, 2));
  d4.dispatchEvent(ptr('pointerup', 10, 50, 2));
  d4.dispatchEvent(ptr('pointercancel', 10, 50, 2));
  expect(drags).toEqual([]); expect(taps).toEqual([]);
  expect(document.querySelector('img.drag-ghost')).not.toBeNull();
  e2.dispatchEvent(ptr('pointerup', 100, 60, 1));
  expect(drags).toEqual(['e2e4']); expect(taps).toEqual([]);
  document.elementFromPoint = orig;
});
