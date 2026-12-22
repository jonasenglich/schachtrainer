import { expect, test } from 'vitest';
import { toDisplaySan, parseMoveInput, lineToDisplay } from '../../src/chess/notation';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
test.each([['Nf3','SF3'],['exd5','ExD5'],['Bxc4+','LxC4+'],['O-O','O-O'],['e8=Q+','E8=D+'],['Qxh7#','DxH7#'],['Rad1','TaD1']])(
  'toDisplaySan(%s) → %s', (i, o) => expect(toDisplaySan(i)).toBe(o));
test.each(['Sf3','sf3','SF3','Nf3','g1f3','S f3','Sg1-f3'])('parses %j as g1f3', i =>
  expect(parseMoveInput(i, START)).toEqual({ kind: 'move', uci: 'g1f3' }));
test('pawn move e4', () => expect(parseMoveInput('e4', START)).toEqual({ kind: 'move', uci: 'e2e4' }));
test('castling 0-0', () => {
  const fen = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
  expect(parseMoveInput('0-0', fen)).toEqual({ kind: 'move', uci: 'e1g1' });
  expect(parseMoveInput('O-O', fen)).toEqual({ kind: 'move', uci: 'e1g1' });
});
test('parses promotion inputs', () => {
  const fen = '8/4P3/8/8/8/8/k7/4K3 w - - 0 1';
  for (const i of ['e8=D','e8D','e8=Q','e7e8q']) expect(parseMoveInput(i, fen)).toEqual({ kind: 'move', uci: 'e7e8q' });
  const r = parseMoveInput('e8', fen);
  expect(r.kind).toBe('ambiguous');
  if (r.kind === 'ambiguous') expect(r.options.map(o => o.uci).sort()).toEqual(['e7e8b','e7e8n','e7e8q','e7e8r']);
});
test('ambiguous input lists candidates', () => {
  const fen = '4k3/8/8/8/8/8/8/1N2KN2 w - - 0 1';
  const r = parseMoveInput('Sd2', fen);
  expect(r.kind).toBe('ambiguous');
  if (r.kind === 'ambiguous') expect(r.options.map(o => o.display).sort()).toEqual(['SbD2','SfD2']);
});
test('unknown input is rejected', () => {
  for (const i of ['', 'Xyz', 'Sf6', 'e5']) expect(parseMoveInput(i, START)).toEqual({ kind: 'invalid' });
});
test('lineToDisplay numbers moves', () => {
  expect(lineToDisplay(START, ['e2e4','e7e5','g1f3'])).toBe('1. E4 E5 2. SF3');
  const afterE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
  expect(lineToDisplay(afterE4, ['e7e5','g1f3'])).toBe('1… E5 2. SF3');
  expect(lineToDisplay(START, ['e2e4','e2e4'])).toBe('1. E4');
});
