import { Chess } from 'chess.js';
import type { EngineClient } from '../../src/engine/engineClient';
import type { ExplainInput } from '../../src/explain/explain';
import type { PositionAnalysis } from '../../src/explain/types';
import type { Opening, OpeningText } from '../../src/openings/types';

type Update = (a: PositionAnalysis, done: boolean) => void;
interface Focus { fens: string[]; onUpdate: Update; resolve: (v: boolean) => void; reject: (e: Error) => void }

const m = vi.hoisted(() => ({
  loadBook: vi.fn(),
  text: null as unknown,
  explain: vi.fn(),
  focus: [] as unknown[],
  cache: new Map<string, unknown>(),
  panel: { message: '', move: '', destroyed: false, onPlay: undefined as undefined | ((u: string, k: string) => void) },
}));
vi.mock('../../src/openings/book', () => ({ loadBook: m.loadBook, displayName: (o: Opening) => `DE ${o.name}` }));
vi.mock('../../src/openings/texts/index', () => ({ OPENING_TEXTS: [], textFor: () => m.text }));
vi.mock('../../src/openings/progress', () => ({ learnedShare: () => 0, loadProgress: () => ({}) }));
vi.mock('../../src/explain/explain', () => ({ explainMove: m.explain, suggestMove: () => null }));
vi.mock('../../src/engine/analyst', () => ({
  createAnalyst: () => ({
    cached: (fen: string, depth?: number) => m.cache.get(`${fen}|${depth}`) ?? null,
    focus: (fens: string[], onUpdate: Update) =>
      new Promise<boolean>((resolve, reject) => { m.focus.push({ fens, onUpdate, resolve, reject }); }),
    stop: () => Promise.resolve(),
  }),
}));
vi.mock('../../src/ui/explainPanel', () => ({
  createExplainPanel: (o: { onPlay?: (u: string, k: string) => void }) => {
    m.panel.onPlay = o.onPlay;
    const el = document.createElement('div');
    return {
      el,
      setMessage: (t: string) => { m.panel.message = t; m.panel.move = ''; },
      setExplanation: (mv: string) => { m.panel.move = mv; m.panel.message = ''; },
      setSuggestion: () => {},
      destroy: () => { m.panel.destroyed = true; },
    };
  },
}));

import { openingLearnScreen } from '../../src/ui/openingLearnScreen';

