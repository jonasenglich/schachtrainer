import { Chess } from 'chess.js';
import type { Mock } from 'vitest';
import { START_FEN } from '../../src/core/fen';
import type { EngineClient } from '../../src/engine/engineClient';
import type { Explanation, PositionAnalysis } from '../../src/explain/types';

const mocks = vi.hoisted(() => ({
  ai: [] as { fen: string; strength: number; resolve: (u: string | null) => void; reject: (e: Error) => void }[],
  focus: [] as { fens: string[]; onUpdate: (a: unknown, done: boolean) => void; resolve: (b: boolean) => void; reject: (e: Error) => void }[],
  cache: new Map<string, unknown>(),
  log: [] as string[],
  stop: null as null | (() => Promise<void>),
  explain: null as unknown as Mock<(i: unknown) => unknown>,
  suggest: null as unknown as Mock<(...a: unknown[]) => unknown>,
  book: null as unknown as () => Promise<unknown>,
}));

vi.mock('../../src/play/strength', () => ({
  STRENGTHS: [
    { id: 1, name: 'Anfänger', hint: 'leicht' }, { id: 4, name: 'Hobby', hint: 'mittel' }, { id: 8, name: 'Maximal', hint: 'schwer' },
  ],
  chooseEngineMove: (_e: unknown, fen: string, strength: number) => new Promise((resolve, reject) => {
    mocks.log.push('ai');
    mocks.ai.push({ fen, strength, resolve, reject });
  }),
}));
vi.mock('../../src/engine/analyst', () => ({
  createAnalyst: () => ({
    cached: (fen: string, depth: number) => mocks.cache.get(`${fen}|${depth}`) ?? null,
    focus: (fens: string[], onUpdate: () => void) => new Promise((resolve, reject) => {
      mocks.log.push('focus');
      mocks.focus.push({ fens, onUpdate, resolve, reject });
    }),
    stop: () => { mocks.log.push('stop'); return mocks.stop ? mocks.stop() : Promise.resolve(); },
  }),
}));
vi.mock('../../src/explain/explain', () => ({
  explainMove: (i: unknown) => mocks.explain(i),
  suggestMove: (...a: unknown[]) => mocks.suggest(...a),
}));
vi.mock('../../src/ui/explainPanel', () => ({
  createExplainPanel: () => {
    const el = document.createElement('div');
    el.dataset.testid = 'panel';
    return {
      el,
      setMessage: (t: string) => { el.textContent = t; },
      setExplanation: (m: string, e: Explanation, o?: { replyTitle?: string }) => {
        el.textContent = `${m} = ${e.title}`;
        el.dataset.reply = o?.replyTitle ?? '';
      },
      setSuggestion: () => {},
      destroy: () => el.remove(),
    };
  },
}));
vi.mock('../../src/openings/book', () => ({
  loadBook: () => mocks.book(),
  displayName: (o: { name: string }) => o.name,
}));

import { playScreen } from '../../src/ui/playScreen';

/** Läuft mit falscher Uhr: Rückrufe abarbeiten, optional Zeit vergehen lassen. */
const flush = async (ms = 0) => { await vi.advanceTimersByTimeAsync(ms); };
const PAUSE = 400;
const GAME = 'schach.play.game';
const saved = () => JSON.parse(localStorage.getItem(GAME) ?? 'null');

