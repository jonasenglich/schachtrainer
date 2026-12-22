// @vitest-environment node
import { describe, test, expect, vi } from 'vitest';
import { Chess } from 'chess.js';
import { EngineClient, type EngineLine, type SearchLimits, type SearchResult } from '../../src/engine/engineClient';
import { STRENGTHS, chooseEngineMove, pickMove, type Weakness } from '../../src/play/strength';
import { nodeTransport } from '../engine/nodeEngine';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const MATED = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
const MATE_IN_ONE = '6k1/5ppp/8/8/8/8/8/R6K w - - 0 1'; // TA8 matt

const cp = (move: string, value: number): EngineLine => ({ multipv: 1, depth: 4, score: { kind: 'cp', value }, pv: [move] });
const mate = (move: string, value: number): EngineLine => ({ multipv: 1, depth: 4, score: { kind: 'mate', value }, pv: [move] });

/** Kleiner Zufallsgenerator mit festem Start, damit die Tests wiederholbar sind. */
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fake(answer: Partial<SearchResult> | null | Error, disposed = false) {
  const search = vi.fn((_fen: string, _limits: SearchLimits) => (answer instanceof Error
    ? Promise.reject(answer)
    : Promise.resolve(answer && { best: null, lines: [], stopped: false, ...answer })));
  const engine = { init: () => Promise.resolve(), search, isDisposed: disposed };
  return { search, client: engine as unknown as EngineClient };
}

test('eight levels with unique German names and hints without Elo numbers', () => {
  expect(STRENGTHS.map(s => s.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  expect(STRENGTHS[0].name).toBe('Anfänger');
  expect(STRENGTHS[7].name).toBe('Maximal');
  expect(new Set(STRENGTHS.map(s => s.name)).size).toBe(8);
  for (const s of STRENGTHS) {
    expect(s.hint.length).toBeGreaterThan(10);
    expect(s.hint.length).toBeLessThan(70);
    expect(s.hint).not.toMatch(/\d|Elo/);
  }
});

test('no level thinks longer than one second', async () => {
  for (const { id } of STRENGTHS) {
    const f = fake({ best: 'e2e4' });
    await chooseEngineMove(f.client, START, id);
    expect(f.search.mock.calls[0][1].movetime).toBeLessThanOrEqual(1000);
  }
});

describe('pickMove', () => {
  const w: Weakness = { spread: 50, maxLoss: 200, slip: 0, slipLoss: 600, seesMate: 1 };
  const lines = [cp('a', 100), cp('b', 60), cp('c', -90), cp('d', -350), cp('e', -900)];
  const count = (weak: Weakness, ls = lines) => {
    const rng = seeded(7); const n: Record<string, number> = {};
    for (let i = 0; i < 2000; i++) { const m = pickMove(ls, weak, rng)!; n[m] = (n[m] ?? 0) + 1; }
    return n;
  };

  test('better moves come more often, absurd ones never', () => {
    const n = count(w);
    expect(n.a).toBeGreaterThan(n.b);
    expect(n.b).toBeGreaterThan(n.c);
    expect(n.d).toBeUndefined();
    expect(n.e).toBeUndefined();
  });

  test('a slip may cost a piece but not everything', () => {
    const n = count({ ...w, slip: 1 });
    expect(n.d).toBeGreaterThan(300);
    expect(n.e).toBeUndefined();
  });

  test('mate in one is played or overlooked as configured', () => {
    const ls = [mate('m', 1), cp('a', 500), cp('b', 450)];
    expect(count(w, ls)).toEqual({ m: 2000 });
    expect(count({ ...w, seesMate: 0 }, ls).m).toBeUndefined();
    expect(pickMove([mate('m', 1)], { ...w, seesMate: 0 }, () => 0.5)).toBe('m');
  });

  test('does not walk into mate while something else is playable; rng at the edges is safe', () => {
    expect(count({ ...w, slip: 1 }, [cp('a', 0), mate('x', -1)])).toEqual({ a: 2000 });
    expect(pickMove([mate('x', -1), mate('y', -3)], w, () => 0)).toBeTruthy();
    expect(pickMove(lines, w, () => 0.9999999999)).toBeTruthy();
    expect(pickMove([], w, () => 0)).toBeNull();
  });
});

test('null without a legal move, when superseded, stopped or disposed; engine failure rejects', async () => {
  const none = fake({ best: 'e2e4' });
  expect(await chooseEngineMove(none.client, MATED, 1)).toBeNull();
  expect(none.search).not.toHaveBeenCalled();
  expect(await chooseEngineMove(fake(null).client, START, 5)).toBeNull();
  expect(await chooseEngineMove(fake({ best: 'e2e4', stopped: true }).client, START, 5)).toBeNull();
  expect(await chooseEngineMove(fake(new Error('Engine beendet'), true).client, START, 5)).toBeNull();
  await expect(chooseEngineMove(fake(new Error('KI nicht verfügbar')).client, START, 5)).rejects.toThrow('KI nicht verfügbar');
});

test('strong levels take bestmove; a nonsense answer still gives a legal move', async () => {
  expect(await chooseEngineMove(fake({ best: 'g1f3', lines: [cp('e2e4', 30)] }).client, START, 5)).toBe('g1f3');
  const odd = await chooseEngineMove(fake({ best: 'e2e5', lines: [cp('a1a8', 30)] }).client, START, 1);
  expect(new Chess(START).moves({ verbose: true }).map(m => m.lan)).toContain(odd);
});

test('real engine: every level plays legal moves, mid levels see mate in one, analysis is normal afterwards', async () => {
  const c = new EngineClient(nodeTransport());
  const rng = seeded(3);
  const positions = [
    START,
    'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', // Rochaden
    '8/4P2k/8/8/8/8/7K/8 w - - 0 1', // Umwandlung
    '7k/8/8/8/8/8/6q1/7K w - - 0 1', // einziger Zug
  ];
  for (const { id } of STRENGTHS.slice(0, 7)) {
    for (const fen of positions) {
      const uci = await chooseEngineMove(c, fen, id, rng);
      expect(new Chess(fen).moves({ verbose: true }).map(m => m.lan)).toContain(uci);
    }
  }
  for (const id of [3, 4, 5, 6, 7, 8]) expect(await chooseEngineMove(c, MATE_IN_ONE, id, rng)).toBe('a1a8');

  const old = chooseEngineMove(c, START, 8);
  await new Promise<void>(r => setTimeout(r, 0));
  const lines = await c.analyze(START, 8, () => {});
  expect(await old).toBeNull();
  expect(lines!.map(l => l.depth)).toEqual([8, 8, 8]);
  c.dispose();
  expect(await chooseEngineMove(c, START, 3)).toBeNull();
}, 30_000);
