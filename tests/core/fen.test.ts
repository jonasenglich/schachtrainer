import { START_FEN, placementFromFen } from '../../src/core/fen';

test('start position', () => {
  const p = placementFromFen(START_FEN);
  expect(p.e1).toBe('wK'); expect(p.d8).toBe('bQ'); expect(p.a2).toBe('wP');
  expect(p.e4).toBeUndefined(); expect(Object.keys(p)).toHaveLength(32);
});
test('invalid placement throws', () => {
  expect(() => placementFromFen('8/8/8/8 w - - 0 1')).toThrow();
  expect(() => placementFromFen('9/8/8/8/8/8/8/8 w - - 0 1')).toThrow();
});
