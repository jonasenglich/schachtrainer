import type { Opening, OpeningText } from '../../src/openings/types';

const m = vi.hoisted(() => ({
  loadBook: vi.fn(),
  share: vi.fn((_cards: { fen: string; expected: string }[], _progress?: unknown) => 0),
  progress: vi.fn(() => ({})),
  texts: [] as unknown[],
}));
vi.mock('../../src/openings/book', () => ({
  loadBook: m.loadBook,
  displayName: (o: Opening) => `DE ${o.name}`,
}));
vi.mock('../../src/openings/progress', () => ({ learnedShare: m.share, loadProgress: m.progress }));
vi.mock('../../src/openings/texts/index', () => ({
  OPENING_TEXTS: m.texts,
  textFor: (name: string) =>
    (m.texts as OpeningText[]).find((t) => name === t.family || name.startsWith(`${t.family}:`)) ?? null,
}));

import { baseLine } from '../../src/ui/openingsCommon';
import { openingsScreen, openingsSession } from '../../src/ui/openingsScreen';

const op = (eco: string, name: string, moves: string): Opening => ({ id: moves, eco, name, moves: moves.split(' ') });
const ITALIAN = op('C50', 'Italian Game', 'e2e4 e7e5 g1f3 b8c6 f1c4');
const ITALIAN_VAR = op('C53', 'Italian Game: Classical Variation', 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3');
const SICILIAN = op('B20', 'Sicilian Defense', 'e2e4 c7c5');
const ENGLUND = op('A40', 'Englund Gambit', 'd2d4 e7e5');
const BIRD = op('A02', 'Bird Opening', 'f2f4');
const MANY = Array.from({ length: 75 }, (_, i) => ({ ...BIRD, id: `x${i}`, name: `Bird ${i}` }));
const ALL = [ITALIAN, ITALIAN_VAR, SICILIAN, ENGLUND, BIRD];

const text = (family: string, side: 'white' | 'black', main: string[], dubious = false): OpeningText =>
  ({ family, de: family, side, main, idea: '', plansWhite: [], plansBlack: [], traps: [], dubious });

const search = vi.fn((q: string, limit?: number): Opening[] => {
  const hits = q === 'viele' ? MANY : ALL.filter((o) => o.name.toLowerCase().includes(q.toLowerCase()));
  return hits.slice(0, limit);
});
const book = {
  all: ALL,
  search,
  byId: (id: string) => ALL.find((o) => o.id === id) ?? null,
  nameOf: () => null,
  isTheory: () => false,
  continuations: () => [],
  family: (name: string) => ALL.filter((o) => o.name.split(':')[0] === name.split(':')[0]),
};

const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
const q = (root: HTMLElement, sel: string) => root.querySelector<HTMLElement>(sel)!;
const rows = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('.op-row')];

async function setup() {
  const root = document.createElement('div');
  document.body.append(root);
  const go = vi.fn();
  const s = openingsScreen(go);
  s.mount(root);
  await flush();
  vi.advanceTimersByTime(50); // Haupteröffnungen werden erst nach dem ersten Bild berechnet
  await flush();
  return { root, go, s };
}
async function type(root: HTMLElement, value: string) {
  const input = root.querySelector('input')!;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  vi.advanceTimersByTime(400);
  await flush();
}

