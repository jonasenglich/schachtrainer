// @vitest-environment node
import { test, expect, vi } from 'vitest';
import { Chess } from 'chess.js';
import { EngineClient, type EngineTransport } from '../../src/engine/engineClient';
import { nodeTransport } from './nodeEngine';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
const AFTER_E4_E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';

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

/** Skript-Engine: merkt sich alle Befehle, Antworten kommen von Hand über `emit`. */
function scripted() {
  const sent: string[] = [];
  const io = { emit: (_line: string): void => {} };
  const transport: EngineTransport = { post: c => sent.push(c), onLine: cb => { io.emit = cb; }, terminate() {} };
  const flush = () => new Promise<void>(r => setTimeout(r, 0));
  return { client: new EngineClient(transport), sent, emit: (l: string) => io.emit(l), flush };
}

test('search sends options and limits; the next analysis restores the defaults', async () => {
  const { client, sent, emit, flush } = scripted();
  const weak = client.search(START, { depth: 4, movetime: 200, multiPv: 256, elo: 1500 });
  expect(sent).toEqual([
    'setoption name MultiPV value 256',
    'setoption name UCI_LimitStrength value true',
    'setoption name UCI_Elo value 1500',
    `position fen ${START}`,
    'go depth 4 movetime 200',
  ]);
  emit('info depth 4 multipv 1 score cp 30 pv e2e4');
  emit('bestmove g1f3');
  expect(await weak).toEqual({
    best: 'g1f3', stopped: false,
    lines: [{ multipv: 1, depth: 4, score: { kind: 'cp', value: 30 }, pv: ['e2e4'] }],
  });
  await flush();
  sent.length = 0;
  void client.analyze(AFTER_E4, 12, () => {});
  expect(sent).toEqual([
    'setoption name MultiPV value 3',
    'setoption name UCI_LimitStrength value false',
    `position fen ${AFTER_E4}`,
    'go depth 12',
  ]);
});

test('options wait for bestmove and are restored after a superseded search', async () => {
  const { client, sent, emit, flush } = scripted();
  void client.analyze(START, 20, () => {});
  const weak = client.search(AFTER_E4, { depth: 5, skillLevel: 3 });
  // Solange die alte Suche läuft, geht nur `stop` raus.
  expect(sent).toEqual([`position fen ${START}`, 'go depth 20', 'stop']);
  emit('bestmove e2e4');
  await flush();
  expect(sent.slice(3)).toEqual(['setoption name Skill Level value 3', `position fen ${AFTER_E4}`, 'go depth 5']);

  sent.length = 0;
  void client.analyze(START, 12, () => {});
  expect(await weak).toBeNull();
  expect(sent).toEqual(['stop']);
  emit('bestmove e7e5');
  await flush();
  expect(sent.slice(1)).toEqual(['setoption name Skill Level value 20', `position fen ${START}`, 'go depth 12']);
});

test('a waiting search that never starts leaves no options behind', async () => {
  const { client, sent, emit, flush } = scripted();
  void client.analyze(START, 20, () => {});
  const weak = client.search(AFTER_E4, { depth: 5, elo: 1400, multiPv: 1 });
  void client.analyze(AFTER_E4_E5, 12, () => {});
  expect(await weak).toBeNull();
  emit('bestmove e2e4');
  await flush();
  expect(sent.slice(3)).toEqual([`position fen ${AFTER_E4_E5}`, 'go depth 12']);
});

test('search reports a stop and refuses to run without a limit', async () => {
  const { client, sent, emit } = scripted();
  await expect(client.search(START, {})).rejects.toThrow();
  expect(sent).toEqual([]);
  const p = client.search(START, { movetime: 500 });
  void client.stop();
  emit('info depth 3 multipv 1 score cp 30 pv e2e4');
  emit('bestmove e2e4');
  expect(await p).toMatchObject({ best: 'e2e4', stopped: true });
});

test('real engine: weak search, then a normal analysis with three lines', async () => {
  const c = new EngineClient(nodeTransport()); await c.init();
  const all = await c.search(START, { depth: 3, multiPv: 256 });
  expect(all!.lines.length).toBe(20);
  const t = Date.now();
  const timed = await c.search(START, { movetime: 100, elo: 1400 });
  expect(Date.now() - t).toBeLessThan(2000);
  expect(new Chess(START).move(uciToMoveObj(timed!.best!))).toBeTruthy();
  const lines = await c.analyze(START, 8, () => {});
  expect(lines!.map(l => l.depth)).toEqual([8, 8, 8]);
  expect(c.isDisposed).toBe(false);
  c.dispose();
  expect(c.isDisposed).toBe(true);
}, T);
