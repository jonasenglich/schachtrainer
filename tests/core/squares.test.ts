import {
  ALL_SQUARES,
  squareLabel,
  parseSquare,
  isLightSquare,
  fileIndex,
  rankIndex,
  squareAt,
} from '../../src/core/squares';

test('ALL_SQUARES has 64 unique squares starting a1, ending h8', () => {
  expect(ALL_SQUARES).toHaveLength(64);
  expect(new Set(ALL_SQUARES).size).toBe(64);
  expect(ALL_SQUARES[0]).toBe('a1');
  expect(ALL_SQUARES[63]).toBe('h8');
});

test('squareLabel is uppercase', () => {
  expect(squareLabel('h1')).toBe('H1');
});

test.each([
  ['h1', 'h1'],
  ['H1', 'h1'],
  [' e4 ', 'e4'],
  ['E 4', 'e4'],
  ['d8', 'd8'],
])('parseSquare(%j) → %s', (input, expected) => {
  expect(parseSquare(input)).toBe(expected);
});

test.each(['i9', 'a0', 'a9', '', 'e', '44', 'ee4'])('parseSquare(%j) → null', (input) => {
  expect(parseSquare(input)).toBeNull();
});

test('square colors', () => {
  expect(isLightSquare('a1')).toBe(false); // a1 ist dunkel
  expect(isLightSquare('h1')).toBe(true);
  expect(isLightSquare('d4')).toBe(false);
  expect(isLightSquare('e4')).toBe(true);
});

test('indices round-trip', () => {
  for (const sq of ALL_SQUARES) {
    expect(squareAt(fileIndex(sq), rankIndex(sq))).toBe(sq);
  }
});
