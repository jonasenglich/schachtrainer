import { Chess } from 'chess.js';
import type { EngineClient } from '../../src/engine/engineClient';
import type { Category, Explanation, PositionAnalysis } from '../../src/explain/types';
import type { OpeningBook } from '../../src/openings/book';
import { cardKey, loadProgress } from '../../src/openings/progress';
import type { Opening } from '../../src/openings/types';
import { START_FEN } from '../../src/core/fen';

const m = vi.hoisted(() => ({
  book: null as unknown,
  loadFails: false,
  focus: vi.fn(),
  stop: vi.fn(() => Promise.resolve()),
  explainMove: vi.fn(),
}));

vi.mock('../../src/openings/book', () => ({
  loadBook: () => (m.loadFails ? Promise.reject(new Error('weg')) : Promise.resolve(m.book)),
  displayName: (o: Opening) => `DE ${o.name}`,
}));
vi.mock('../../src/engine/analyst', () => ({
  createAnalyst: () => ({ cached: () => null, focus: m.focus, stop: m.stop }),
}));
vi.mock('../../src/explain/explain', () => ({ explainMove: m.explainMove, suggestMove: () => null }));
vi.mock('../../src/ui/explainPanel', () => ({
  createExplainPanel: (o: { note?: HTMLElement }) => {
    const el = document.createElement('div');
    const text = document.createElement('p');
    text.dataset.testid = 'panel';
    el.append(text, ...(o.note ? [o.note] : []));
    return {
      el,
      setMessage: (t: string) => { text.textContent = t; },
      setExplanation: (move: string, e: Explanation) => {
        text.textContent = `${move}: ${e.title} – ${e.short}${e.better ? ` BESSER ${e.better.display}` : ''}`;
      },
      setSuggestion: () => {},
      destroy: () => el.remove(),
    };
  },
}));

import { openingPracticeScreen, REPLY_DELAY } from '../../src/ui/openingPracticeScreen';

const play = (...san: string[]) => {
  const c = new Chess();
  return { moves: san.map((s) => { const r = c.move(s); return r.from + r.to + (r.promotion ?? ''); }), fen: c.fen() };
};
const opening = (name: string, ...san: string[]): Opening => {
  const { moves } = play(...san);
  return { id: moves.join(' '), eco: 'C50', name, moves };
};
const ITALIAN = opening('Italian', 'e4', 'e5', 'Nf3', 'Nc6', 'Bc4');
const SPANISH = opening('Spanish', 'e4', 'e5', 'Nf3', 'Nc6', 'Bb5');
const SPANISH_A6 = opening('Spanish: Morphy', 'e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4');
const SPANISH_A6_2 = opening('Spanish: Exchange', 'e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'b5');

function makeBook(all: Opening[]): OpeningBook {
  return {
    all, search: () => all, isTheory: () => false,
    byId: (id) => all.find((o) => o.id === id) ?? null,
    nameOf: (hist) => all.find((o) => o.moves.every((u, i) => hist[i] === u)) ?? null,
    family: (n) => all.filter((o) => o.name === n),
    continuations: (hist) => {
      const next = all.filter((o) => o.moves.length > hist.length && hist.every((u, i) => o.moves[i] === u))
        .map((o) => o.moves[hist.length]);
      return [...new Set(next)].map((uci) => ({ uci, count: next.filter((n) => n === uci).length }));
    },
  };
}

function fakeEngine(init: Promise<void> = Promise.resolve()) {
  init.catch(() => {});
  return { init: vi.fn(() => init), dispose: vi.fn() };
}
const explanation = (category: Category, over: Partial<Explanation> = {}): Explanation => ({
  verdict: { category, special: null, loss: 0, winBefore: 50, winAfter: 50 },
  title: category, short: 'Darum.', why: ['Darum.'], refutation: null,
  better: { uci: 'f1c4', display: 'LC4', why: [] }, glossary: [], threat: null, squares: [], ...over,
});
const analysis = (fen: string, depth: number, pv: string[]): PositionAnalysis =>
  ({ fen, depth, lines: [{ multipv: 1, depth, score: { kind: 'cp', value: 0 }, pv }] });

const tick = async (ms = 0) => { await vi.advanceTimersByTimeAsync(ms); };
let screen: ReturnType<typeof openingPracticeScreen> | null = null;
let root: HTMLElement;
const go = vi.fn();

async function setup(params: { id: string; side: 'white' | 'black' } = { id: ITALIAN.id, side: 'white' }, engine = fakeEngine()) {
  screen = openingPracticeScreen(go, params, () => engine as unknown as EngineClient, () => 0);
  screen.mount(root);
  await tick();
  return engine;
}
const q = (sel: string) => root.querySelector<HTMLElement>(sel);
const status = () => q('[data-testid="practice-status"]')!.textContent;
const panel = () => q('[data-testid="panel"]')!.textContent;
const click = (action: string) => q(`[data-action="${action}"]`)!.click();
const tap = (sq: string) => q(`[data-square="${sq}"]`)!.dispatchEvent(new Event('pointerup', { bubbles: true }));
const move = (from: string, to: string) => { tap(from); tap(to); };
const hasPiece = (sq: string) => q(`[data-square="${sq}"] .piece`) !== null;
/** Meldet die Analysen der letzten Anfrage in einer Tiefe. */
function report(depth: number, replyPv: string[] = ['b8c6']) {
  const [fens, onUpdate] = m.focus.mock.calls.at(-1)! as [string[], (a: PositionAnalysis, done: boolean) => void];
  fens.forEach((f, i) => onUpdate(analysis(f, depth, i === 0 ? ['g1f3'] : replyPv), true));
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  root = document.createElement('div');
  document.body.replaceChildren(root);
  m.book = makeBook([ITALIAN, SPANISH, SPANISH_A6, SPANISH_A6_2]);
  m.loadFails = false;
  go.mockReset();
  m.stop.mockClear();
  m.focus.mockReset().mockReturnValue(new Promise(() => {}));
  m.explainMove.mockReset().mockReturnValue(explanation('mistake'));
});
afterEach(() => {
  screen?.unmount();
  screen = null;
  vi.useRealTimers();
});