function fakeEngine(init: () => Promise<void> = () => Promise.resolve()) {
  const engine = { init: vi.fn(init), analyze: vi.fn(async () => null as unknown), stop: vi.fn(() => Promise.resolve()), dispose: vi.fn() };
  return { engine, create: vi.fn(() => engine as unknown as EngineClient) };
}
function mount(params?: { moves?: string[] }, fake = fakeEngine()) {
  document.body.replaceChildren();
  const root = document.createElement('div');
  document.body.append(root);
  const go = vi.fn();
  const s = playScreen(go, params, fake.create);
  s.mount(root);
  const q = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const act = (a: string) => q<HTMLButtonElement>(`[data-action="${a}"]`);
  const pick = (c: string) => q(`[data-choice="${c}"]`).click();
  const tap = (...sqs: string[]) => sqs.forEach((sq) =>
    q(`[data-square="${sq}"]`).dispatchEvent(new Event('pointerup', { bubbles: true })));
  const text = (id: string) => q(`[data-testid="${id}"]`).textContent ?? '';
  return { root, go, s, fake, q, act, pick, tap, text };
}
type Ui = ReturnType<typeof mount>;
async function start(ui: Ui, ...choices: string[]) {
  choices.forEach(ui.pick);
  ui.act('start').click();
  await flush();
}
const answer = async (uci: string | null) => { mocks.ai.at(-1)!.resolve(uci); await flush(PAUSE); };
const fenAfter = (...uci: string[]) => {
  const c = new Chess();
  for (const m of uci) c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  return c.fen();
};
/** Meldet Ergebnisse in einer Tiefe an den laufenden Analyse-Auftrag. */
function analysed(depth: number, ...fens: string[]) {
  for (const fen of fens) {
    const a: PositionAnalysis = { fen, depth, lines: [{ multipv: 1, depth, score: { kind: 'cp', value: 0 }, pv: ['g1f3'] }] };
    mocks.cache.set(`${fen}|${depth}`, a);
    mocks.focus.at(-1)!.onUpdate(a, true);
  }
}
const explanation = (title: string) => ({ title, short: title, why: [title] }) as unknown as Explanation;

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  mocks.ai.length = mocks.focus.length = mocks.log.length = 0;
  mocks.cache.clear();
  mocks.stop = null;
  mocks.explain = vi.fn(() => explanation('Guter Zug'));
  mocks.suggest = vi.fn(() => ({ uci: 'g1f3', display: 'SF3', why: ['Der Springer greift E5 an.'] }));
  mocks.book = () => Promise.reject(new Error('kein Buch'));
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); document.body.replaceChildren(); });

describe('Auswahl', () => {
  test('keine Klasse der Auswahl kollidiert mit dem Erklärfeld (.explain hat eine feste Höhe)', () => {
    expect(mount().root.querySelector('.explain')).toBeNull();
  });

  test('zeigt alle Stufen und merkt sich die letzte Auswahl', async () => {
    const ui = mount();
    expect(ui.root.querySelectorAll('[data-choice^="strength-"]')).toHaveLength(3);
    expect(ui.act('resume')).toBeNull();
    await start(ui, 'color-b', 'strength-4', 'explain-after');
    expect(mocks.ai[0]).toMatchObject({ fen: START_FEN, strength: 4 });
    ui.s.unmount();
    const again = mount();
    const pressed = [...again.root.querySelectorAll('[aria-pressed="true"]')].map((b) => (b as HTMLElement).dataset.choice);
    expect(pressed).toEqual(['color-b', 'strength-4', 'explain-after']);
  });

  test('Zufall wählt die Farbe aus', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    const ui = mount();
    await start(ui, 'color-random');
    expect(saved().color).toBe('b');
    expect(ui.q('.sq').dataset.square).toBe('h1'); // Brett aus Sicht von Schwarz
  });

  test('beschädigte Speicherdaten stören nicht', () => {
    for (const bad of ['{', '5', 'null', '{"moves":["e2e5"]}', '[]']) {
      localStorage.setItem(GAME, bad);
      localStorage.setItem('schach.play.prefs', bad);
      const ui = mount();
      expect(ui.act('start')).not.toBeNull();
      expect(ui.act('resume')).toBeNull();
      ui.s.unmount();
    }
  });
});

