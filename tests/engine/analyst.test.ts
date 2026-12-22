// @vitest-environment node
import { test, expect, vi } from 'vitest';
import { createAnalyst } from '../../src/engine/analyst';
import { EngineClient, type EngineLine } from '../../src/engine/engineClient';
import type { PositionAnalysis } from '../../src/explain/types';
import { nodeTransport } from './nodeEngine';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
const E4_E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
const MATED = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
const STALEMATE = '7k/8/8/8/8/8/5q2/7K w - - 0 1';

const lines = (depth: number, ...depths: number[]): EngineLine[] =>
  [depth, ...depths].map((d, i) => ({ multipv: i + 1, depth: d, score: { kind: 'cp', value: 10 - i }, pv: ['a2a3'] }));

interface Call { fen: string; depth: number; update(l: EngineLine[]): void; finish(l?: EngineLine[] | null): void; fail(e: Error): void }

/** Engine von Hand: neue Analyse löst die alte mit null ab, `stop` mit den bisherigen Linien. */
function fake() {
  const calls: Call[] = [];
  let open: { last: EngineLine[]; resolve(l: EngineLine[] | null): void } | null = null;
  const engine = {
    isDisposed: false,
    init: vi.fn(() => Promise.resolve()),
    analyze: vi.fn((fen: string, depth: number, onUpdate: (l: EngineLine[]) => void) =>
      new Promise<EngineLine[] | null>((resolve, reject) => {
        open?.resolve(null);
        const me = { last: [] as EngineLine[], resolve };
        open = me;
        const close = () => { if (open === me) open = null; };
        calls.push({
          fen, depth,
          update: l => { me.last = l; onUpdate(l); },
          finish: (l = lines(depth, depth, depth)) => { close(); resolve(l); },
          fail: e => { close(); reject(e); },
        });
      })),
    stop: vi.fn(() => { open?.resolve(open.last); open = null; return Promise.resolve(); }),
  };
  return { engine, calls, client: engine as unknown as EngineClient };
}
const tick = () => new Promise<void>(r => setTimeout(r, 0));

function recorder() {
  const seen: string[] = [];
  const name = (fen: string) => (fen === START ? 'start' : fen === E4 ? 'e4' : fen === E4_E5 ? 'e5' : 'x');
  return { seen, on: (a: PositionAnalysis, done: boolean) => { seen.push(`${name(a.fen)}@${a.depth}${done ? '!' : ''}`); } };
}

async function runAll(f: ReturnType<typeof fake>, from = 0): Promise<void> {
  for (let i = from; ; i++) { await tick(); if (!f.calls[i]) return; f.calls[i].finish(); }
}

test('all positions at depth 12 first, then all at 16; both depths stay cached', async () => {
  const f = fake(); const a = createAnalyst(f.client); const r = recorder();
  const p = a.focus([E4, START], r.on);
  await runAll(f);
  expect(await p).toBe(true);
  expect(f.calls.map(c => [c.fen, c.depth])).toEqual([[E4, 12], [START, 12], [E4, 16], [START, 16]]);
  expect(r.seen).toEqual(['e4@12!', 'start@12!', 'e4@16!', 'start@16!']);
  for (const fen of [E4, START]) {
    expect(a.cached(fen, 12)!.depth).toBe(12);
    expect(a.cached(fen, 16)!.depth).toBe(16);
    expect(a.cached(fen)!.depth).toBe(16);
  }
  expect(a.cached(START, 14)).toBeNull();
  expect(a.cached(E4_E5)).toBeNull();
});

test('interim updates only for the first position, complete sets, never shallower than known', async () => {
  const f = fake(); const a = createAnalyst(f.client); const r = recorder();
  const p = a.focus([E4, START], r.on);
  await tick();
  f.calls[0].update(lines(8, 8, 8));
  f.calls[0].update(lines(9, 8, 8)); // gemischte Tiefen
  f.calls[0].finish(); await tick();
  f.calls[1].update(lines(8, 8, 8)); // zweite Stellung: still
  f.calls[1].finish(); await tick();
  f.calls[2].update(lines(5, 5, 5)); // flacher als das Bekannte
  f.calls[2].update(lines(14, 14, 14));
  f.calls[2].finish(); await tick();
  f.calls[3].finish();
  expect(await p).toBe(true);
  expect(r.seen).toEqual(['e4@8', 'e4@12!', 'start@12!', 'e4@14', 'e4@16!', 'start@16!']);
});

test('cached results are reported at once, only the rest is calculated', async () => {
  const f = fake(); const a = createAnalyst(f.client);
  const p = a.focus([START], () => {});
  await runAll(f); await p;
  const r = recorder();
  const q = a.focus([E4, START], r.on);
  expect(r.seen).toEqual(['start@12!', 'start@16!']);
  await runAll(f, 2);
  expect(await q).toBe(true);
  expect(f.calls.slice(2).map(c => [c.fen, c.depth])).toEqual([[E4, 12], [E4, 16]]);
});

test('a fully cached focus replaces running work and stops the engine', async () => {
  const f = fake(); const a = createAnalyst(f.client);
  const p = a.focus([START], () => {});
  await runAll(f); await p;
  const r = recorder();
  const old = a.focus([E4], r.on);
  await tick();
  f.calls[2].update(lines(6, 6, 6));
  expect(await a.focus([START], () => {})).toBe(true);
  expect(await old).toBe(false);
  expect(f.engine.stop).toHaveBeenCalledTimes(1);
  await tick();
  expect(a.cached(E4)).toBeNull();
  expect(r.seen).toEqual(['e4@6']);
});

