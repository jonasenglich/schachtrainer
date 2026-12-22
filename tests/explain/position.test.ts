import { a, list, the, theOn } from '../../src/explain/german';
import { buildContext, exchangeGain, hanging, withTurn } from '../../src/explain/position';

test.each([
  ['ungedeckter Springer', '4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1', 'd5', 3],
  ['gedeckter Springer', '4k3/8/4p3/3n4/8/8/8/3RK3 w - - 0 1', 'd5', 0],
  ['gefesselter Verteidiger zählt nicht', '4k3/4n3/8/3p4/8/1B6/8/4R1K1 w - - 0 1', 'd5', 1],
] as const)('exchangeGain: %s', (_n, fen, square, gain) => expect(exchangeGain(fen, square, 'w')).toBe(gain));

test('hanging finds the undefended bishop after Bf4', () => {
  const ctx = buildContext('rnb1kbnr/ppp1pppp/3q4/3p4/3P4/2N5/PPP1PPPP/R1BQKBNR w KQkq - 2 3', 'c1f4', [])!;
  expect(hanging(ctx.fenAfter, 'w')).toEqual([{ square: 'f4', type: 'b', gain: 3, defended: false }]);
  expect(ctx.mover).toBe('w');
});
test('withTurn refuses when the other side is in check', () => {
  expect(withTurn('4k3/8/8/8/8/8/8/4R1K1 b - - 0 1', 'w')).toBeNull();
});
test('buildContext rejects illegal moves', () => expect(buildContext('4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'e1e4', [])).toBeNull());
test('german articles', () => {
  expect([the('q', 'dat'), the('p', 'akk'), theOn('n', 'f3'), a('q', 'akk'), a('p', 'dat')])
    .toEqual(['der Dame', 'den Bauern', 'der Springer auf F3', 'eine Dame', 'einem Bauern']);
  expect(list(['A', 'B', 'C'])).toBe('A, B und C');
});