describe('openingPracticeScreen', () => {
  test('plays a whole run and shows the result', async () => {
    await setup();
    expect(q('.topbar-title')!.textContent).toBe('DE Italian');
    move('e2', 'e4');
    expect(status()).toBe('Richtig: E4.');
    expect(q('[data-square="e4"]')!.classList.contains('hl-correct')).toBe(true);
    expect(hasPiece('e5')).toBe(false);
    await tick(REPLY_DELAY);
    expect(hasPiece('e5')).toBe(true);
    expect(status()).toBe('Schwarz spielt E5. Du bist dran.');
    move('g1', 'f3');
    await tick(REPLY_DELAY);
    move('f1', 'c4');
    await tick(REPLY_DELAY);
    expect(q('[data-testid="practice-result"]')!.textContent).toContain('3 von 3 auf Anhieb richtig');
    expect(Object.values(loadProgress()).map((c) => c.box)).toEqual([1, 1, 1]);
    click('to-list');
    expect(go).toHaveBeenCalledWith('openings');
    click('again');
    expect(q('[data-testid="practice-result"]')).toBeNull();
    expect(hasPiece('e2')).toBe(true);
    move('e2', 'e4');
    expect(status()).toBe('Richtig: E4.');
  });

  test('black: board from the black side, white starts', async () => {
    await setup({ id: ITALIAN.id, side: 'black' });
    expect(q('.sq')!.dataset.square).toBe('h1');
    move('e2', 'e4'); // nicht seine Seite und nicht dran
    expect(hasPiece('e4')).toBe(false);
    await tick(REPLY_DELAY);
    expect(status()).toBe('Weiß spielt E4. Du bist dran.');
    move('e7', 'e5');
    expect(status()).toBe('Richtig: E5.');
  });

  test('wrong move: explains, shows the reply, hides the solution, then retry', async () => {
    m.explainMove.mockReturnValue(explanation('mistake', {
      why: ['Darum.', 'Der Bauer kommt nicht nach E4.', 'Die KI erwartet danach: 1… E5.'],
      refutation: ['Schwarz spielt DH4+.', 'Danach spielt Weiß E4.'], threat: { from: 'd8', to: 'h4' },
    }));
    await setup();
    move('f2', 'f3');
    expect(status()).toBe('F3 ist hier nicht der Buchzug.');
    expect(panel()).toBe('KI rechnet …');
    const after = play('f3').fen;
    expect(m.focus.mock.calls[0][0]).toEqual([START_FEN, after]);
    report(12, ['e7e5']);
    expect(m.explainMove.mock.calls[0][0]).toMatchObject({
      fen: START_FEN, uci: 'f2f3', prev: null, history: [], level: 'einsteiger', theory: null, hideBetter: true,
      before: { depth: 12 }, after: { depth: 12, fen: after },
    });
    expect(panel()).toBe('F3: mistake – Darum.');
    expect(q('[data-testid="practice-reply"]')!.textContent).toBe('Stärkste Antwort von Schwarz: E5.');
    expect(q('svg.arrows .arrow.threat')).not.toBeNull();
    move('e7', 'e5'); // Brett ist gesperrt
    expect(hasPiece('e5')).toBe(false);
    click('retry');
    expect(hasPiece('f2')).toBe(true);
    expect(q('svg.arrows')).toBeNull();
    expect(panel()).toBe('');
    move('e2', 'e4');
    expect(status()).toBe('Richtig: E4.');
    const card = loadProgress()[cardKey(START_FEN, 'e2e4')];
    expect(card).toMatchObject({ box: 0, seen: 1, misses: 1 }); // nur der erste Versuch zählt
  });

  test('never compares different depths', async () => {
    await setup();
    move('f2', 'f3');
    const onUpdate = m.focus.mock.calls[0][1];
    onUpdate(analysis(START_FEN, 16, ['e2e4']), true);
    onUpdate(analysis(play('f3').fen, 12, ['e7e5']), true);
    onUpdate(analysis(START_FEN, 12, ['e2e4']), false);
    expect(m.explainMove).not.toHaveBeenCalled();
  });

  test.each([
    ['good', 'H4 ist spielbar, aber nicht der gelernte Zug.'],
    ['best', 'H4 findet die KI sehr gut. Es ist nur nicht der gelernte Zug.'],
  ] as const)('honest about a %s move outside the book', async (category, text) => {
    m.explainMove.mockReturnValue(explanation(category));
    await setup();
    move('h2', 'h4');
    report(12);
    expect(status()).toBe(text);
    expect(q('svg.arrows .arrow.threat')).toBeNull();
  });

  test('show move: arrow and explanation, he plays it himself', async () => {
    await setup();
    move('f2', 'f3');
    click('show-move');
    expect(status()).toBe('Gelernt wird E4. Spiel den Zug jetzt selbst.');
    expect(q('svg.arrows .arrow.best')).not.toBeNull();
    expect(m.focus.mock.calls.at(-1)![0]).toEqual([START_FEN, play('e4').fen]);
    report(12);
    expect(m.explainMove.mock.calls.at(-1)![0]).toMatchObject({ uci: 'e2e4', theory: 'DE Italian', hideBetter: false });
    move('e2', 'e4');
    expect(q('svg.arrows')).toBeNull();
    expect(panel()).toBe('');
  });

  test('late results of a finished task are ignored', async () => {
    await setup();
    move('f2', 'f3');
    const late = m.focus.mock.calls[0][1];
    click('retry');
    expect(m.stop).toHaveBeenCalled();
    late(analysis(START_FEN, 12, ['e2e4']), true);
    late(analysis(play('f3').fen, 12, ['e7e5']), true);
    expect(panel()).toBe('');
  });

  test('other book move is theory, not an error', async () => {
    await setup();
    move('e2', 'e4');
    await tick(REPLY_DELAY);
    move('g1', 'f3');
    await tick(REPLY_DELAY);
    move('f1', 'b5');
    expect(status()).toBe('Hier ist ein anderer Zug gesucht. LB5 ist aber auch Theorie.');
    expect(q('[data-testid="practice-reply"]')!.textContent).toBe('DE Spanish'); // der Name steht unter dem Brett
    m.explainMove.mockReturnValue(explanation('good', { why: ['Das ist Eröffnungstheorie: DE Spanish.', 'Auf C4 stünde er besser.'] }));
    report(12);
    expect(m.explainMove.mock.calls.at(-1)![0]).toMatchObject({ uci: 'f1b5', theory: 'DE Spanish', hideBetter: true });
    expect(panel()).toBe('LB5: good – Das ist Eröffnungstheorie: DE Spanish.');
    expect(q('[data-testid="practice-reply"]')!.textContent).toBe('');
    expect(q('.hl-wrong')).toBeNull();
    expect(Object.values(loadProgress())).toHaveLength(2);
    click('retry');
    move('f1', 'b5');
    click('continue-theory');
    await tick(REPLY_DELAY);
    expect(status()).toContain('Schwarz spielt A6.');
    move('b5', 'a4');
    await tick(2 * REPLY_DELAY);
    expect(q('[data-testid="practice-result"]')!.textContent).toContain('3 von 3');
  });

  test('tip names the piece, then the square, and counts as not known', async () => {
    await setup();
    click('tip');
    expect(status()).toBe('Tipp: Zieh mit dem Bauern.');
    click('tip');
    expect(status()).toBe('Tipp: Bauer nach E4.');
    expect(q('[data-action="tip"]')!.hasAttribute('disabled')).toBe(true);
    move('e2', 'e4');
    expect(loadProgress()[cardKey(START_FEN, 'e2e4')]).toMatchObject({ box: 0, misses: 1, seen: 1 });
  });

  test('missed positions are listed and can be shown on the board', async () => {
    await setup();
    move('e2', 'e4');
    await tick(REPLY_DELAY);
    move('a2', 'a3');
    click('retry');
    move('g1', 'f3');
    await tick(REPLY_DELAY);
    move('f1', 'c4');
    await tick(REPLY_DELAY);
    expect(q('[data-testid="practice-result"]')!.textContent).toContain('2 von 3');
    const row = q('.practice-row')!;
    expect(row.textContent).toBe('Nach 1… E5: SF3');
    row.click();
    expect(hasPiece('g1')).toBe(true);
    expect(hasPiece('c4')).toBe(false);
    expect(q('svg.arrows .arrow.best')).not.toBeNull();
  });

  test('what-if opens the analysis with the moves', async () => {
    await setup();
    move('e2', 'e4');
    await tick(REPLY_DELAY);
    click('what-if');
    expect(go).toHaveBeenLastCalledWith('analysis', { moves: ['e2e4', 'e7e5'] });
    move('a2', 'a3');
    click('what-if');
    expect(go).toHaveBeenLastCalledWith('analysis', { moves: ['e2e4', 'e7e5', 'a2a3'] });
  });

  test('promotion asks for the piece', async () => {
    const promo = opening('Promo', 'e4', 'd5', 'exd5', 'c6', 'dxc6', 'Nf6', 'cxb7', 'Nfd7', 'bxa8=Q');
    m.book = makeBook([promo]);
    await setup({ id: promo.id, side: 'white' });
    for (const [a, b] of [['e2', 'e4'], ['e4', 'd5'], ['d5', 'c6'], ['c6', 'b7']]) { move(a, b); await tick(REPLY_DELAY); }
    move('b7', 'a8');
    q('.promotion-btn[data-piece="q"]')!.click();
    await tick();
    expect(status()).toBe('Richtig: bxA8=D.');
  });

  test('engine failure: practising goes on without explanations', async () => {
    const engine = await setup(undefined, fakeEngine(Promise.reject(new Error('kaputt'))));
    expect(engine.dispose).toHaveBeenCalled();
    move('f2', 'f3');
    expect(panel()).toContain('Die KI ist nicht verfügbar');
    click('retry');
    move('e2', 'e4');
    expect(status()).toBe('Richtig: E4.');
  });

  test('engine still starting: explains as soon as it is ready; failure during analysis is reported', async () => {
    let ready = () => {};
    await setup(undefined, fakeEngine(new Promise<void>((r) => { ready = r; })));
    move('f2', 'f3');
    expect(panel()).toBe('KI startet …');
    expect(m.focus).not.toHaveBeenCalled();
    m.focus.mockReturnValue(Promise.reject(new Error('abgestürzt')));
    ready();
    await tick();
    expect(m.focus).toHaveBeenCalledTimes(1);
    expect(panel()).toContain('Die KI ist nicht verfügbar');
  });

  test('no explanation available gives a sober message', async () => {
    m.explainMove.mockReturnValue(null);
    m.focus.mockReturnValue(Promise.resolve(true));
    await setup();
    move('f2', 'f3');
    await tick();
    expect(panel()).toBe('Dazu kann die KI gerade nichts Sicheres sagen.');
  });

  test('unknown id and unreadable book give a clear message', async () => {
    await setup({ id: 'gibt es nicht', side: 'white' });
    expect(q('[data-testid="practice-problem"]')!.textContent).toContain('nicht gefunden');
    click('to-list');
    expect(go).toHaveBeenCalledWith('openings');
    screen!.unmount();
    m.loadFails = true;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await setup();
    expect(q('[data-testid="practice-problem"]')!.textContent).toContain('nicht geladen');
  });

  test('the back button leads to the list', async () => {
    await setup();
    expect(q('.topbar .back')!.textContent).toBe('‹ Eröffnungen');
    q('.topbar .back')!.click();
    expect(go).toHaveBeenCalledWith('openings');
  });

  test('practises the main line of the text, not only the moves of the book entry', async () => {
    const scandi = opening('Scandinavian Defense', 'e4', 'd5');
    m.book = makeBook([scandi]);
    await setup({ id: scandi.id, side: 'black' });
    await tick(REPLY_DELAY);
    move('e7', 'd5'); // geht nicht
    move('d7', 'd5');
    await tick(REPLY_DELAY);
    expect(status()).toBe('Weiß spielt exD5. Du bist dran.');
    move('d8', 'd5');
    expect(status()).toBe('Richtig: DxD5.');
  });

  test('unmount cleans up timers and engine', async () => {
    const engine = await setup();
    move('e2', 'e4');
    await tick(); // Mikroaufgaben von jsdom zählen sonst mit
    expect(vi.getTimerCount()).toBe(1);
    screen!.unmount();
    expect(engine.dispose).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    expect(root.childElementCount).toBe(0);
  });

  test('unmount while the book is loading does not build the screen', async () => {
    const create = vi.fn();
    screen = openingPracticeScreen(go, { id: ITALIAN.id, side: 'white' }, create);
    screen.mount(root);
    screen.unmount();
    await tick();
    expect(create).not.toHaveBeenCalled();
    expect(root.childElementCount).toBe(0);
  });
});
