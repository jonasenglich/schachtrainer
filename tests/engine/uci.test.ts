import { test, expect } from 'vitest';
import { parseInfo, parseBestMove } from '../../src/engine/uci';

test('parses multipv info', () => {
  const l = parseInfo('info depth 12 seldepth 20 multipv 2 score cp -36 nodes 1 nps 1 time 1 pv f8e7 d2d4');
  expect(l).toEqual({ multipv: 2, depth: 12, score: { kind: 'cp', value: -36 }, pv: ['f8e7', 'd2d4'] });
});
test('parses mate score', () => {
  expect(parseInfo('info depth 5 multipv 1 score mate -2 pv h7h8')!.score).toEqual({ kind: 'mate', value: -2 });
});
test('ignores bound and non-pv lines', () => {
  expect(parseInfo('info depth 10 multipv 1 score cp 20 lowerbound pv e2e4')).toBeNull();
  expect(parseInfo('info string NNUE evaluation')).toBeNull();
});
test('ignores upperbound, missing pv and non-info lines', () => {
  expect(parseInfo('info depth 10 multipv 1 score cp 20 upperbound pv e2e4')).toBeNull();
  expect(parseInfo('info depth 0 score mate 0')).toBeNull();
  expect(parseInfo('info depth 3 multipv 1 score cp 5 pv')).toBeNull();
  expect(parseInfo('bestmove e2e4')).toBeNull();
  expect(parseInfo('')).toBeNull();
});
test('bestmove', () => {
  expect(parseBestMove('bestmove g8f6 ponder d2d3')).toEqual({ best: 'g8f6' });
  expect(parseBestMove('bestmove (none)')).toEqual({ best: null });
  expect(parseBestMove('readyok')).toBeNull();
});
