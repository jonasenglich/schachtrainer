import { createMoveInput } from '../../src/board/moveInput';
import type { Board } from '../../src/board/board';
import { START_FEN } from '../../src/core/fen';
import type { Square } from '../../src/core/squares';

function fakeBoard() {
  const calls = { dots: [] as Square[][], hl: [] as [Square, string][], clears: 0, cleared: [] as (string | undefined)[] };
  const board = {
    setDots: (s: Square[]) => { calls.dots.push(s); },
    highlight: (s: Square, k: string) => { calls.hl.push([s, k]); },
    clearHighlights: (k?: string) => { calls.clears++; calls.cleared.push(k); },
  } as unknown as Board;
  return { board, calls };
}
const lastDots = (c: { dots: Square[][] }) => c.dots[c.dots.length - 1];
const flush = () => new Promise((r) => setTimeout(r, 0));

function make(fen = START_FEN, choose: (c: 'w' | 'b') => Promise<'q' | 'r' | 'b' | 'n' | null> = async () => 'q') {
  const { board, calls } = fakeBoard();
  const moves: string[] = [];
  const choosePromotion = vi.fn(choose);
  const input = createMoveInput({ board, getFen: () => fen, onMove: (u) => moves.push(u), choosePromotion });
  return { input, calls, moves, choosePromotion };
}

test('tap own piece shows dots, tap target moves', () => {
  const { input, calls, moves } = make();
  input.onTap('e2');
  expect(calls.hl).toContainEqual(['e2', 'selected']);
  expect([...lastDots(calls)].sort()).toEqual(['e3', 'e4']);
  input.onTap('e4');
  expect(moves).toEqual(['e2e4']);
  expect(lastDots(calls)).toEqual([]);
});

test('tap opponent piece does not select', () => {
  const { input, calls, moves } = make();
  input.onTap('e7');
  expect(calls.hl).toEqual([]);
  expect(calls.dots.every((d) => d.length === 0)).toBe(true);
  expect(moves).toEqual([]);
});

test('tap another own piece reselects; tap elsewhere deselects', () => {
  const { input, calls, moves } = make();
  input.onTap('e2');
  input.onTap('g1');
  expect([...lastDots(calls)].sort()).toEqual(['f3', 'h3']);
  input.onTap('a5');
  expect(lastDots(calls)).toEqual([]);
  expect(moves).toEqual([]);
});

test('promotion asks for piece', async () => {
  const fen = '8/4P3/8/8/8/8/k7/4K3 w - - 0 1';
  const a = make(fen, async () => 'n');
  a.input.onTap('e7');
  a.input.onTap('e8');
  await flush();
  expect(a.choosePromotion).toHaveBeenCalledWith('w');
  expect(a.moves).toEqual(['e7e8n']);

  const b = make(fen, async () => null);
  b.input.onTap('e7');
  b.input.onTap('e8');
  await flush();
  expect(b.choosePromotion).toHaveBeenCalledWith('w');
  expect(b.moves).toEqual([]);
  expect(lastDots(b.calls)).toEqual([]);
});

test('drag legal move; drag illegal move does nothing', () => {
  const { input, moves } = make();
  input.onDrag('e2', 'e5');
  expect(moves).toEqual([]);
  input.onDrag('e2', 'e4');
  expect(moves).toEqual(['e2e4']);
});

test('canDrag only for side to move', () => {
  const { input } = make();
  expect(input.canDrag('e2')).toBe(true);
  expect(input.canDrag('e7')).toBe(false);
  expect(input.canDrag('e4')).toBe(false);
});

test('selection only clears the selected highlight (lastmove survives)', () => {
  const { input, calls } = make();
  input.onTap('e2');
  input.onTap('a5');
  expect(calls.cleared.length).toBeGreaterThan(0);
  expect(calls.cleared.every((k) => k === 'selected')).toBe(true);
});
