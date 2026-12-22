import { Chess } from 'chess.js';
import {
  cardKey, INTERVALS, learnedShare, loadProgress, MAX_BOX, positionKey, recordAnswer,
} from '../../src/openings/progress';
import { START_FEN } from '../../src/core/fen';

const KEY = 'schach.openings.progress';
const T0 = 1_000_000_000_000;
const fenAfter = (...san: string[]) => {
  const c = new Chess();
  for (const m of san) c.move(m);
  return c.fen();
};

beforeEach(() => localStorage.clear());

describe('positionKey', () => {
  test('ignores move counters', () => {
    expect(positionKey('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 5 9')).toBe(positionKey(START_FEN));
  });

  test('drops the en passant square when nothing can capture there', () => {
    const withEp = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';
    expect(positionKey(withEp)).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -');
  });

  test('keeps the en passant square when the capture is legal', () => {
    const fen = 'rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3';
    expect(new Chess(fen).moves()).toContain('exf6');
    expect(positionKey(fen).endsWith(' f6')).toBe(true);
  });

  test('drops it when the capturing pawn is pinned', () => {
    // Bauer E5 ist auf der e-Linie gefesselt; exd6 e.p. würde den König entblößen.
    const fen = '4r1k1/8/8/3pP3/8/8/8/4K3 w - d6 0 2';
    expect(new Chess(fen).moves({ verbose: true }).some((m) => m.isEnPassant())).toBe(false);
    expect(positionKey(fen).endsWith(' -')).toBe(true);
  });

  test('transpositions share one key', () => {
    expect(positionKey(fenAfter('d4', 'Nf6', 'c4', 'e6'))).toBe(positionKey(fenAfter('c4', 'e6', 'd4', 'Nf6')));
  });

  test('does not throw on garbage', () => {
    expect(() => positionKey('')).not.toThrow();
    expect(() => positionKey('a b c d')).not.toThrow();
  });
});

test('a card is the position together with the expected move', () => {
  expect(cardKey(START_FEN, 'e2e4')).not.toBe(cardKey(START_FEN, 'd2d4'));
  recordAnswer(START_FEN, 'e2e4', true, T0);
  recordAnswer(START_FEN, 'd2d4', false, T0);
  expect(loadProgress()[cardKey(START_FEN, 'e2e4')]).toMatchObject({ box: 1, misses: 0 });
  expect(loadProgress()[cardKey(START_FEN, 'd2d4')]).toMatchObject({ box: 0, misses: 1 });
});

describe('recordAnswer', () => {
  const card = () => loadProgress()[cardKey(START_FEN, 'e2e4')];

  test('right answers climb with growing intervals', () => {
    let now = T0;
    let last = -1;
    for (let box = 1; box <= MAX_BOX; box++) {
      recordAnswer(START_FEN, 'e2e4', true, now);
      expect(card().box).toBe(box);
      expect(card().due).toBe(now + INTERVALS[box]);
      expect(INTERVALS[box]).toBeGreaterThan(last);
      last = INTERVALS[box];
      now = card().due;
    }
    recordAnswer(START_FEN, 'e2e4', true, now);
    expect(card().box).toBe(MAX_BOX);
    expect(card().seen).toBe(MAX_BOX + 1);
  });

  test('right answer before it is due does not climb', () => {
    recordAnswer(START_FEN, 'e2e4', true, T0);
    recordAnswer(START_FEN, 'e2e4', true, T0 + 1000);
    expect(card()).toEqual({ box: 1, due: T0 + INTERVALS[1], seen: 2, misses: 0 });
  });

  test('wrong answer drops the box and is due at once', () => {
    let now = T0;
    for (let i = 0; i < 4; i++) { recordAnswer(START_FEN, 'e2e4', true, now); now = card().due; }
    expect(card().box).toBe(4);
    recordAnswer(START_FEN, 'e2e4', false, now);
    expect(card()).toEqual({ box: 1, due: now, seen: 5, misses: 1 });
    recordAnswer(START_FEN, 'e2e4', false, now);
    expect(card().box).toBe(0);
  });
});

describe('damaged data', () => {
  test.each(['{kaputt', 'null', '[]', '7', '"x"'])('%s gives empty progress', (raw) => {
    localStorage.setItem(KEY, raw);
    expect(loadProgress()).toEqual({});
    expect(learnedShare([{ fen: START_FEN, expected: 'e2e4' }])).toBe(0);
    expect(() => recordAnswer(START_FEN, 'e2e4', true, T0)).not.toThrow();
    expect(loadProgress()[cardKey(START_FEN, 'e2e4')].box).toBe(1);
  });

  test('keeps good entries and drops bad ones', () => {
    localStorage.setItem(KEY, JSON.stringify({
      ok: { box: 2, due: 5, seen: 3, misses: 1 }, high: { box: 99, due: 5, seen: 3, misses: 1 },
      a: null, b: 3, c: { box: 'x', due: 1, seen: 1, misses: 0 }, d: { box: 1 }, e: { box: -1, due: 1, seen: 1, misses: 0 },
    }));
    expect(loadProgress()).toEqual({
      ok: { box: 2, due: 5, seen: 3, misses: 1 }, high: { box: MAX_BOX, due: 5, seen: 3, misses: 1 },
    });
  });
});

test('learnedShare counts box 3 and up, each card once', () => {
  const a = { fen: START_FEN, expected: 'e2e4' };
  const b = { fen: fenAfter('e4'), expected: 'e7e5' };
  const progress = {
    [cardKey(a.fen, a.expected)]: { box: 3, due: 1, seen: 3, misses: 0 },
    [cardKey(b.fen, b.expected)]: { box: 2, due: 1, seen: 3, misses: 0 },
  };
  localStorage.setItem(KEY, JSON.stringify(progress));
  expect(learnedShare([])).toBe(0);
  expect(learnedShare([a, a, b])).toBe(0.5);
  expect(learnedShare([{ ...a, expected: 'd2d4' }])).toBe(0);
  expect(learnedShare([a], {})).toBe(0);
  localStorage.clear();
  expect(learnedShare([a, b], progress)).toBe(0.5);
});