describe('Partie', () => {
  test('Zug per Tippen, Antwort der KI, beide Züge markiert, nach jedem Zug gespeichert', async () => {
    const ui = mount();
    await start(ui);
    ui.tap('e2', 'e4');
    await flush();
    expect(saved().moves).toEqual(['e2e4']);
    expect(ui.text('play-status')).toContain('KI denkt nach');
    expect(mocks.ai[0].fen).toBe(fenAfter('e2e4'));
    await answer('e7e5');
    expect(saved().moves).toEqual(['e2e4', 'e7e5']);
    expect(ui.text('play-moves')).toContain('E5');
    expect([...ui.root.querySelectorAll('.hl-lastmove')].map((c) => (c as HTMLElement).dataset.square).sort())
      .toEqual(['e2', 'e4', 'e5', 'e7']);
    expect(ui.text('play-status')).toContain('Du bist am Zug');
  });

  test('während die KI denkt, lässt sich keine Figur ziehen', async () => {
    const ui = mount();
    await start(ui);
    ui.tap('e2', 'e4', 'e7', 'e5', 'd2', 'd4');
    expect(saved().moves).toEqual(['e2e4']);
    expect(ui.root.querySelector('.hl-selected')).toBeNull();
  });

  test('Zug per Ziehen', async () => {
    const ui = mount();
    await start(ui);
    const send = (sq: string, type: string, x: number) =>
      ui.q(`[data-square="${sq}"]`).dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { pointerId: 1, clientX: x, clientY: 0 }));
    const doc = document as unknown as { elementFromPoint?: unknown };
    doc.elementFromPoint = () => ui.q('[data-square="e4"]');
    send('e2', 'pointerdown', 0);
    send('e2', 'pointermove', 50);
    send('e2', 'pointerup', 50);
    delete doc.elementFromPoint;
    await flush();
    expect(saved().moves).toEqual(['e2e4']);
  });

  test('Umwandlung über den Dialog', async () => {
    const moves = ['a2a4', 'b7b5', 'a4b5', 'a7a6', 'b5a6', 'h7h6', 'a6a7', 'h6h5'];
    const ui = mount({ moves });
    await start(ui);
    ui.tap('a7', 'b8');
    ui.q('[data-piece="q"]').click();
    await flush();
    expect(saved().moves.at(-1)).toBe('a7b8q');
  });

  test('Eröffnung aus params: ungültiger Rest fällt weg, Schwarz am Zug lässt die KI ziehen', async () => {
    const ui = mount({ moves: ['e2e4', 'c7c5', 'g1f3', 'e4e5'] });
    expect(ui.text('play-opening')).toContain('1. E4 C5 2. SF3');
    await start(ui);
    expect(mocks.ai[0].fen).toBe(fenAfter('e2e4', 'c7c5', 'g1f3'));
    expect(ui.act('undo').disabled).toBe(true);
  });

  test('Matt: Ergebnis, Durchgehen öffnet die Analyse, Nochmal die Auswahl', async () => {
    const ui = mount({ moves: ['f2f3', 'e7e5', 'g2g4'] });
    await start(ui, 'color-b');
    ui.tap('d8', 'h4');
    await flush();
    expect(ui.text('play-status')).toContain('Gewonnen');
    expect(ui.text('play-status')).toContain('Schachmatt');
    expect(mocks.ai).toHaveLength(0);
    expect(ui.act('resign').hidden).toBe(true);
    ui.act('review').click();
    expect(ui.go).toHaveBeenCalledWith('analysis', {
      moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'], orientation: 'black', startAt: 'start',
    });
    ui.act('again').click();
    expect(ui.act('start')).not.toBeNull();
    expect(ui.act('resume')).toBeNull();
    expect(ui.act('last-game')).not.toBeNull();
  });

  test('Remis durch Stellungswiederholung zählt über die gespeicherte Partie hinweg', async () => {
    const ui = mount({ moves: ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6'] });
    await start(ui);
    ui.s.unmount();
    const b = mount();
    b.act('resume').click();
    await flush();
    b.tap('f3', 'g1');
    await flush();
    await answer('f6g8');
    expect(b.text('play-status')).toContain('Remis');
    expect(b.text('play-status')).toContain('zum dritten Mal');
  });

  test('die KI zieht frühestens nach einer kurzen Pause', async () => {
    const ui = mount();
    await start(ui);
    ui.tap('e2', 'e4');
    await flush(100);
    mocks.ai[0].resolve('e7e5');
    await flush(250);
    expect(saved().moves).toEqual(['e2e4']);
    await flush(50);
    expect(saved().moves).toEqual(['e2e4', 'e7e5']);
    // Hat sie schon so lange gerechnet, zieht sie sofort.
    ui.tap('d2', 'd4');
    await flush(1000);
    mocks.ai[1].resolve('d7d5');
    await flush();
    expect(saved().moves).toHaveLength(4);
  });

  test('Zurücknehmen in der Pause: der Zug der KI kommt nicht mehr', async () => {
    const ui = mount();
    await start(ui);
    ui.tap('e2', 'e4');
    await flush();
    mocks.ai[0].resolve('e7e5');
    await flush(100);
    ui.act('undo').click();
    await flush(1000);
    expect(saved().moves).toEqual([]);
  });

  test('die KI meidet die dritte Wiederholung nur, wenn sie klar besser steht', async () => {
    const line = (uci: string, value: number) => ({ multipv: 1, depth: 12, score: { kind: 'cp', value }, pv: [uci] });
    for (const [lines, want] of [
      [[line('f6g8', 300), line('d7d5', 250)], 'd7d5'],
      [[line('f6g8', 300), line('d7d5', 0)], 'f6g8'],
      [[line('f6g8', 0), line('d7d5', -10)], 'f6g8'],
      [null, 'f6g8'],
    ] as const) {
      const ui = mount({ moves: ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6'] });
      ui.fake.engine.analyze.mockResolvedValue(lines);
      await start(ui);
      ui.tap('f3', 'g1');
      await flush();
      await answer('f6g8');
      expect(saved().moves.at(-1)).toBe(want);
      ui.s.unmount();
    }
  });

  test('Aufgeben-Dialog: Fokus auf Weiterspielen, Escape schließt, nie zwei übereinander', async () => {
    const ui = mount();
    await start(ui);
    ui.act('resign').click();
    ui.act('resign').click();
    expect(ui.root.querySelectorAll('.promotion-overlay')).toHaveLength(1);
    expect(document.activeElement).toBe(ui.act('resign-no'));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(ui.root.querySelector('.promotion-overlay')).toBeNull();
    expect(document.activeElement).toBe(ui.act('resign'));
    expect(saved().resigned).toBe(false);
  });

  test('Aufgeben fragt nach', async () => {
    const ui = mount();
    await start(ui);
    ui.act('resign').click();
    ui.act('resign-no').click();
    expect(saved().resigned).toBe(false);
    ui.act('resign').click();
    ui.act('resign-yes').click();
    expect(ui.text('play-status')).toContain('aufgegeben');
    expect(saved().resigned).toBe(true);
    expect(ui.root.querySelector('.promotion-overlay')).toBeNull();
  });
});

describe('Zurücknehmen', () => {
  test('nimmt den eigenen Zug samt Antwort zurück', async () => {
    const ui = mount();
    await start(ui);
    expect(ui.act('undo').disabled).toBe(true);
    ui.tap('e2', 'e4');
    await flush();
    await answer('e7e5');
    ui.act('undo').click();
    expect(saved().moves).toEqual([]);
    expect(ui.q('[data-square="e2"]').classList.contains('occupied')).toBe(true);
  });

  test('während die KI denkt: ihr später Zug kommt nie an, auch nicht im nächsten Zug', async () => {
    const ui = mount();
    await start(ui);
    ui.tap('e2', 'e4');
    await flush();
    const late = mocks.ai[0];
    ui.act('undo').click();
    expect(ui.fake.engine.stop).toHaveBeenCalled();
    ui.tap('d2', 'd4');
    await flush();
    late.resolve('e7e5'); // wäre auch jetzt ein legaler Zug
    await flush(PAUSE);
    expect(saved().moves).toEqual(['d2d4']);
    await answer('d7d5');
    expect(saved().moves).toEqual(['d2d4', 'd7d5']);
  });
});

describe('Erklärungen und Tipp', () => {
  test('erst nach der KI-Antwort, beide Stellungen in derselben Tiefe, mit Verlauf und Stufe', async () => {
    localStorage.setItem('schach.settings', JSON.stringify({ explainLevel: 'stark' }));
    const ui = mount();
    await start(ui);
    ui.tap('e2', 'e4');
    await flush();
    const p1 = fenAfter('e2e4');
    expect(mocks.log.slice(-2)).toEqual(['stop', 'ai']);
    await answer('d7d5');
    const p2 = fenAfter('e2e4', 'd7d5');
    expect(mocks.focus.at(-1)!.fens).toEqual([START_FEN, p1, p2]);
    analysed(12, START_FEN);
    analysed(16, p1);
    expect(mocks.explain).not.toHaveBeenCalled();
    analysed(12, p1);
    expect(mocks.explain.mock.lastCall![0]).toMatchObject({
      fen: START_FEN, uci: 'e2e4', prev: null, history: [], level: 'stark', theory: null,
      before: { depth: 12 }, after: { depth: 12 },
    });
    expect(ui.text('panel')).toBe('E4 = Guter Zug');
    analysed(12, p2);
    ui.act('show-ki').click();
    expect(ui.text('panel')).toBe('D5 = Guter Zug');
    expect(mocks.explain.mock.lastCall![0]).toMatchObject({
      uci: 'd7d5', prev: { uci: 'e2e4', captured: null }, history: ['e2e4'],
    });
  });

  test('Theorie kommt aus dem Buch', async () => {
    mocks.book = () => Promise.resolve({ isTheory: (h: string[]) => h.length === 1, nameOf: () => ({ name: 'Königsbauer' }) });
    const ui = mount();
    await start(ui);
    ui.tap('e2', 'e4');
    await flush();
    await answer('d7d5');
    analysed(12, START_FEN, fenAfter('e2e4'));
    expect(mocks.explain.mock.lastCall![0]).toMatchObject({ theory: 'Königsbauer' });
  });

  test('der Zug der KI wartet, bis das Erklären abgebrochen ist', async () => {
    const ui = mount();
    await start(ui);
    let stopped = () => {};
    mocks.stop = () => new Promise<void>((r) => { stopped = r; });
    ui.tap('e2', 'e4');
    await flush();
    expect(mocks.ai).toHaveLength(0);
    stopped();
    await flush();
    expect(mocks.ai).toHaveLength(1);
  });

  test('Mattzug wird ohne Folgestellung erklärt', async () => {
    const moves = ['f2f3', 'e7e5', 'g2g4'];
    const ui = mount({ moves });
    await start(ui, 'color-b');
    ui.tap('d8', 'h4');
    await flush();
    expect(mocks.focus.at(-1)!.fens).toEqual([fenAfter(...moves)]);
    analysed(12, fenAfter(...moves));
    expect(mocks.explain.mock.lastCall![0]).toMatchObject({ uci: 'd8h4', after: null });
    expect(ui.text('panel')).toContain('DH4#');
  });

  test('„erst nach der Partie“: keine Analyse während der Partie', async () => {
    const ui = mount();
    await start(ui, 'explain-after');
    ui.tap('e2', 'e4');
    await flush();
    await answer('e7e5');
    expect(mocks.focus).toHaveLength(0);
    expect(ui.text('panel')).toContain('nach der Partie');
  });

  test('Tipp zeigt Grund und Pfeil, ohne zu ziehen; nach dem Zug ist er weg', async () => {
    const ui = mount();
    await start(ui, 'explain-after');
    ui.act('hint').click();
    expect(ui.text('play-tip')).toContain('sucht');
    expect(mocks.focus.at(-1)!.fens).toEqual([START_FEN]);
    analysed(16, START_FEN);
    expect(ui.text('play-tip')).toContain('SF3');
    expect(ui.text('play-tip')).toContain('Der Springer greift E5 an.');
    expect(ui.root.querySelector('svg.arrows .arrow.best')).not.toBeNull();
    expect(saved().moves).toEqual([]);
    ui.tap('g1', 'f3');
    await flush();
    expect(ui.root.querySelector('svg.arrows')).toBeNull();
    expect(ui.q('[data-testid="play-tip"]').hidden).toBe(true);
  });

  test('fehlt die Begründung, nennt der Tipp nur den Zug der KI', async () => {
    mocks.suggest = vi.fn(() => null);
    const ui = mount();
    await start(ui);
    ui.act('hint').click();
    analysed(16, START_FEN);
    expect(ui.text('play-tip')).toContain('Tipp: SF3');
  });

  test('Tipp wartet auf Tiefe 16, nimmt nach 2 s Tiefe 12 und wird danach berichtigt', async () => {
    mocks.suggest = vi.fn((a) => ((a as PositionAnalysis).depth === 12
      ? { uci: 'g1f3', display: 'SF3', why: ['Flach.'] } : { uci: 'd2d4', display: 'D4', why: ['Tief.'] }));
    const ui = mount();
    await start(ui);
    ui.act('hint').click();
    analysed(12, START_FEN);
    expect(ui.text('play-tip')).toContain('sucht');
    await flush(2000);
    expect(ui.text('play-tip')).toContain('SF3');
    analysed(16, START_FEN);
    expect(ui.text('play-tip')).toContain('D4');
    expect(ui.root.querySelectorAll('svg.arrows .arrow')).toHaveLength(1);
  });

  test('offener Tipp ersetzt Umschalter und Erklärfeld; Schließen oder Ziehen bringt sie zurück', async () => {
    const ui = mount();
    await start(ui);
    const hidden = () => [ui.q('.play-tabs').hidden, ui.q('[data-testid="panel"]').hidden, ui.q('[data-testid="play-tip"]').hidden];
    expect(hidden()).toEqual([false, false, true]);
    ui.act('hint').click();
    expect(hidden()).toEqual([true, true, false]);
    ui.act('hint-close').click();
    expect(hidden()).toEqual([false, false, true]);
    ui.act('hint').click();
    ui.tap('e2', 'e4');
    await flush();
    expect(hidden()).toEqual([false, false, true]);
  });

  test('Tipp meidet die dritte Wiederholung, wenn man klar besser steht', async () => {
    mocks.suggest = vi.fn((a) => {
      const uci = (a as PositionAnalysis).lines[0].pv[0];
      return { uci, display: uci, why: ['x'] };
    });
    const moves = ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1'];
    // Die Grundstellung war schon zweimal da; Sg8 bringt sie zum dritten Mal.
    for (const [cp, want] of [[300, 'd7d5'], [20, 'f6g8']] as const) {
      mocks.cache.clear();
      const ui = mount({ moves });
      await start(ui, 'color-b', 'explain-after');
      ui.act('hint').click();
      const fen = fenAfter(...moves);
      const line = (multipv: number, uci: string, value: number) => ({ multipv, depth: 16, score: { kind: 'cp', value }, pv: [uci] });
      const a = { fen, depth: 16, lines: [line(1, 'f6g8', cp), line(2, 'd7d5', cp - 10)] };
      mocks.cache.set(`${fen}|16`, a);
      mocks.focus.at(-1)!.onUpdate(a, true);
      expect(ui.text('play-tip')).toContain(`Tipp: ${want}`);
      ui.s.unmount();
    }
  });

  test('im KI-Umschalter spricht die Überschrift den Spieler an; Drohpfeil nur, wenn er zur Stellung passt', async () => {
    mocks.explain = vi.fn((i) => ({
      ...explanation('Fehler'),
      threat: (i as { uci: string }).uci === 'e2e4' ? { from: 'd7', to: 'd5' } : { from: 'e4', to: 'd5' },
    }));
    const ui = mount();
    await start(ui);
    ui.tap('e2', 'e4');
    await flush();
    await answer('d7d5');
    analysed(12, START_FEN, fenAfter('e2e4'), fenAfter('e2e4', 'd7d5'));
    const arrow = () => ui.root.querySelector('svg.arrows .arrow.threat');
    expect(ui.q('[data-testid="panel"]').dataset.reply).toBe('Was die KI darauf spielen kann');
    expect(arrow()).toBeNull(); // die KI hat schon geantwortet
    ui.act('show-ki').click();
    expect(ui.q('[data-testid="panel"]').dataset.reply).toBe('Was du jetzt spielen kannst');
    expect(arrow()).not.toBeNull();
    ui.act('hint').click();
    expect(arrow()).toBeNull();
    ui.act('hint').click();
    expect(arrow()).not.toBeNull();
    ui.act('show-own').click();
    expect(arrow()).toBeNull();
  });
});

describe('Ausfälle und Aufräumen', () => {
  test('KI startet nicht: klare Meldung, ziehen und neu starten möglich', async () => {
    let ok = false;
    const fake = fakeEngine(() => (ok ? Promise.resolve() : Promise.reject(new Error('x'))));
    const ui = mount(undefined, fake);
    await start(ui);
    expect(ui.text('play-status')).toContain('KI ist ausgefallen');
    ui.tap('e2', 'e4');
    await flush();
    expect(saved().moves).toEqual(['e2e4']);
    ok = true;
    ui.act('retry-engine').click();
    await flush();
    expect(mocks.ai).toHaveLength(1);
    await answer('e7e5');
    expect(ui.text('play-status')).toContain('Du bist am Zug');
  });

  test('createEngine wirft, KI-Zug schlägt fehl oder ist unmöglich', async () => {
    const thrower = { engine: fakeEngine().engine, create: vi.fn(() => { throw new Error('x'); }) };
    const a = mount(undefined, thrower as unknown as ReturnType<typeof fakeEngine>);
    await start(a);
    expect(a.text('play-status')).toContain('ausgefallen');
    a.s.unmount();
    for (const bad of [() => mocks.ai.at(-1)!.reject(new Error('x')), () => mocks.ai.at(-1)!.resolve('e2e4'), () => mocks.ai.at(-1)!.resolve(null)]) {
      const ui = mount();
      await start(ui);
      ui.tap('e2', 'e4');
      await flush();
      bad();
      await flush(PAUSE);
      expect(ui.text('play-status')).toContain('ausgefallen');
      expect(ui.fake.engine.dispose).toHaveBeenCalled();
      expect(saved().moves).toEqual(['e2e4']);
      ui.s.unmount();
    }
  });

  test('antwortet die KI nie, kommt die Meldung nach einer Frist', async () => {
    const ui = mount();
    await start(ui);
    ui.tap('e2', 'e4');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(ui.text('play-status')).toContain('ausgefallen');
  });

  test('war die App im Hintergrund, beginnt die Frist beim Zurückkehren neu', async () => {
    const ui = mount();
    await start(ui);
    ui.tap('e2', 'e4');
    await flush(15_000);
    document.dispatchEvent(new Event('visibilitychange')); // sichtbar
    await flush(15_000);
    expect(ui.text('play-status')).toContain('denkt nach');
    // Eingefroren: Der Zeitgeber kommt viel zu spät und noch vor visibilitychange.
    vi.setSystemTime(Date.now() + 600_000);
    await flush(10_000);
    expect(ui.text('play-status')).toContain('denkt nach');
    await answer('e7e5');
    expect(saved().moves).toEqual(['e2e4', 'e7e5']);
  });

  test('Verlassen beendet alles; späte Rückmeldungen ändern nichts', async () => {
    const ui = mount();
    await start(ui);
    ui.tap('e2', 'e4');
    await flush();
    ui.s.unmount();
    expect(ui.fake.engine.dispose).toHaveBeenCalledTimes(1);
    await answer('e7e5');
    expect(vi.getTimerCount()).toBe(0);
    expect(saved().moves).toEqual(['e2e4']);
    expect(ui.root.childElementCount).toBe(0);
    const again = mount();
    again.act('resume').click();
    await flush();
    expect(mocks.ai.at(-1)!.fen).toBe(fenAfter('e2e4')); // KI holt ihren Zug nach
  });

  test('Verlassen, bevor die KI bereit ist', async () => {
    let ready = () => {};
    const ui = mount(undefined, fakeEngine(() => new Promise<void>((r) => { ready = r; })));
    await start(ui, 'color-b');
    expect(ui.text('play-status')).toContain('KI startet');
    ui.s.unmount();
    ready();
    await flush();
    expect(mocks.ai).toHaveLength(0);
  });
});