const op = (eco: string, name: string, moves: string): Opening => ({ id: moves, eco, name, moves: moves.split(' ') });
const ITALIAN = op('C50', 'Italian Game', 'e2e4 e7e5 g1f3 b8c6 f1c4');
const GIUOCO = op('C50', 'Italian Game: Giuoco Piano', 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5');
const TWO = op('C55', 'Italian Game: Two Knights Defense', 'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6');
const ALL = [ITALIAN, GIUOCO, TWO];
const starts = (line: string[], h: string[]) => h.every((u, i) => line[i] === u);
const book = {
  all: ALL,
  search: () => [],
  byId: (id: string) => ALL.find((o) => o.id === id) ?? null,
  nameOf: (h: string[]) => ALL.filter((o) => starts(h, o.moves)).sort((a, b) => b.moves.length - a.moves.length)[0] ?? null,
  isTheory: (h: string[]) => ALL.some((o) => starts(o.moves, h)),
  continuations: (h: string[]) => {
    const n = new Map<string, number>();
    for (const o of ALL) if (o.moves.length > h.length && starts(o.moves, h)) n.set(o.moves[h.length], (n.get(o.moves[h.length]) ?? 0) + 1);
    return [...n].map(([uci, count]) => ({ uci, count }));
  },
  family: () => ALL,
};
const TEXT: OpeningText = {
  family: 'Italian Game', de: 'Italienische Partie', side: 'white',
  main: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3'],
  idea: 'Der Läufer zielt auf F7.', plansWhite: ['Weiß spielt D4.'], plansBlack: ['Schwarz spielt SF6.'],
  traps: [{ title: 'Schäfermatt', san: ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'], text: 'Die Dame setzt matt.' }],
};

const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
const q = (root: HTMLElement, sel: string) => root.querySelector<HTMLElement>(sel)!;
const act = (root: HTMLElement, a: string) => q(root, `[data-action="${a}"]`).click();
const focusCalls = () => m.focus as Focus[];
const fenAfter = (...san: string[]) => { const c = new Chess(); san.forEach((s) => c.move(s)); return c.fen(); };
const result = (fen: string, depth = 12): PositionAnalysis => {
  const a = { fen, depth, lines: [] };
  m.cache.set(`${fen}|${depth}`, a);
  return a;
};

async function setup(params: unknown = { id: ITALIAN.id }, init: 'ok' | 'fail' = 'ok') {
  const root = document.createElement('div');
  document.body.append(root);
  const go = vi.fn();
  const engine = {
    init: vi.fn(() => (init === 'ok' ? Promise.resolve() : Promise.reject(new Error('weg')))),
    dispose: vi.fn(),
  };
  const s = openingLearnScreen(go, params as { id: string }, () => engine as unknown as EngineClient);
  s.mount(root);
  await flush();
  return { root, go, s, engine };
}

beforeEach(() => {
  localStorage.clear();
  document.body.replaceChildren();
  m.loadBook.mockReset().mockResolvedValue(book);
  m.explain.mockReset().mockReturnValue({ title: 'Guter Zug', threat: null });
  m.focus.length = 0;
  m.cache.clear();
  m.text = TEXT;
  Object.assign(m.panel, { message: '', move: '', destroyed: false, onPlay: undefined });
});

describe('openingLearnScreen', () => {
  test('shows the text first, then the board', async () => {
    const { root } = await setup();
    for (const t of [TEXT.idea, TEXT.plansWhite[0], TEXT.plansBlack[0], 'Schäfermatt', 'DE Italian Game']) {
      expect(root.textContent).toContain(t);
    }
    expect(root.querySelector('.board')).toBeNull();
    act(root, 'to-board');
    expect(root.querySelector('.board')).not.toBeNull();
    act(root, 'to-text');
    expect(root.textContent).toContain(TEXT.idea);
  });

  test('without a text it starts at the board', async () => {
    m.text = null;
    const { root } = await setup();
    expect(root.querySelector('.board')).not.toBeNull();
    expect(root.querySelector('[data-action="to-text"]')).toBeNull();
  });

  test('steps through the line and explains moves with theory at equal depth', async () => {
    const { root } = await setup();
    act(root, 'to-board');
    act(root, 'forward');
    act(root, 'forward');
    act(root, 'forward');
    const pos = fenAfter('e4', 'e5', 'Nf3');
    const parent = fenAfter('e4', 'e5');
    const f = focusCalls().at(-1)!;
    expect(f.fens).toEqual([pos, parent]);
    f.onUpdate(result(pos), true);
    expect(m.explain).not.toHaveBeenCalled();
    f.onUpdate(result(parent), true);
    const input = m.explain.mock.calls[0][0] as ExplainInput;
    expect(input).toMatchObject({ fen: parent, uci: 'g1f3', history: ['e2e4', 'e7e5'], prev: { uci: 'e7e5', captured: null } });
    expect(input.theory).toBe('DE Italian Game');
    expect(input.before.depth).toBe(input.after!.depth);
    expect(m.panel.move).toContain('SF3');
    act(root, 'back');
    expect(q(root, '.mv.current').textContent).toContain('E5');
    act(root, 'end');
    expect(q(root, '.mv.current').textContent).toContain('C3');
    act(root, 'start');
    expect(root.querySelector('.mv.current')).toBeNull();
  });

  test('old analysis results do not touch the current move', async () => {
    const { root } = await setup();
    act(root, 'to-board');
    act(root, 'forward');
    const old = focusCalls().at(-1)!;
    act(root, 'forward');
    old.onUpdate(result(fenAfter('e4')), true);
    old.onUpdate(result(fenAfter()), true);
    expect(m.explain).not.toHaveBeenCalled();
  });

  test('book continuations are chips with variation names and can be explored', async () => {
    m.text = null;
    const { root } = await setup();
    act(root, 'end');
    const chips = [...root.querySelectorAll<HTMLElement>('.op-chip')];
    expect(chips.map((c) => c.textContent)).toEqual([
      expect.stringContaining('LC5'), expect.stringContaining('SF6'),
    ]);
    expect(chips[1].textContent).toContain('DE Italian Game: Two Knights Defense');
    chips[1].click();
    expect(q(root, '.mv.current').textContent).toContain('SF6');
    expect(q(root, '.op-current').textContent).toContain('Two Knights');
    act(root, 'to-base');
    expect(q(root, '.mv.current').textContent).toContain('LC4');
  });

  test('a trap is played on the board; its moves are not theory, mate needs no second analysis', async () => {
    const { root } = await setup();
    act(root, 'show-trap');
    expect(root.textContent).toContain('Falle: Schäfermatt');
    expect(root.textContent).toContain('Die Dame setzt matt.');
    act(root, 'end');
    const parent = fenAfter('e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6');
    expect(focusCalls().at(-1)!.fens).toEqual([parent]);
    focusCalls().at(-1)!.onUpdate(result(parent), true);
    expect(m.explain.mock.calls[0][0]).toMatchObject({ after: null, theory: null, uci: 'h5f7' });
    expect((q(root, '[data-action="play"]') as HTMLButtonElement).disabled).toBe(true);
  });

  test('what-if, practise and play', async () => {
    const { root, go } = await setup();
    act(root, 'play');
    expect(go).toHaveBeenLastCalledWith('play', { moves: ITALIAN.moves });
    act(root, 'to-board');
    act(root, 'forward');
    act(root, 'forward');
    act(root, 'what-if');
    expect(go).toHaveBeenLastCalledWith('analysis', { moves: ['e2e4', 'e7e5'] });
    act(root, 'play');
    expect(go).toHaveBeenLastCalledWith('play', { moves: ['e2e4', 'e7e5'] });
    act(root, 'practice');
    expect(go).toHaveBeenLastCalledWith('opening-practice', { id: ITALIAN.id, side: 'white' });
    act(root, 'to-list');
    expect(go).toHaveBeenLastCalledWith('openings');
  });

  test('a better move from the panel replaces the last move; illegal ones are ignored', async () => {
    const { root } = await setup();
    act(root, 'to-board');
    act(root, 'forward');
    m.panel.onPlay!('d2d4', 'better');
    expect(q(root, '.mv.current').textContent).toContain('D4');
    m.panel.onPlay!('a1a8', 'suggestion');
    expect(q(root, '.mv.current').textContent).toContain('D4');
  });

  test.each([[{ id: 'quatsch' }], [null]])('unknown id %j gives a clear message', async (params) => {
    const { root, go } = await setup(params);
    expect(root.textContent).toContain('nicht gefunden');
    expect(root.querySelector('.board')).toBeNull();
    act(root, 'to-list');
    expect(go).toHaveBeenCalledWith('openings');
  });

  test('book error can be retried', async () => {
    m.loadBook.mockRejectedValueOnce(new Error('weg'));
    const { root } = await setup();
    act(root, 'retry');
    await flush();
    expect(root.textContent).toContain(TEXT.idea);
  });

  test('engine failure at start leaves text and stepping usable', async () => {
    const { root, engine } = await setup({ id: ITALIAN.id }, 'fail');
    expect(engine.dispose).toHaveBeenCalled();
    act(root, 'to-board');
    act(root, 'forward');
    expect(q(root, '.mv.current').textContent).toContain('E4');
    expect(m.panel.message).toContain('KI nicht verfügbar');
    expect(m.panel.message).toContain('Theoriezug');
  });

  test('engine failure while calculating is reported, stepping goes on', async () => {
    const { root } = await setup();
    act(root, 'to-board');
    act(root, 'forward');
    focusCalls().at(-1)!.reject(new Error('abgestürzt'));
    await flush();
    expect(m.panel.message).toContain('KI nicht verfügbar');
    act(root, 'forward');
    expect(q(root, '.mv.current').textContent).toContain('E5');
  });

  test('unmount disposes the engine and ignores late results', async () => {
    const { root, s, engine } = await setup();
    act(root, 'to-board');
    act(root, 'forward');
    const f = focusCalls().at(-1)!;
    s.unmount();
    expect(engine.dispose).toHaveBeenCalled();
    expect(m.panel.destroyed).toBe(true);
    f.onUpdate(result(fenAfter('e4')), true);
    f.onUpdate(result(fenAfter()), true);
    expect(m.explain).not.toHaveBeenCalled();
    expect(root.children).toHaveLength(0);
  });

  test('unmount while the book loads starts no engine', async () => {
    let done: (b: unknown) => void = () => {};
    m.loadBook.mockReturnValueOnce(new Promise((res) => { done = res; }));
    const { s, engine } = await setup();
    s.unmount();
    done(book);
    await flush();
    expect(engine.init).not.toHaveBeenCalled();
  });
});
