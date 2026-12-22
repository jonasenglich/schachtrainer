import { Chess } from 'chess.js';
import { analysisScreen } from '../../src/ui/analysisScreen';
import type { AnalysisParams } from '../../src/ui/analysisPosition';
import { START_FEN } from '../../src/core/fen';
import type { EngineClient, EngineLine } from '../../src/engine/engineClient';
import { explainMove, suggestMove } from '../../src/explain/explain';
import type { Category, Explanation, PositionAnalysis } from '../../src/explain/types';
import { loadBook, type OpeningBook } from '../../src/openings/book';
import type { Opening } from '../../src/openings/types';
import { saveSettings, loadSettings } from '../../src/settings';

vi.mock('../../src/engine/analyst', () => ({
  createAnalyst: (engine: { analyst: unknown }) => engine.analyst,
}));
vi.mock('../../src/explain/explain', () => ({ explainMove: vi.fn(), suggestMove: vi.fn() }));
vi.mock('../../src/openings/book', () => ({
  loadBook: vi.fn(), displayName: (o: { name: string }) => `${o.name} (de)`,
}));

interface Focus {
  fens: string[];
  /** Zwischenstand (nur für fens[0]). */
  interim: (lines: EngineLine[], fen?: string) => void;
  /** Fertiges Ergebnis: in den Zwischenspeicher und melden. */
  done: (fen: string, depth: number, lines: EngineLine[]) => void;
  resolve: (all: boolean) => void;
  reject: (e: Error) => void;
}

/** Falsche Engine samt falschem Analysten; Meldungen kommen auch nach einer Ablösung noch an. */
function fakeEngine(init: 'ok' | 'fail' | 'pending' = 'ok') {
  const calls: Focus[] = [];
  const cache = new Map<string, PositionAnalysis>();
  let resolveInit: () => void = () => {};
  const initPromise =
    init === 'ok' ? Promise.resolve()
      : init === 'fail' ? Promise.reject(new Error('KI nicht verfügbar'))
        : new Promise<void>((res) => { resolveInit = res; });
  initPromise.catch(() => {}); // keine „unhandled rejection“ im Test
  const analyst = {
    cached: (fen: string, depth?: number) =>
      depth ? cache.get(`${fen}|${depth}`) ?? null : cache.get(`${fen}|16`) ?? cache.get(`${fen}|12`) ?? null,
    focus: vi.fn((fens: string[], onUpdate: (a: PositionAnalysis, done: boolean) => void) =>
      new Promise<boolean>((resolve, reject) => {
        calls.push({
          fens, resolve, reject,
          interim: (lines, fen = fens[0]) => onUpdate({ fen, depth: lines[0].depth, lines }, false),
          done: (fen, depth, lines) => {
            const a = { fen, depth, lines };
            cache.set(`${fen}|${depth}`, a);
            onUpdate(a, true);
          },
        });
      })),
    stop: vi.fn(() => Promise.resolve()),
  };
  const engine = { init: vi.fn(() => initPromise), dispose: vi.fn(), analyst };
  return {
    engine, analyst, calls,
    last: () => calls.at(-1)!,
    resolveInit: () => resolveInit(),
    create: () => engine as unknown as EngineClient,
  };
}

const sync = (cb: () => void) => cb();
const flush = () => new Promise((r) => setTimeout(r, 0));

function setup(fake = fakeEngine(), params?: AnalysisParams) {
  document.body.replaceChildren();
  const root = document.createElement('div');
  document.body.append(root);
  const s = analysisScreen(() => {}, params, fake.create, sync);
  s.mount(root);
  return { root, s, fake };
}

