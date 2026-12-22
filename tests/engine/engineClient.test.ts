// @vitest-environment node
import { test, expect, vi } from 'vitest';
import { Chess } from 'chess.js';
import { EngineClient, type EngineTransport } from '../../src/engine/engineClient';

// Das Projekt hat keine @types/node; createRequire deshalb hier lokal typisiert.
type NodeRequire = ((id: string) => unknown) & { cache: Record<string, unknown> };
const { createRequire } = (await import(/* @vite-ignore */ 'node:module' as string)) as {
  createRequire(url: string): NodeRequire;
};
const requireNode = createRequire(import.meta.url);

type NodeStockfish = { processCommand(cmd: string): void; terminate(): void };
type StockfishFactory = ((variant: string, onLine: (line: string) => void) => NodeStockfish) & {
  findEngine(variant: string): string;
};
const stockfish = requireNode('stockfish') as StockfishFactory;
const ENGINE_FILE = stockfish.findEngine('lite-single');

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
const AFTER_E4_E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';

/**
 * Echter Stockfish (lite-single) in Node hinter dem EngineTransport.
 * Eigenheiten der Node-Schnittstelle:
 * - Das Engine-Modul ist ein Singleton und überschreibt beim ersten Start sein `module.exports`;
 *   für eine frische Engine pro Test wird es deshalb aus dem require-Cache genommen.
 * - `quit` ruft `process.exit()` auf und wird hier nicht weitergereicht; `terminate` schickt
 *   stattdessen `stop`, damit keine verwaiste Suche weiterrechnet.
 */
function nodeTransport(): EngineTransport {
  delete requireNode.cache[ENGINE_FILE];
  let listener: (line: string) => void = () => {};
  let alive = true;
  const sf = stockfish('lite-single', line => { if (alive) listener(line); });
  return {
    post: cmd => { if (alive && cmd !== 'quit') sf.processCommand(cmd); },
    onLine: cb => { listener = cb; },
    terminate: () => {
      if (!alive) return;
      sf.processCommand('stop');
      alive = false;
      sf.terminate();
    },
  };
}

function uciToMoveObj(uci: string): { from: string; to: string; promotion?: string } {
  const m: { from: string; to: string; promotion?: string } = { from: uci.slice(0, 2), to: uci.slice(2, 4) };
  if (uci.length > 4) m.promotion = uci[4];
  return m;
}

const T = 30_000;

test('init and analyze start position', async () => {
  const c = new EngineClient(nodeTransport()); await c.init();
  const updates: number[] = [];
  const lines = await c.analyze(START, 10, ls => updates.push(ls.length));
  expect(lines!.length).toBe(3);
  expect(lines!.map(l => l.multipv)).toEqual([1, 2, 3]);
  expect(updates.length).toBeGreaterThan(0);
  c.dispose();
}, T);

test('superseded analysis never reports again', async () => {
  const c = new EngineClient(nodeTransport()); await c.init();
  let oldCalls = 0, done = false;
  const first = c.analyze(START, 30, () => { if (done) oldCalls++; });
  const second = c.analyze(AFTER_E4, 8, () => {});
  done = true;
  expect(await first).toBeNull();
  const lines = await second;
  expect(new Chess(AFTER_E4).move(uciToMoveObj(lines![0].pv[0]))).toBeTruthy(); // legaler Zug von Schwarz
  expect(oldCalls).toBe(0);
  c.dispose();
}, T);

test('three rapid analyses: only the last reports, the first two resolve null', async () => {
  const c = new EngineClient(nodeTransport()); await c.init();
  let firstCalls = 0, secondCalls = 0, done = false;
  const thirdUpdates: string[][] = [];
  const first = c.analyze(START, 30, () => { if (done) firstCalls++; });
  const second = c.analyze(AFTER_E4, 30, () => { secondCalls++; });
  const third = c.analyze(AFTER_E4_E5, 8, ls => thirdUpdates.push(ls.map(l => l.pv[0])));
  done = true;
  expect(await first).toBeNull();
  expect(await second).toBeNull();
  const lines = await third;
  expect(lines!.length).toBe(3);
  // Jede Meldung der dritten Analyse muss ein legaler Weißzug nach 1.e4 e5 sein.
  for (const ls of [...thirdUpdates, lines!.map(l => l.pv[0])]) {
    for (const mv of ls) expect(new Chess(AFTER_E4_E5).move(uciToMoveObj(mv))).toBeTruthy();
  }
  expect(thirdUpdates.length).toBeGreaterThan(0);
  expect(firstCalls).toBe(0);
  expect(secondCalls).toBe(0);
  c.dispose();
}, T);