test('rapid focus calls: old ones resolve false and stay silent, only the last runs', async () => {
  const f = fake(); const a = createAnalyst(f.client);
  const r1 = recorder(), r2 = recorder(), r3 = recorder();
  const p1 = a.focus([START], r1.on);
  await tick();
  const p2 = a.focus([E4], r2.on);
  const p3 = a.focus([E4_E5], r3.on);
  expect(await p1).toBe(false);
  expect(await p2).toBe(false);
  await tick();
  f.calls[0].update(lines(12, 12, 12));
  await runAll(f, f.calls.length - 1);
  expect(await p3).toBe(true);
  expect([r1.seen, r2.seen]).toEqual([[], []]);
  expect(r3.seen).toEqual(['e5@12!', 'e5@16!']);
  expect(f.calls.map(c => c.fen)).toEqual([START, E4_E5, E4_E5]);
  expect(a.cached(START)).toBeNull();
});

test('stop resolves the focus with false and caches nothing unfinished', async () => {
  const f = fake(); const a = createAnalyst(f.client); const r = recorder();
  const p = a.focus([START], r.on);
  await tick();
  f.calls[0].update(lines(11, 11, 11));
  await a.stop();
  expect(await p).toBe(false);
  await tick();
  expect(a.cached(START)).toBeNull();
  expect(r.seen).toEqual(['start@11']);
  // Ohne eigene Arbeit bleibt eine fremde Suche auf derselben Engine unberührt.
  await a.stop();
  expect(f.engine.stop).toHaveBeenCalledTimes(1);
});

test('someone else stops or takes over the engine: false, nothing cached', async () => {
  const f = fake(); const a = createAnalyst(f.client);
  const p = a.focus([START], () => {});
  await tick();
  f.calls[0].update(lines(12, 11, 11));
  await f.engine.stop();
  expect(await p).toBe(false);
  const q = a.focus([START], () => {});
  await tick();
  void f.engine.analyze(E4, 5, () => {});
  expect(await q).toBe(false);
  expect(a.cached(START)).toBeNull();
});

test('mate and stalemate need no engine', async () => {
  const f = fake(); const a = createAnalyst(f.client);
  const got: Array<[number, number, boolean]> = [];
  expect(await a.focus([MATED, STALEMATE], (x, done) => got.push([x.lines.length, x.depth, done]))).toBe(true);
  expect(got).toEqual([[0, 12, true], [0, 12, true], [0, 16, true], [0, 16, true]]);
  expect(f.engine.analyze).not.toHaveBeenCalled();
  expect(a.cached(MATED, 12)!.lines).toEqual([]);
  expect(a.cached(MATED, 16)!.lines).toEqual([]);
  expect(await a.focus([], () => {})).toBe(true);
});

test('engine failure rejects, dispose resolves false', async () => {
  const f = fake(); const a = createAnalyst(f.client);
  const p = a.focus([START], () => {});
  await tick();
  f.calls[0].fail(new Error('KI nicht verfügbar'));
  await expect(p).rejects.toThrow('KI nicht verfügbar');

  f.engine.init.mockRejectedValue(new Error('Engine beendet'));
  await expect(a.focus([START], () => {})).rejects.toThrow('Engine beendet');
  f.engine.isDisposed = true;
  expect(await a.focus([START], () => {})).toBe(false);
});

test('cache is bounded and drops the position unused for longest', async () => {
  const f = fake(); const a = createAnalyst(f.client, [1]);
  f.engine.analyze.mockImplementation((_fen, depth) => Promise.resolve(lines(depth)));
  const fen = (n: number) => `7k/8/8/8/8/8/8/K5R1 w - - 0 ${n}`;
  for (let n = 1; n <= 300; n++) await a.focus([fen(n)], () => {});
  expect(a.cached(fen(1))).not.toBeNull(); // frisch benutzt
  await a.focus([fen(301)], () => {});
  expect(a.cached(fen(1))).not.toBeNull();
  expect(a.cached(fen(2))).toBeNull();
  expect(a.cached(fen(301))).not.toBeNull();
});

test('real engine: quick stepping, forced moves and mates reach full depth', async () => {
  const c = new EngineClient(nodeTransport());
  const a = createAnalyst(c, [6, 9]);
  const old = [a.focus([START], () => {}), a.focus([E4, START], () => {})];
  const last = a.focus([E4_E5, E4], () => {});
  expect(await Promise.all(old)).toEqual([false, false]);
  expect(await last).toBe(true);
  expect(a.cached(START)).toBeNull();
  for (const fen of [E4_E5, E4]) for (const d of [6, 9]) {
    expect(a.cached(fen, d)!.lines.map(l => l.depth)).toEqual([d, d, d]);
  }
  const special = [
    '6k1/5ppp/8/8/8/8/8/R6K w - - 0 1', // Matt in 1
    '7k/8/8/8/8/8/6q1/7K w - - 0 1', // nur ein Zug
    '8/8/8/8/8/5k2/8/4q2K w - - 0 1', // wird matt
    '8/8/8/8/8/5k2/8/7K w - - 0 1', // tote Stellung
    '7k/8/8/8/8/8/8/K5R1 w - - 100 90', // 50-Züge-Regel
  ];
  expect(await a.focus(special, () => {})).toBe(true);
  c.dispose();
  expect(await a.focus([START], () => {})).toBe(false);
}, 30_000);