const explanation = (category: Category = 'good', over: Partial<Explanation> = {}): Explanation => ({
  verdict: { category, special: null, loss: 0, winBefore: 50, winAfter: 50 },
  title: category === 'blunder' ? 'Patzer' : 'Guter Zug',
  short: 'Kurze Begründung.', why: ['Kurze Begründung.'], refutation: null, better: null,
  glossary: [], threat: null, squares: [], ...over,
});
const emptyBook: OpeningBook = {
  all: [], search: () => [], byId: () => null, nameOf: () => null,
  isTheory: () => false, continuations: () => [], family: () => [],
};
/** „Mehr“ öffnen: Dort stehen die KI-Linien. */
const openMore = (root: HTMLElement) => q(root, '[data-action="explain-more"]').click();
const panelText = (root: HTMLElement) => q(root, '.explain').textContent;

const q = (root: HTMLElement, sel: string) => root.querySelector<HTMLElement>(sel)!;
function type(root: HTMLElement, text: string) {
  const input = root.querySelector<HTMLInputElement>('input[data-testid="move-input"]')!;
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  q(root, '[data-action="play-input"]').click();
}
const tap = (root: HTMLElement, sq: string) =>
  q(root, `[data-square="${sq}"]`).dispatchEvent(new Event('pointerup', { bubbles: true }));
const fenAfter = (...moves: string[]) => {
  const c = new Chess();
  for (const m of moves) c.move(m);
  return c.fen();
};
const line = (multipv: number, cp: number, pv: string[]): EngineLine =>
  ({ multipv, depth: 12, score: { kind: 'cp', value: cp }, pv });