test('analysis after a superseded one starts cleanly (no stale lines)', async () => {
  const c = new EngineClient(nodeTransport()); await c.init();
  const first = c.analyze(START, 30, () => {});
  const second = c.analyze(AFTER_E4, 6, () => {});
  expect(await first).toBeNull();
  await second;
  const lines = await c.analyze(AFTER_E4_E5, 6, () => {});
  for (const l of lines!) expect(new Chess(AFTER_E4_E5).move(uciToMoveObj(l.pv[0]))).toBeTruthy();
  c.dispose();
}, T);

test('handles bestmove (none)', async () => {
  const c = new EngineClient(nodeTransport()); await c.init();
  const mated = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
  expect(await c.analyze(mated, 6, () => {})).toEqual([]);
  c.dispose();
}, T);

test('stop ends the running analysis with its current lines', async () => {
  const c = new EngineClient(nodeTransport()); await c.init();
  const p = c.analyze(START, 30, () => {});
  await c.stop();
  const lines = await p;
  expect(Array.isArray(lines)).toBe(true);
  await c.stop(); // nichts läuft: löst sofort auf
  c.dispose();
}, T);

test('dispose is safe twice and resolves a running analysis with null', async () => {
  const c = new EngineClient(nodeTransport()); await c.init();
  const p = c.analyze(START, 30, () => {});
  c.dispose();
  c.dispose();
  expect(await p).toBeNull();
  expect(await c.analyze(START, 5, () => {})).toBeNull();
}, T);

test('init times out with German error', async () => {
  vi.useFakeTimers();
  const silent: EngineTransport = { post() {}, onLine() {}, terminate() {} };
  const p = new EngineClient(silent).init();
  vi.advanceTimersByTime(15_000);
  await expect(p).rejects.toThrow('Engine antwortet nicht');
  vi.useRealTimers();
});

test('transport error rejects pending promises with German error', async () => {
  let fail: (e: Error) => void = () => {};
  const broken: EngineTransport = { post() {}, onLine() {}, terminate() {}, onError: cb => { fail = cb; } };
  const c = new EngineClient(broken);
  const i = c.init();
  const a = c.analyze(START, 5, () => {});
  fail(new Error('KI nicht verfügbar'));
  await expect(i).rejects.toThrow('KI nicht verfügbar');
  await expect(a).rejects.toThrow('KI nicht verfügbar');
  await expect(c.analyze(START, 5, () => {})).rejects.toThrow('KI nicht verfügbar');
});

test('trailing lines of a stopped search never reach the next one (scripted engine)', async () => {
  const sent: string[] = [];
  let emit: (line: string) => void = () => {};
  const fake: EngineTransport = { post: c => sent.push(c), onLine: cb => { emit = cb; }, terminate() {} };
  const c = new EngineClient(fake);
  const flush = () => new Promise<void>(r => setTimeout(r, 0));

  const aUpdates: string[] = [], bUpdates: string[] = [];
  const a = c.analyze(START, 20, ls => aUpdates.push(ls[0].pv[0]));
  emit('info depth 5 multipv 1 score cp 30 pv e2e4 e7e5');
  const b = c.analyze(AFTER_E4, 20, ls => bUpdates.push(ls[0].pv[0]));
  expect(sent).toEqual([`position fen ${START}`, 'go depth 20', 'stop']);
  expect(await a).toBeNull();

  // Nachzügler der ersten Suche: gehören A, nicht B.
  emit('info depth 6 multipv 1 score cp 31 pv d2d4 d7d5');
  emit('bestmove d2d4 ponder d7d5');
  await flush();
  expect(sent.slice(3)).toEqual([`position fen ${AFTER_E4}`, 'go depth 20']);
  expect(bUpdates).toEqual([]);

  emit('info depth 7 multipv 2 score cp -20 pv c7c5');
  emit('info depth 7 multipv 1 score cp -25 pv e7e5');
  emit('bestmove e7e5');
  expect(await b).toEqual([
    { multipv: 1, depth: 7, score: { kind: 'cp', value: -25 }, pv: ['e7e5'] },
    { multipv: 2, depth: 7, score: { kind: 'cp', value: -20 }, pv: ['c7c5'] },
  ]);
  expect(bUpdates).toEqual(['c7c5', 'e7e5']);
  expect(aUpdates).toEqual(['e2e4']);
});
