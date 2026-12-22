import { Chess } from 'chess.js';
import type { Score } from '../../src/engine/uci';
import { classify } from '../../src/explain/classify';
import { play } from '../../src/explain/position';
import type { PositionAnalysis } from '../../src/explain/types';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const SCHOLAR = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
const cp = (value: number): Score => ({ kind: 'cp', value });
const mate = (value: number): Score => ({ kind: 'mate', value });

function an(fen: string, ...lines: [Score, string][]): PositionAnalysis {
  return {
    fen, depth: 12,
    lines: lines.map(([score, pv], i) => {
      const c = new Chess(fen);
      for (const m of pv.split(' ')) if (!play(c, m)) throw new Error(`illegal: ${m}`);
      return { multipv: i + 1, depth: 12, score, pv: pv.split(' ') };
    }),
  };
}
/** Analyse nach dem Zug; `score` aus Sicht des Gegners. */
function next(fen: string, uci: string, score: Score): PositionAnalysis {
  const c = new Chess(fen);
  if (!play(c, uci)) throw new Error(`illegal: ${uci}`);
  const m = c.moves({ verbose: true })[0];
  return an(c.fen(), [score, m.from + m.to + (m.promotion ?? '')]);
}
const run = (fen: string, b: [Score, string][], uci: string, a: Score) => classify(an(fen, ...b), uci, next(fen, uci, a));

test.each([
  [30, 0, 'good'], [30, -30, 'inaccuracy'], [30, -100, 'mistake'], [30, -200, 'blunder'], [30, 30, 'best'], [30, 80, 'best'],
  [800, 600, 'good'],
] as const)('von %i auf %i cp: %s', (b, a, category) => {
  const v = run(START, [[cp(b), 'e2e4']], 'a2a3', cp(-a));
  expect(v).toMatchObject({ category, special: null });
  expect(v.loss).toBeGreaterThanOrEqual(0);
});

test('Schwarz am Zug: Sicht der ziehenden Seite', () => {
  const fen = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2'.replace(' w ', ' b ');
  const v = run(fen, [[cp(200), 'd7d5']], 'a7a6', cp(200));
  expect(v.category).toBe('blunder');
  expect(v.winBefore).toBeGreaterThan(60);
  expect(v.winAfter).toBeLessThan(40);
});

test('Zug der KI ist immer der beste, trotz Rechenrauschen', () => {
  expect(run(START, [[cp(30), 'e2e4']], 'e2e4', cp(20))).toMatchObject({ category: 'best', loss: 0 });
});

test('einziger Zug: zweite Linie mindestens 15 Punkte schlechter', () => {
  expect(run(START, [[cp(0), 'e2e4'], [cp(-200), 'a2a3']], 'e2e4', cp(0)).special).toBe('only-move');
  expect(run(START, [[cp(0), 'e2e4'], [cp(-80), 'a2a3']], 'e2e4', cp(0)).special).toBeNull();
  expect(run(START, [[cp(0), 'e2e4'], [cp(-200), 'a2a3']], 'a2a3', cp(200)).special).toBeNull();
  expect(run(START, [[cp(-400), 'e2e4'], [mate(-3), 'a2a3']], 'e2e4', cp(400)).special).toBeNull();
});

test('erzwungen', () => {
  const v = run('k7/8/1K6/8/8/8/8/7R b - - 0 1', [[mate(-1), 'a8b8']], 'a8b8', mate(1));
  expect(v).toMatchObject({ category: 'best', special: 'forced', loss: 0 });
});

test('Schachmatt, auch ohne Linien', () => {
  expect(classify(an(SCHOLAR, [mate(1), 'h5f7']), 'h5f7', null)).toMatchObject({ category: 'best', special: 'checkmate', winAfter: 100 });
  expect(classify(an(SCHOLAR), 'h5f7', null).special).toBe('checkmate');
});

test('Matt verpasst: Einstufung nach dem, was übrig bleibt', () => {
  const at = (left: number) => run(SCHOLAR, [[mate(1), 'h5f7']], 'h5e5', cp(-left));
  expect(at(1200)).toMatchObject({ category: 'good', special: 'missed-mate' });
  expect(at(520)).toMatchObject({ category: 'inaccuracy', special: 'missed-mate' });
  expect(at(350)).toMatchObject({ category: 'mistake', special: 'missed-mate' });
  expect(at(-300)).toMatchObject({ category: 'blunder', special: 'missed-mate' });
});

test('langsameres Matt ist gut, kein verpasstes Matt', () => {
  expect(run(SCHOLAR, [[mate(1), 'h5f7']], 'h5e5', mate(-4))).toMatchObject({ category: 'good', special: null, loss: 0 });
  expect(run(START, [[mate(4), 'e2e4']], 'd2d4', mate(-3))).toMatchObject({ category: 'best', special: null });
});

test('Matt zugelassen', () => {
  const fen = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2';
  expect(run(fen, [[cp(-60), 'e2e4']], 'g2g4', mate(1))).toMatchObject({ category: 'blunder', special: 'allowed-mate' });
  expect(run(fen, [[mate(-5), 'e2e4']], 'g2g4', mate(1))).toMatchObject({ category: 'good', special: null });
  expect(run(fen, [[cp(-2000), 'e2e4']], 'g2g4', mate(1))).toMatchObject({ category: 'good', special: 'allowed-mate' });
});

test('Remis zählt als 50', () => {
  const fen = '7k/8/6K1/5Q2/8/8/8/8 w - - 0 1';
  expect(classify(an(fen, [mate(1), 'f5f8']), 'f5f7', null)).toMatchObject({ category: 'blunder', special: 'missed-mate', winAfter: 50 });
  const lost = '4k3/8/8/8/8/8/4p3/4K3 w - - 0 1';
  expect(classify(an(lost, [cp(0), 'e1e2']), 'e1e2', null)).toMatchObject({ category: 'best', winAfter: 50 });
});

test('leere Nachher-Analyse: Bewertung aus der Linie vor dem Zug', () => {
  const b = an(START, [cp(30), 'e2e4'], [cp(-200), 'g2g4']);
  const empty: PositionAnalysis = { fen: '', depth: 0, lines: [] };
  expect(classify(b, 'g2g4', empty).category).toBe('blunder');
  expect(classify(b, 'a2a3', empty)).toMatchObject({ category: 'best', loss: 0 });
});