beforeEach(() => {
  localStorage.clear();
  vi.mocked(explainMove).mockReset().mockReturnValue(null);
  vi.mocked(suggestMove).mockReset().mockReturnValue(null);
  vi.mocked(loadBook).mockReset().mockResolvedValue(emptyBook);
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('analysisScreen', () => {
  test('shows engine lines in German notation', async () => {
    const { root, fake } = setup();
    await flush();
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0].fens[0]).toBe(START_FEN);
    fake.calls[0].interim([line(1, 30, ['e2e4', 'e7e5'])]);
    openMore(root);
    expect(q(root, '[data-testid="pv-1"]').textContent).toContain('1. E4 E5');
    expect(q(root, '[data-testid="pv-1"]').textContent).toContain('+0,3');
    expect(q(root, '[data-testid="best-reply"]').textContent).toContain('E4');
    expect(root.textContent).toContain('Tiefe 12');
    expect(root.querySelector('svg.arrows .arrow.best')).not.toBeNull();
  });

  test('typed move plays and shows best reply', async () => {
    const { root, fake } = setup();
    await flush();
    type(root, 'e4');
    expect(q(root, '.moves').textContent).toContain('E4');
    expect(fake.last().fens[0]).toBe(fenAfter('e4'));
    expect(root.querySelector<HTMLInputElement>('[data-testid="move-input"]')!.value).toBe('');
    expect(q(root, '[data-square="e4"]').classList.contains('hl-lastmove')).toBe(true);
    // Schwarz am Zug: Bewertung wird auf Sicht Weiß gedreht
    fake.last().interim([line(1, -25, ['c7c5'])]);
    openMore(root);
    expect(q(root, '[data-testid="pv-1"]').textContent).toContain('+0,3');
    expect(q(root, '[data-testid="best-reply"]').textContent).toContain('C5');
  });

  test('invalid input shows error and keeps position', async () => {
    const { root, fake } = setup();
    await flush();
    type(root, 'Xyz');
    expect(q(root, '[data-testid="input-error"]').textContent).toContain('Zug nicht möglich');
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0].fens[0]).toBe(START_FEN);
    expect(q(root, '.moves').textContent).toBe('');
  });

  test('side line and back to mainline', async () => {
    const { root } = setup();
    await flush();
    type(root, 'e4');
    type(root, 'e5');
    q(root, '[data-action="back"]').click();
    type(root, 'c5');
    expect(root.textContent).toContain('Nebenvariante');
    expect(root.textContent).toContain('Auch möglich');
    q(root, '[data-action="to-mainline"]').click();
    expect(q(root, '.moves .current').textContent).toContain('E4');
    expect(root.textContent).not.toContain('Nebenvariante');
  });

  test('stale engine lines are ignored', async () => {
    const { root, fake } = setup();
    await flush();
    type(root, 'e4');
    openMore(root);
    fake.calls[0].interim([line(1, 30, ['e2e4', 'e7e5'])]);
    expect(root.querySelectorAll('.pv-line')).toHaveLength(0);
    fake.calls[0].done(START_FEN, 12, [line(1, 30, ['e2e4', 'e7e5'])]);
    fake.calls[0].resolve(true);
    await flush();
    expect(root.querySelectorAll('.pv-line')).toHaveLength(0);
    expect(root.querySelector('svg.arrows')).toBeNull();
  });

  test('shows checkmate text', async () => {
    const mate = fenAfter('f3', 'e5', 'g4', 'Qh4#');
    const { root, fake } = setup(fakeEngine(), { fen: mate });
    await flush();
    expect(root.textContent).toContain('Schachmatt – Schwarz gewinnt');
    expect(root.querySelectorAll('.pv-line')).toHaveLength(0);
    expect(fake.analyst.focus).not.toHaveBeenCalled();
  });

  test('engine failure keeps board usable', async () => {
    const { root, fake } = setup(fakeEngine('fail'));
    await flush();
    expect(root.textContent).toContain('KI nicht verfügbar');
    expect(fake.engine.dispose).toHaveBeenCalled();
    type(root, 'e4');
    expect(q(root, '.moves').textContent).toContain('E4');
    expect(fake.analyst.focus).not.toHaveBeenCalled();
  });

  test('unmount disposes engine', async () => {
    const { s, fake } = setup();
    await flush();
    s.unmount();
    expect(fake.engine.dispose).toHaveBeenCalled();
  });

  test('move before init resolves is analyzed once after init', async () => {
    const fake = fakeEngine('pending');
    const { root } = setup(fake);
    expect(root.textContent).toContain('KI startet');
    type(root, 'e4');
    await flush();
    expect(fake.analyst.focus).not.toHaveBeenCalled();
    fake.resolveInit();
    await flush();
    expect(fake.analyst.focus).toHaveBeenCalledTimes(1);
    expect(fake.calls[0].fens[0]).toBe(fenAfter('e4'));
  });

  test('unmount removes an open promotion dialog', async () => {
    const { root, s } = setup(fakeEngine(), { fen: '8/4P3/8/8/8/p7/k7/4K3 w - - 0 1' });
    await flush();
    tap(root, 'e7');
    tap(root, 'e8');
    expect(document.querySelector('.promotion-overlay')).not.toBeNull();
    s.unmount();
    expect(document.querySelector('.promotion-overlay')).toBeNull();
  });

  test('ambiguous input offers options, tapping one plays it', async () => {
    const { root, fake } = setup(fakeEngine(), { fen: '8/4P3/8/8/8/p7/k7/4K3 w - - 0 1' });
    await flush();
    type(root, 'e8');
    const options = root.querySelectorAll<HTMLElement>('[data-testid="input-option"]');
    expect(options.length).toBe(4);
    [...options].find((o) => o.textContent === 'E8=S')!.click();
    expect(q(root, '.moves').textContent).toContain('E8=S');
    expect(root.querySelector('[data-testid="input-option"]')).toBeNull();
    expect(fake.last().fens[0].startsWith('4N3/')).toBe(true);
  });

  test('tapping a line and KI-Zug play the first move', async () => {
    const { root, fake } = setup();
    await flush();
    fake.calls[0].interim([line(1, 30, ['e2e4', 'e7e5']), line(2, 20, ['d2d4'])]);
    openMore(root);
    q(root, '[data-testid="pv-2"]').click();
    expect(root.querySelector('[role="dialog"]')).toBeNull(); // Brett wieder frei
    expect(fake.last().fens[0]).toBe(fenAfter('d4'));
    fake.last().interim([line(1, -10, ['d7d5'])]);
    q(root, '[data-action="engine-move"]').click();
    expect(fake.last().fens[0]).toBe(fenAfter('d4', 'd5'));
  });

  test('FEN entry via menu, invalid FEN alerts', async () => {
    const { root, fake } = setup();
    await flush();
    type(root, 'e4');
    const fen = '4k3/8/8/8/8/8/8/4K2R w K - 0 1';
    vi.spyOn(window, 'prompt').mockReturnValueOnce(fen).mockReturnValueOnce('quatsch');
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    q(root, '[data-action="more"]').click();
    q(root, '[data-action="enter-fen"]').click();
    expect(fake.last().fens[0]).toBe(fen);
    expect(q(root, '.moves').textContent).toBe('');
    q(root, '[data-action="more"]').click();
    q(root, '[data-action="enter-fen"]').click();
    expect(alert).toHaveBeenCalledWith('Diese Stellung ist ungültig.');
    expect(fake.last().fens[0]).toBe(fen);
    q(root, '[data-action="more"]').click();
    q(root, '[data-action="new-start"]').click();
    expect(fake.last().fens[0]).toBe(START_FEN);
  });
  test('context row sits above the input row', () => {
    const { root } = setup();
    const ctx = q(root, '.context');
    const inputRow = q(root, '.input-row');
    expect(ctx.compareDocumentPosition(inputRow) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  test('keyboard closes after a typed move, stays open after invalid or ambiguous input', async () => {
    const { root } = setup(fakeEngine(), { fen: '8/4P3/8/8/8/p7/k7/4K3 w - - 0 1' });
    await flush();
    const input = root.querySelector<HTMLInputElement>('[data-testid="move-input"]')!;
    input.focus();
    type(root, 'Xyz');
    expect(document.activeElement).toBe(input);
    type(root, 'e8');
    expect(document.activeElement).toBe(input);
    q(root, '[data-testid="input-option"]').click();
    expect(document.activeElement).not.toBe(input);
    input.focus();
    type(root, 'Kb2');
    expect(q(root, '.moves').textContent).toContain('KB2');
    expect(document.activeElement).not.toBe(input);
  });

  test('a board move clears leftover input text', async () => {
    const { root } = setup();
    await flush();
    const input = root.querySelector<HTMLInputElement>('[data-testid="move-input"]')!;
    input.value = 'sf3';
    tap(root, 'e2');
    tap(root, 'e4');
    expect(q(root, '.moves').textContent).toContain('E4');
    expect(input.value).toBe('');
  });

  test('FEN with the side not to move in check is rejected', async () => {
    const { root, fake } = setup();
    await flush();
    vi.spyOn(window, 'prompt').mockReturnValueOnce('4k3/8/8/8/8/8/8/4R1K1 w - - 0 1');
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    q(root, '[data-action="more"]').click();
    q(root, '[data-action="enter-fen"]').click();
    expect(alert).toHaveBeenCalledWith('Diese Stellung ist ungültig.');
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0].fens[0]).toBe(START_FEN);
  });

  test('an illegal params.fen falls back to the start position', async () => {
    const { fake } = setup(fakeEngine(), { fen: '4k3/8/8/8/8/8/8/4R1K1 w - - 0 1' });
    await flush();
    expect(fake.calls[0].fens[0]).toBe(START_FEN);
  });
});

