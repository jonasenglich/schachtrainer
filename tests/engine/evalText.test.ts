import { test, expect } from 'vitest';
import type { Score } from '../../src/engine/uci';
import { toWhite, formatEval, describeEval, whiteShare } from '../../src/engine/evalText';

test.each([
  [{ kind: 'cp', value: 35 }, '+0,4'],
  [{ kind: 'cp', value: -120 }, '−1,2'],
  [{ kind: 'cp', value: 0 }, '0,0'],
  [{ kind: 'cp', value: 4 }, '0,0'],
  [{ kind: 'cp', value: -4 }, '0,0'],
  [{ kind: 'mate', value: 3 }, '#3'],
  [{ kind: 'mate', value: -2 }, '#−2'],
] as const)('formatEval %j → %s', (s, o) => expect(formatEval(s as Score)).toBe(o));

test('formatEval uses U+2212 for negatives, never a hyphen', () => {
  expect(formatEval({ kind: 'cp', value: -35 })).toBe('−0,4');
  expect(formatEval({ kind: 'cp', value: -35 })).not.toContain('-');
});

test('toWhite flips for black', () => {
  expect(toWhite({ kind: 'cp', value: 50 }, 'b')).toEqual({ kind: 'cp', value: -50 });
  expect(toWhite({ kind: 'mate', value: 2 }, 'w')).toEqual({ kind: 'mate', value: 2 });
});

test('toWhite keeps 0 as +0 for black (no -0)', () => {
  const r = toWhite({ kind: 'cp', value: 0 }, 'b');
  expect(Object.is(r.kind === 'cp' && r.value, 0)).toBe(true);
});

test.each([
  [10, 'Ausgeglichen'],
  [60, 'Weiß steht etwas besser'],
  [-150, 'Schwarz steht besser'],
  [300, 'Weiß steht deutlich besser'],
  [-900, 'Schwarz steht auf Gewinn'],
])('describeEval cp %i', (cp, t) => expect(describeEval({ kind: 'cp', value: cp })).toBe(t));

test('describeEval mate', () => {
  expect(describeEval({ kind: 'mate', value: 1 })).toBe('Weiß setzt in 1 Zug matt');
  expect(describeEval({ kind: 'mate', value: -3 })).toBe('Schwarz setzt in 3 Zügen matt');
});

test('describeEval mate 0 does not crash and says Schachmatt', () => {
  expect(describeEval({ kind: 'mate', value: 0 })).toBe('Schachmatt');
});

test('whiteShare', () => {
  expect(whiteShare({ kind: 'cp', value: 0 })).toBe(50);
  expect(whiteShare({ kind: 'cp', value: 300 })).toBeGreaterThan(70);
  expect(whiteShare({ kind: 'mate', value: -1 })).toBe(0);
  expect(whiteShare({ kind: 'mate', value: 4 })).toBe(100);
});

test('whiteShare mate 0 is neutral (50)', () => {
  expect(whiteShare({ kind: 'mate', value: 0 })).toBe(50);
});