beforeEach(() => {
  vi.useFakeTimers();
  document.body.replaceChildren();
  Object.assign(openingsSession, { query: '', limit: 0, scroll: 0 });
  m.loadBook.mockReset().mockResolvedValue(book);
  m.share.mockReset().mockReturnValue(0);
  m.progress.mockClear();
  search.mockClear();
  m.texts.splice(0, m.texts.length,
    text('Italian Game', 'white', ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5']),
    text('Sicilian Defense', 'black', ['e4', 'c5', 'Nf3', 'd6']),
    text('Englund Gambit', 'black', ['d4', 'e5'], true));
});
afterEach(() => vi.useRealTimers());

describe('baseLine', () => {
  test('main entry of a text follows its main line, a variant its own moves', () => {
    const main = 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5'.split(' ');
    expect(baseLine(book, ITALIAN)).toEqual(main);
    expect(baseLine(book, ITALIAN)).toBe(baseLine(book, ITALIAN)); // zwischengespeichert
    expect(baseLine(book, ITALIAN_VAR)).toEqual(ITALIAN_VAR.moves);
    expect(baseLine(book, BIRD)).toEqual(BIRD.moves);
  });

  test('main line that does not continue the entry is not used', () => {
    m.texts.push(text('Bird Opening', 'white', ['e4', 'e5']));
    expect(baseLine(book, BIRD)).toEqual(BIRD.moves);
  });
});

describe('openingsScreen', () => {
  test('groups the main openings by side, with progress and the dubious mark', async () => {
    m.share.mockImplementation((cards) => (cards.length === 3 ? 0.5 : 0));
    const { root } = await setup();
    const groups = [...root.querySelectorAll('.op-group')];
    expect(groups.map((g) => g.querySelector('h2')!.textContent)).toEqual(['Mit Weiß', 'Mit Schwarz']);
    expect(groups[0].textContent).toContain('DE Italian Game');
    expect(groups[0].textContent).toContain('50 %');
    expect(groups[1].textContent).toContain('DE Sicilian Defense');
    expect(root.querySelectorAll('.op-dubious')).toHaveLength(1);
    expect(rows(root).find((r) => r.textContent!.includes('Englund'))!.textContent).toContain('zweifelhaft');
    // Weiß lernt e4, Sf3, Lc4: genau die Stellungen mit Weiß am Zug
    const cards = m.share.mock.calls[0][0];
    expect(cards.map((c) => c.expected)).toEqual(['e2e4', 'g1f3', 'f1c4']);
    expect(cards.every((c) => c.fen.split(' ')[1] === 'w')).toBe(true);
  });

  test('the screen appears before the main openings are computed', async () => {
    const root = document.createElement('div');
    const s = openingsScreen(vi.fn());
    s.mount(root);
    await flush();
    expect(root.querySelector('input')).not.toBeNull();
    expect(root.textContent).toContain('geladen');
    expect(m.share).not.toHaveBeenCalled();
    s.unmount();
    vi.advanceTimersByTime(1000);
    expect(m.share).not.toHaveBeenCalled();
  });

  test('coming back reuses lines and cards; only the progress is read again, once', async () => {
    const a = await setup();
    a.s.unmount();
    const first = m.share.mock.calls.map((c) => c[0]);
    expect(m.progress).toHaveBeenCalledTimes(1);
    m.share.mockClear();
    const fresh = { karte: 1 };
    m.progress.mockReturnValueOnce(fresh);

    const root = document.createElement('div');
    openingsScreen(vi.fn()).mount(root);
    await flush(); // ohne Zeitgeber: alles liegt bereit
    expect(rows(root)).toHaveLength(3);
    expect(m.progress).toHaveBeenCalledTimes(2);
    m.share.mock.calls.forEach((c, i) => {
      expect(c[0]).toBe(first[i]);
      expect(c[1]).toBe(fresh);
    });
  });

  test('typing while the main openings are computed shows the results, not the groups', async () => {
    const root = document.createElement('div');
    openingsScreen(vi.fn()).mount(root);
    await flush();
    const input = root.querySelector('input')!;
    input.value = 'bird';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    vi.advanceTimersByTime(1000);
    expect(rows(root)).toHaveLength(1);
    expect(root.querySelector('.op-group')).toBeNull();
  });

  test('search is debounced and covers the whole book', async () => {
    const { root } = await setup();
    const input = root.querySelector('input')!;
    for (const v of ['b', 'bi', 'bird']) {
      input.value = v;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    expect(search).not.toHaveBeenCalled();
    vi.advanceTimersByTime(400);
    expect(search).toHaveBeenCalledTimes(1);
    expect(rows(root)).toHaveLength(1);
    expect(rows(root)[0].textContent).toContain('A02');
    expect(rows(root)[0].textContent).toContain('1.\u00a0F4');
  });

  test('limits the results and shows more on demand', async () => {
    const { root } = await setup();
    await type(root, 'viele');
    const first = rows(root).length;
    expect(first).toBeLessThan(75);
    q(root, '[data-action="more"]').click();
    expect(rows(root).length).toBeGreaterThan(first);
    q(root, '[data-action="more"]').click();
    expect(rows(root)).toHaveLength(75);
    expect(root.querySelector('[data-action="more"]')).toBeNull();
  });

  test('says so when nothing is found; empty search brings the groups back', async () => {
    const { root } = await setup();
    await type(root, 'gibtsnicht');
    expect(root.textContent).toContain('Nichts gefunden');
    await type(root, '  ');
    expect(root.querySelectorAll('.op-group')).toHaveLength(2);
  });

  test('choice: learn, practise with selectable side, play', async () => {
    const { root, go } = await setup();
    const open = () => rows(root).find((r) => r.textContent!.includes('Sicilian'))!.click();
    open();
    q(root, '[data-action="learn"]').click();
    expect(go).toHaveBeenLastCalledWith('opening-learn', { id: SICILIAN.id });
    open();
    expect(root.querySelectorAll('.op-sheet')).toHaveLength(1);
    expect(q(root, '[data-side="black"]').getAttribute('aria-pressed')).toBe('true');
    q(root, '[data-action="practice"]').click();
    expect(go).toHaveBeenLastCalledWith('opening-practice', { id: SICILIAN.id, side: 'black' });
    open();
    q(root, '[data-side="white"]').click();
    q(root, '[data-action="practice"]').click();
    expect(go).toHaveBeenLastCalledWith('opening-practice', { id: SICILIAN.id, side: 'white' });
    open();
    q(root, '[data-action="play"]').click();
    expect(go).toHaveBeenLastCalledWith('play', { moves: SICILIAN.moves });
  });

  test('without a text the side of the last move is the default', async () => {
    const { root } = await setup();
    await type(root, 'bird');
    rows(root)[0].click();
    expect(q(root, '[data-side="white"]').getAttribute('aria-pressed')).toBe('true');
    q(root, '[data-action="close"]').click();
    expect(root.querySelector('.op-sheet')).toBeNull();
  });

  test('search text survives leaving and coming back', async () => {
    const a = await setup();
    await type(a.root, 'bird');
    a.s.unmount();
    const b = await setup();
    expect(b.root.querySelector('input')!.value).toBe('bird');
    expect(rows(b.root)).toHaveLength(1);
  });

  test('loading and error state with retry', async () => {
    let fail: (e: Error) => void = () => {};
    m.loadBook.mockReturnValueOnce(new Promise((_, rej) => { fail = rej; }));
    const { root } = await setup();
    expect(root.textContent).toContain('geladen');
    fail(new Error('weg'));
    await flush();
    expect(rows(root)).toHaveLength(0);
    q(root, '[data-action="retry"]').click();
    await flush();
    vi.advanceTimersByTime(50);
    expect(rows(root)).toHaveLength(3);
  });

  test('an error while computing offers a retry instead of loading forever', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    m.share.mockImplementationOnce(() => { throw new Error('kaputt'); });
    const { root } = await setup();
    q(root, '[data-action="retry"]').click();
    await flush();
    vi.advanceTimersByTime(50);
    expect(rows(root)).toHaveLength(3);
  });

  test('unmount while loading or typing leaves nothing behind', async () => {
    const { root, s } = await setup();
    const input = root.querySelector('input')!;
    input.value = 'bird';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    s.unmount();
    vi.advanceTimersByTime(1000);
    expect(search).not.toHaveBeenCalled();
    expect(root.children).toHaveLength(0);
  });
});