describe('analysisScreen: Erklärungen', () => {
  const e4 = fenAfter('e4');
  const start = [line(1, 30, ['e2e4', 'e7e5'])];
  const afterE4 = [line(1, -30, ['e7e5', 'g1f3']), line(2, -40, ['c7c5'])];

  test('explains the last move once both positions have the same depth, then refines', async () => {
    vi.mocked(explainMove).mockImplementation((i) => explanation('good', { short: `Tiefe ${i.before.depth}.` }));
    const { root, fake } = setup();
    await flush();
    expect(fake.last().fens).toEqual([START_FEN]);
    type(root, 'e4');
    expect(fake.last().fens).toEqual([e4, START_FEN]);
    expect(panelText(root)).toContain('KI rechnet');
    fake.last().done(e4, 12, afterE4);
    expect(explainMove).not.toHaveBeenCalled();
    expect(panelText(root)).toContain('KI rechnet');
    fake.last().done(START_FEN, 12, start);
    expect(q(root, '[data-testid="explain-text"]').textContent).toBe('Tiefe 12.');
    expect(q(root, '.explain-head').textContent).toContain('Guter Zug');
    expect(q(root, '.explain-head').textContent).toContain('E4');
    fake.last().done(e4, 16, afterE4);
    expect(q(root, '[data-testid="explain-text"]').textContent).toBe('Tiefe 12.');
    fake.last().done(START_FEN, 16, start);
    expect(q(root, '[data-testid="explain-text"]').textContent).toBe('Tiefe 16.');
    for (const [i] of vi.mocked(explainMove).mock.calls) expect(i.after!.depth).toBe(i.before.depth);
  });

  test('passes move, previous capture, history and level', async () => {
    saveSettings({ ...loadSettings(), explainLevel: 'stark' });
    const moves = ['e2e4', 'd7d5', 'e4d5', 'd8d5'];
    const { fake } = setup(fakeEngine(), { moves });
    await flush();
    const [cur, par] = fake.last().fens;
    fake.last().done(cur, 12, [line(1, 40, ['b1c3'])]);
    fake.last().done(par, 12, [line(1, -40, ['d8d5'])]);
    expect(vi.mocked(explainMove).mock.lastCall![0]).toMatchObject({
      fen: par, uci: 'd8d5', prev: { uci: 'e4d5', captured: 'p' },
      history: ['e2e4', 'd7d5', 'e4d5'], level: 'stark', theory: null,
    });
    const [before, prev, history, level] = vi.mocked(suggestMove).mock.lastCall!;
    expect(before.fen).toBe(cur);
    expect(prev).toEqual({ uci: 'd8d5', captured: 'p' });
    expect(history).toEqual(moves);
    expect(level).toBe('stark');
  });

  test('custom FEN has no history', async () => {
    const { root, fake } = setup(fakeEngine(), { fen: '4k3/8/8/8/8/8/8/4K2R w K - 0 1' });
    await flush();
    type(root, 'Kd2');
    const [cur, par] = fake.last().fens;
    fake.last().done(cur, 12, [line(1, -400, ['e8d8'])]);
    fake.last().done(par, 12, [line(1, 500, ['h1h7'])]);
    expect(vi.mocked(explainMove).mock.lastCall![0]).toMatchObject({ history: null, prev: null, theory: null });
  });

  test('start position shows the suggestion only', async () => {
    vi.mocked(suggestMove).mockReturnValue({ uci: 'e2e4', display: 'E4', why: ['Der Bauer besetzt das Zentrum.'] });
    const { root, fake } = setup();
    await flush();
    fake.last().done(START_FEN, 12, start);
    expect(q(root, '[data-testid="best-reply"]').textContent).toBe('Beste Antwort: E4 – Der Bauer besetzt das Zentrum.');
    expect(root.querySelector('.explain-badge')).toBeNull();
    expect(explainMove).not.toHaveBeenCalled();
    q(root, '[data-testid="best-reply"]').click();
    expect(q(root, '.moves .current').textContent).toContain('E4');
  });

  test('bad move: red threat arrow replaces the same green one', async () => {
    vi.mocked(explainMove).mockReturnValue(explanation('blunder', { threat: { from: 'e7', to: 'e5' } }));
    const { root, fake } = setup();
    await flush();
    type(root, 'e4');
    fake.last().done(e4, 12, afterE4);
    expect(root.querySelector('.arrow.best')).not.toBeNull();
    fake.last().done(START_FEN, 12, start);
    expect(root.querySelectorAll('.arrow.threat')).toHaveLength(1);
    expect(root.querySelector('.arrow.best')).toBeNull();
    expect(root.querySelectorAll('.arrow.alt')).toHaveLength(1);
  });

  test('tapping the better move replaces the played one as a side line', async () => {
    vi.mocked(explainMove).mockReturnValue(explanation('blunder', { better: { uci: 'd2d4', display: 'D4', why: [] } }));
    const { root, fake } = setup();
    await flush();
    type(root, 'e4');
    fake.last().done(e4, 12, afterE4);
    fake.last().done(START_FEN, 12, start);
    openMore(root);
    q(root, '[data-action="play-better"]').click();
    expect(fake.last().fens).toEqual([fenAfter('d4'), START_FEN]);
    expect(q(root, '.moves .current').textContent).toContain('D4');
    expect(root.textContent).toContain('Nebenvariante');
  });

  test('final move is compared with null and the result stays visible', async () => {
    vi.mocked(explainMove).mockReturnValue(explanation('best', { title: 'Schachmatt!' }));
    const { root, fake } = setup(fakeEngine(), { moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'] });
    await flush();
    expect(fake.last().fens).toEqual([fenAfter('f3', 'e5', 'g4')]);
    fake.last().done(fake.last().fens[0], 12, [{ multipv: 1, depth: 12, score: { kind: 'mate', value: 1 }, pv: ['d8h4'] }]);
    expect(vi.mocked(explainMove).mock.lastCall![0].after).toBeNull();
    expect(panelText(root)).toContain('Schachmatt!');
    expect(panelText(root)).toContain('Schachmatt – Schwarz gewinnt');
    expect(root.querySelector('svg.arrows')).toBeNull();
    expect(root.querySelector('[data-testid="best-reply"]')).toBeNull();
  });

  test('theory name arrives when the book has loaded', async () => {
    let bookReady: (b: OpeningBook) => void = () => {};
    vi.mocked(loadBook).mockReturnValue(new Promise((r) => { bookReady = r; }));
    const { root, fake } = setup();
    await flush();
    type(root, 'e4');
    fake.last().done(e4, 12, afterE4);
    fake.last().done(START_FEN, 12, start);
    expect(vi.mocked(explainMove).mock.lastCall![0].theory).toBeNull();
    const o: Opening = { id: 'e2e4', eco: 'B00', name: "King's Pawn Game", moves: ['e2e4'] };
    bookReady({ ...emptyBook, isTheory: (h) => h.join(' ') === 'e2e4', nameOf: () => o });
    await flush();
    expect(vi.mocked(explainMove).mock.lastCall![0].theory).toBe("King's Pawn Game (de)");
  });

  test('a failing book or rule does not break the screen', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(loadBook).mockRejectedValue(new Error('offline'));
    vi.mocked(explainMove).mockImplementation(() => { throw new Error('Regel kaputt'); });
    const { root, fake } = setup();
    await flush();
    type(root, 'e4');
    fake.last().done(e4, 12, afterE4);
    fake.last().done(START_FEN, 12, start);
    fake.last().resolve(true);
    await flush();
    expect(panelText(root)).toContain('Weiß steht etwas besser');
    expect(q(root, '[data-testid="best-reply"]').textContent).toBe('Beste Antwort: E5');
  });

  test('going back shows the cached explanation at once', async () => {
    vi.mocked(explainMove).mockImplementation((i) => explanation('good', { short: `Zug ${i.uci}.` }));
    const { root, fake } = setup();
    await flush();
    type(root, 'e4');
    fake.last().done(e4, 12, afterE4);
    fake.last().done(START_FEN, 12, start);
    type(root, 'e5');
    expect(panelText(root)).not.toContain('Zug e2e4.');
    q(root, '[data-action="back"]').click();
    expect(panelText(root)).toContain('Zug e2e4.');
  });

  test('engine failure during analysis keeps finished explanations', async () => {
    vi.mocked(explainMove).mockReturnValue(explanation());
    const { root, fake } = setup();
    await flush();
    type(root, 'e4');
    fake.last().done(e4, 12, afterE4);
    fake.last().done(START_FEN, 12, start);
    fake.last().reject(new Error('Absturz'));
    await flush();
    expect(panelText(root)).toContain('Kurze Begründung.');
    expect(panelText(root)).toContain('KI nicht verfügbar');
    expect(fake.engine.dispose).toHaveBeenCalled();
    type(root, 'e5');
    expect(q(root, '.moves .current').textContent).toContain('E5');
  });

  test('params.moves builds the line up to the first illegal move and jumps to its end', async () => {
    const { root, fake } = setup(fakeEngine(), { moves: ['e2e4', 'e7e5', 'e4e5', 'g1f3'] });
    await flush();
    expect(fake.last().fens).toEqual([fenAfter('e4', 'e5'), e4]);
    expect(root.querySelectorAll('.mv')).toHaveLength(2);
    expect(q(root, '.moves .current').textContent).toContain('E5');
  });

  test('explanation field sits directly below the board, KI-Linien only in the sheet', async () => {
    const { root } = setup();
    expect(q(root, '.board-holder').nextElementSibling).toBe(q(root, '.explain'));
    expect(root.querySelector('.lines')).toBeNull();
    openMore(root);
    expect(q(root, '[role="dialog"]').textContent).toContain('KI-Linien');
  });
});

describe('analysisScreen: Aufruf aus anderen Bildschirmen', () => {
  const firstSquare = (root: HTMLElement) => root.querySelector('.sq')!.getAttribute('data-square');

  test('orientation comes from the params, else from the settings', () => {
    saveSettings({ ...loadSettings(), orientation: 'black' });
    expect(firstSquare(setup().root)).toBe('h1');
    expect(firstSquare(setup(fakeEngine(), { orientation: 'white' }).root)).toBe('a8');
  });

  test('startAt "start" loads the line but opens the start position', async () => {
    const { root, fake } = setup(fakeEngine(), { moves: ['e2e4', 'e7e5'], startAt: 'start' });
    await flush();
    expect(fake.last().fens).toEqual([START_FEN]);
    expect(root.querySelectorAll('.mv')).toHaveLength(2);
    expect(root.querySelector('.mv.current')).toBeNull();
    q(root, '[data-action="forward"]').click();
    expect(q(root, '.moves .current').textContent).toContain('E4');
    q(root, '[data-action="forward"]').click();
    expect(q(root, '.moves .current').textContent).toContain('E5');
  });
});

describe('analysisScreen: Remis durch den Partieverlauf', () => {
  const shuffle = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
  const repetition = ['e2e4', 'e7e5', ...shuffle, ...shuffle];

  test('third occurrence: draw text, no verdict, no best answer', async () => {
    const { root, fake } = setup(fakeEngine(), { moves: repetition });
    await flush();
    expect(panelText(root)).toContain('Remis – dritte Wiederholung');
    expect(q(root, '[data-testid="eval"]').textContent).toBe('½–½');
    expect(fake.analyst.focus).not.toHaveBeenCalled();
    expect(explainMove).not.toHaveBeenCalled();
    expect(suggestMove).not.toHaveBeenCalled();
    expect(root.querySelector('[data-testid="best-reply"]')).toBeNull();
    expect(q(root, '[data-action="engine-move"]')).toHaveProperty('disabled', true);
  });

  test('no verdict even when both positions are already analysed', async () => {
    vi.mocked(explainMove).mockReturnValue(explanation());
    const { root, fake } = setup(fakeEngine(), { moves: repetition });
    await flush();
    q(root, '[data-action="back"]').click();
    const [cur, par] = fake.last().fens;
    fake.last().done(cur, 12, [line(1, 0, ['f6g8'])]);
    fake.last().done(par, 12, [line(1, 0, ['f3g1'])]);
    expect(panelText(root)).toContain('Guter Zug'); // zweites Vorkommen: normale Erklärung
    q(root, '[data-action="forward"]').click();
    expect(root.querySelector('.explain-badge')).toBeNull();
    expect(panelText(root)).toContain('Remis – dritte Wiederholung');
  });

  test('trying a move after the draw is analysed as usual', async () => {
    const { root, fake } = setup(fakeEngine(), { moves: repetition });
    await flush();
    type(root, 'd4');
    expect(panelText(root)).not.toContain('Remis');
    expect(fake.last().fens).toHaveLength(2);
  });

  test('a side line only counts its own moves', async () => {
    const { root } = setup(fakeEngine(), { moves: repetition });
    await flush();
    q(root, '[data-action="back"]').click();
    type(root, 'Sd5');
    expect(panelText(root)).not.toContain('Remis');
  });

  test('50-move rule: draw text, no verdict; mate on that move still wins', async () => {
    const { root, fake } = setup(fakeEngine(), { fen: '4k3/8/8/8/8/8/8/R3K3 w - - 99 80' });
    await flush();
    type(root, 'Kd2');
    expect(panelText(root)).toContain('Remis – 50-Züge-Regel');
    expect(fake.analyst.focus).toHaveBeenCalledTimes(1); // nur die Ausgangsstellung
    const mate = setup(fakeEngine(), { fen: '4k3/8/4K3/8/8/8/8/R7 w - - 99 80' });
    await flush();
    type(mate.root, 'Ta8');
    expect(panelText(mate.root)).toContain('Schachmatt – Weiß gewinnt');
  });
});

describe('analysisScreen: KI neu starten', () => {
  const restartButton = (root: HTMLElement) => q(root, '[data-action="restart-engine"]') as HTMLButtonElement;
  /** Erste Engine nach Wunsch, danach immer die zweite. */
  function twoEngines(first: ReturnType<typeof fakeEngine>) {
    const second = fakeEngine();
    let n = 0;
    return { second, fake: { ...first, create: () => (n++ === 0 ? first : second).create() } };
  }

  test('restart after a failed start keeps the tree and analyses the current position', async () => {
    const { second, fake } = twoEngines(fakeEngine('fail'));
    const { root } = setup(fake);
    expect(restartButton(root).hidden).toBe(true);
    await flush();
    expect(restartButton(root).hidden).toBe(false);
    type(root, 'e4');
    type(root, 'e5');
    restartButton(root).click();
    expect(panelText(root)).toContain('KI startet');
    expect(restartButton(root).hidden).toBe(true);
    await flush();
    expect(second.last().fens).toEqual([fenAfter('e4', 'e5'), fenAfter('e4')]);
    expect(root.querySelectorAll('.mv')).toHaveLength(2);
  });

  test('a late error of the old engine does not hit the new one', async () => {
    const { second, fake } = twoEngines(fakeEngine());
    const { root } = setup(fake);
    await flush();
    type(root, 'e4');
    fake.calls[1].reject(new Error('Absturz'));
    await flush();
    restartButton(root).click();
    await flush();
    fake.calls[0].reject(new Error('Absturz'));
    await flush();
    expect(second.engine.dispose).not.toHaveBeenCalled();
    expect(panelText(root)).not.toContain('KI nicht verfügbar');
  });

  test('a restart that fails again can be repeated', async () => {
    const { root } = setup(fakeEngine('fail'));
    await flush();
    restartButton(root).click();
    await flush();
    expect(panelText(root)).toContain('KI nicht verfügbar');
    expect(restartButton(root).hidden).toBe(false);
  });
});
