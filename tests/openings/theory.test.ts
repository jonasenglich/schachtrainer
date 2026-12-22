import { Chess } from 'chess.js';
import { loadBook } from '../../src/openings/book';
import { isTheoryMove } from '../../src/openings/theory';

const uci = (line: string): string[] => {
  const c = new Chess();
  return line.split(' ').map((san) => { const m = c.move(san); return m.from + m.to + (m.promotion ?? ''); });
};

test('a theory move leads from a book position to a book position', async () => {
  const book = await loadBook();
  expect(isTheoryMove(book, [])).toBe(false);
  expect(isTheoryMove(book, uci('e4 e5 Nf3 Nc6 Bc4'))).toBe(true);
  const detour = uci('a3 h6 e4 e5 h3 a6 Nf3');
  expect(isTheoryMove(book, detour)).toBe(false);
});

test('returning to the book after an off-book position is not theory', () => {
  const inBook = new Set(['', 'a,b']);
  const book = { isTheory: (h: string[]) => inBook.has(h.join(',')) } as Parameters<typeof isTheoryMove>[0];
  expect(isTheoryMove(book, ['a', 'b'])).toBe(false);
});
