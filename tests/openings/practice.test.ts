import { Chess } from 'chess.js';
import type { OpeningBook } from '../../src/openings/book';
import { buildPracticeTree, startRun, type PracticeRun } from '../../src/openings/practice';
import { cardKey, type CardState } from '../../src/openings/progress';
import type { Opening } from '../../src/openings/types';

const uci = (...san: string[]) => {
  const c = new Chess();
  return san.map((m) => { const r = c.move(m); return r.from + r.to + (r.promotion ?? ''); });
};
const fenOf = (moves: string[]) => {
  const c = new Chess();
  for (const m of moves) c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  return c.fen();
};
const opening = (name: string, ...san: string[]): Opening => {
  const moves = uci(...san);
  return { id: moves.join(' '), eco: 'X00', name, moves };
};

const root = opening('Test Game', 'e4', 'e5', 'Nf3', 'Nc6', 'Bc4');
const giuoco = opening('Test Game: Giuoco', 'e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6');
const giuoco2 = opening('Test Game: Giuoco, d3', 'e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'd3');
const giuoco3 = opening('Test Game: Giuoco, O-O', 'e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O');
const knights = opening('Test Game: Two Knights', 'e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd3');
const foreign = opening('Other Defense', 'e4', 'e5', 'Nf3', 'Nf6');

function fakeBook(all: Opening[]): OpeningBook {
  const family = (n: string) => all.filter((o) => o.name.split(':')[0] === n.split(':')[0]);
  return {
    all, family,
    search: () => all,
    byId: (id) => all.find((o) => o.id === id) ?? null,
    nameOf: () => null,
    isTheory: () => false,
    continuations(history) {
      const counts = new Map<string, number>();
      for (const o of all) {
        if (o.moves.length <= history.length || history.some((m, i) => o.moves[i] !== m)) continue;
        const next = o.moves[history.length];
        counts.set(next, (counts.get(next) ?? 0) + 1);
      }
      return [...counts].map(([u, count]) => ({ uci: u, count })).sort((a, b) => b.count - a.count);
    },
  };
}
const book = fakeBook([root, giuoco, giuoco2, giuoco3, knights, foreign]);
const NOW = 1_000_000;
const known = (over: Partial<CardState> = {}): CardState => ({ box: 4, due: NOW + 1e9, seen: 5, misses: 0, ...over });

const start = (o: Opening, side: 'white' | 'black', progress: Record<string, CardState> = {}, rng = () => 0, b = book) =>
  startRun({ book: b, tree: buildPracticeTree(b, o), side, progress, rng, now: NOW });

/** Spielt den Durchgang mit den gelernten Zügen zu Ende. */
function finish(run: PracticeRun): string[] {
  for (let i = 0; i < 40 && run.turn() !== 'end'; i++) {
    if (run.turn() === 'user') { run.attempt(true); run.play(run.expected()!); } else run.reply();
  }
  return run.history;
}

/** Karten für alle weißen Stellungen auf der Zugfolge. */
const cardsFor = (moves: string[], over: Partial<CardState> = {}) =>
  Object.fromEntries(moves.map((_, i) => i).filter((i) => i % 2 === 0)
    .map((i) => [cardKey(fenOf(moves.slice(0, i))), known(over)]));

describe('startRun', () => {
  test('first run follows the selected variation to the end of the book', () => {
    for (const r of [0, 0.5, 0.999]) {
      expect(finish(start(giuoco, 'white', {}, () => r))).toEqual(giuoco.moves);
    }
  });

  test('user is black: the opponent starts', () => {
    const run = start(knights, 'black');
    expect(run.turn()).toBe('opponent');
    expect(run.reply()).toEqual({ uci: 'e2e4', deviation: false });
    expect(run.turn()).toBe('user');
    expect(run.expected()).toBe('e7e5');
  });

  test('judges moves on the line', () => {
    const run = start(giuoco, 'white');
    for (const m of giuoco.moves.slice(0, 6)) run.play(m);
    expect(run.onLine()).toBe(true);
    expect(run.judge('c2c3')).toBe('expected');
    expect(run.judge('d2d3')).toBe('other-line');
    expect(run.judge('a2a3')).toBe('wrong');
  });

  test('a book move of another family is never an error', () => {
    const run = start(giuoco, 'black');
    for (const m of giuoco.moves.slice(0, 3)) run.play(m);
    expect(run.judge('g8f6')).toBe('other-line');
  });

  test('off the line every book continuation is right', () => {
    const run = start(root, 'white');
    for (const m of giuoco.moves.slice(0, 6)) run.play(m);
    expect(run.onLine()).toBe(false);
    const verdicts = ['c2c3', 'd2d3', 'e1g1'].map((m) => run.judge(m));
    expect(verdicts.filter((v) => v === 'expected')).toHaveLength(1);
    expect(verdicts.filter((v) => v === 'theory')).toHaveLength(2);
    expect(run.judge('h2h4')).toBe('wrong');
  });

  test('replies are weighted by frequency', () => {
    const counts: Record<string, number> = {};
    for (let i = 0; i < 100; i++) {
      const run = start(root, 'white', {}, () => i / 100);
      for (const m of root.moves) run.play(m);
      const r = run.reply()!;
      counts[r.uci] = (counts[r.uci] ?? 0) + 1;
    }
    expect(counts).toEqual({ f8c5: 75, g8f6: 25 });
  });

  test('prefers branches with due or often missed positions', () => {
    const share = (card: CardState | null) => {
      const progress = card ? { [cardKey(fenOf(knights.moves.slice(0, 6)))]: card } : {};
      let n = 0;
      for (let i = 0; i < 100; i++) {
        const run = start(root, 'white', progress, () => i / 100);
        for (const m of root.moves) run.play(m);
        if (run.reply()!.uci === 'g8f6') n++;
      }
      return n;
    };
    expect(share(known({ due: NOW - 1 }))).toBeGreaterThan(share(null) + 20);
    expect(share(known({ box: 1, seen: 4, misses: 3 }))).toBeGreaterThan(share(null) + 20);
    expect(share(known())).toBe(share(null));
  });

  test('deviations come up once the line is known, but not always', () => {
    const progress = cardsFor(giuoco.moves);
    let seed = 7;
    const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    let deviations = 0;
    for (let i = 0; i < 200; i++) {
      const run = start(giuoco, 'white', progress, rng);
      while (run.turn() !== 'end') {
        if (run.turn() === 'user') run.play(run.expected()!);
        else if (run.reply()!.deviation) deviations++;
      }
    }
    expect(deviations).toBeGreaterThan(60);
    expect(deviations).toBeLessThan(140);
  });

  test('no deviation while the line still has a missed position', () => {
    const progress = cardsFor(giuoco.moves);
    progress[cardKey(fenOf(giuoco.moves.slice(0, 4)))] = known({ box: 0, due: 0, misses: 3 });
    expect(finish(start(giuoco, 'white', progress))).toEqual(giuoco.moves);
  });

  test('only the first attempt per position counts', () => {
    const run = start(giuoco, 'white');
    expect(run.attempt(false)).toBe(true);
    expect(run.attempt(true)).toBe(false);
    expect(run.results).toEqual([{ fen: fenOf([]), history: [], expected: 'e2e4', correct: false }]);
  });

  test('knows the line again after a transposition', () => {
    const a = opening('Queen Test', 'd4', 'd5', 'c4', 'e6', 'Nc3');
    const b = opening('Queen Test: English order', 'c4', 'e6', 'd4', 'd5', 'Nf3');
    const run = start(a, 'white', {}, () => 0, fakeBook([a, b]));
    for (const m of uci('c4', 'e6', 'd4', 'd5')) run.play(m);
    expect(run.onLine()).toBe(true);
    expect(run.expected()).toBe('b1c3');
    expect(run.judge('g1f3')).toBe('other-line');
  });

  test('outside the family the rest of the book answers, then it ends', () => {
    const more = opening('Third Game', 'd4', 'd5', 'c4');
    const b = fakeBook([root, more]);
    const run = start(root, 'white', {}, () => 0, b);
    expect(run.judge('d2d4')).toBe('other-line');
    run.play('d2d4');
    expect(run.reply()).toEqual({ uci: 'd7d5', deviation: false });
    run.play('c2c4');
    expect(run.turn()).toBe('end');
    expect(run.reply()).toBeNull();
    expect(run.expected()).toBeNull();
    expect(run.attempt(true)).toBe(false);
  });

  test('illegal moves in the data do not crash', () => {
    const bad: Opening = { id: 'x', eco: 'A00', name: 'Bad', moves: ['e2e4', 'e2e4'] };
    const run = start(bad, 'white', {}, () => 0, fakeBook([bad]));
    expect(run.play('e2e4')).toBe(true);
    expect(run.reply()).toBeNull();
  });
});
