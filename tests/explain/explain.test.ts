import { Chess } from 'chess.js';
import type { Score } from '../../src/engine/uci';
import { explainMove, suggestMove, type ExplainInput } from '../../src/explain/explain';
import { narrateLine } from '../../src/explain/narrate';
import { play } from '../../src/explain/position';
import { fallbackReason, materialReasons, missedReason } from '../../src/explain/rules/material';
import { openingReasons } from '../../src/explain/rules/opening';
import { tacticReasons } from '../../src/explain/rules/tactics';
import type { MoveContext, PositionAnalysis, Reason } from '../../src/explain/types';

vi.mock('../../src/explain/rules/material', () => ({ materialReasons: vi.fn(), missedReason: vi.fn(), fallbackReason: vi.fn() }));
vi.mock('../../src/explain/rules/tactics', () => ({ tacticReasons: vi.fn() }));
vi.mock('../../src/explain/rules/opening', () => ({ openingReasons: vi.fn() }));
vi.mock('../../src/explain/rules/positional', () => ({ positionalReasons: vi.fn(() => []) }));
vi.mock('../../src/explain/narrate', () => ({ narrateLine: vi.fn() }));

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const SCHOLAR = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
const FOOL = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2';
const STALE = '7k/8/6K1/5Q2/8/8/8/8 w - - 0 1';
const cp = (value: number): Score => ({ kind: 'cp', value });
const mate = (value: number): Score => ({ kind: 'mate', value });

function an(fen: string, ...lines: [Score, string][]): PositionAnalysis {
  return {
    fen, depth: 12,
    lines: lines.map(([score, line], i) => {
      const pv = line ? line.split(' ') : [];
      const c = new Chess(fen);
      for (const m of pv) if (!play(c, m)) throw new Error(`illegal: ${m}`);
      return { multipv: i + 1, depth: 12, score, pv };
    }),
  };
}
function fenAfter(fen: string, uci: string): string {
  const c = new Chess(fen);
  if (!play(c, uci)) throw new Error(`illegal: ${uci}`);
  return c.fen();
}
/** `a` = [Bewertung aus Sicht des Gegners, Antwort-Variante], null = Partieende. */
function input(fen: string, uci: string, b: [Score, string][], a: [Score, string] | null, more: Partial<ExplainInput> = {}): ExplainInput {
  return {
    fen, uci, before: an(fen, ...b), after: a && an(fenAfter(fen, uci), a),
    prev: null, history: null, level: 'einsteiger', ...more,
  };
}
const explain = (...args: Parameters<typeof input>) => explainMove(input(...args))!;
const reason = (kind: string, polarity: 'good' | 'bad', weight: number, text: string, more: Partial<Reason> = {}): Reason =>
  ({ kind, polarity, weight, text, squares: [], ...more });
/** Gründe je Zug. */
function rules(map: Record<string, Reason[]>, rule = materialReasons): void {
  vi.mocked(rule).mockImplementation((ctx: MoveContext) => map[ctx.uci] ?? []);
}

const DEV = reason('develops', 'good', 35, 'Der Springer kommt ins Spiel: Das ist Entwicklung.', { squares: ['f3'], term: 'entwicklung' });
const CENTER = reason('center', 'good', 40, 'Der Bauer besetzt das Zentrum.', { squares: ['e4'], term: 'zentrum' });
const WEAK = reason('king-weak', 'bad', 60, 'Der König wird geschwächt.', { squares: ['e1'] });
const HANG = reason('hangs-piece', 'bad', 85, 'Der Bauer auf G4 ist ungedeckt und geht verloren.', { squares: ['g4'], term: 'ungedeckt' });

beforeEach(() => {
  for (const rule of [materialReasons, tacticReasons, openingReasons]) vi.mocked(rule).mockReset().mockReturnValue([]);
  for (const rule of [missedReason, fallbackReason]) vi.mocked(rule).mockReset().mockReturnValue(null);
  vi.mocked(narrateLine).mockReset().mockReturnValue([]);
});

describe('gute Züge', () => {
  test('stärkster Grund zuerst, höchstens zwei, Glossar, kein „besser“', () => {
    rules({ e2e4: [DEV, reason('x', 'good', 10, 'Kleinkram.')] });
    rules({ e2e4: [CENTER] }, openingReasons);
    const e = explain(START, 'e2e4', [[cp(30), 'e2e4 e7e5']], [cp(-30), 'e7e5']);
    expect(e).toMatchObject({ title: 'Bester Zug', why: [CENTER.text, DEV.text], better: null, refutation: null, threat: null, squares: ['e4', 'f3'] });
    expect(e.short).toBe(`${CENTER.text} ${DEV.text}`);
    expect(e.glossary.map((g) => g.term)).toEqual(['zentrum', 'entwicklung']);
  });
  test('doppelte Gründe nur einmal, minLevel beachtet', () => {
    rules({ e2e4: [CENTER, { ...CENTER, weight: 20, text: 'Noch einmal.' }, reason('deep', 'good', 90, 'Tief.', { minLevel: 'stark' })] });
    const at = (level: ExplainInput['level']) => explain(START, 'e2e4', [[cp(30), 'e2e4']], [cp(-30), 'e7e5'], { level });
    expect(at('einsteiger').why).toEqual([CENTER.text]);
    expect(at('fortgeschritten').why).toEqual([CENTER.text]);
    expect(at('fortgeschritten').glossary).toEqual([]);
    expect(at('stark').why.slice(0, 2)).toEqual(['Tief.', CENTER.text]);
  });
  test('Nachteil des KI-Zugs: für Einsteiger weg, sonst als Preis', () => {
    rules({ e2e4: [CENTER, WEAK] });
    const at = (level: ExplainInput['level']) => explain(START, 'e2e4', [[cp(30), 'e2e4']], [cp(-30), 'e7e5'], { level });
    expect(at('einsteiger').why.join()).not.toContain(WEAK.text);
    expect(at('fortgeschritten').why).toEqual([CENTER.text, `Einen Nachteil gibt es: ${WEAK.text} Etwas Besseres sieht die KI hier aber nicht.`]);
    expect(at('fortgeschritten').short).toBe(CENTER.text);
  });
  test('großer Nachteil eines Zugs, den die KI nicht wählt: auch für Einsteiger', () => {
    const TRADE = reason('bad-trade', 'bad', 85, 'Weiß gibt den Turm für einen Bauern.');
    rules({ d2d4: [CENTER, TRADE] });
    const say = (loss: number) => explain(START, 'd2d4', [[cp(30), 'e2e4']], [cp(loss - 30), 'd7d5']).why.at(-1);
    expect(say(30)).toBe(`Einen Nachteil gibt es: ${TRADE.text} Laut KI kostet der Zug trotzdem kaum etwas.`);
    // Gleich gut, aber nicht der Zug der KI: nicht behaupten, es gebe nichts Besseres.
    expect(say(0)).not.toContain('Etwas Besseres sieht die KI hier aber nicht');
  });
  describe('nichts spricht für den Zug: Der Nachteil steht vorn, auch im kurzen Text', () => {
    const EARLY = reason('queen-early', 'bad', 42, 'Die Dame kommt früh heraus. Meist entwickelt man zuerst Springer und Läufer.');
    const at = (uci: string, loss: number, more: Partial<ExplainInput> = {}) =>
      explain(START, uci, [[cp(30), 'e2e4']], [cp(loss - 30), 'e7e5'], more);
    test.each(['einsteiger', 'fortgeschritten', 'stark'] as const)('%s', (level) => {
      rules({ d2d4: [EARLY], e2e4: [EARLY] });
      const say = `${EARLY.text} Laut KI kostet der Zug trotzdem kaum etwas.`;
      const e = at('d2d4', 30, { level });
      expect(e.why[0]).toBe(say);
      expect(e.why[1]).toContain('Die KI bewertet die Stellung danach');
      expect(e.short.startsWith(say)).toBe(true);
      expect(e.why.join()).not.toContain('Einen Nachteil gibt es');
      // Der beste Zug der KI widerlegt den kleinen Grundsatz (5…A6 im Najdorf): nichts vorhalten.
      expect(at('e2e4', 0, { level }).why.join()).not.toContain(EARLY.text);
      rules({ e2e4: [WEAK] });
      expect(at('e2e4', 0, { level }).why[0]).toBe(`${WEAK.text} Etwas Besseres sieht die KI hier aber nicht.`);
    });
    test('Theorie, die der KI nicht gefällt', () => {
      rules({ d2d4: [EARLY] });
      const e = at('d2d4', 90, { theory: 'Testzug', hideBetter: true });
      expect(e.why.slice(0, 2)).toEqual(['Das ist Eröffnungstheorie: Testzug.', EARLY.text]);
      expect(e.short).toBe(`Das ist Eröffnungstheorie: Testzug. ${EARLY.text} Die KI zieht hier einen anderen Zug vor.`);
    });
    test('ein Angriff als Vorzug: beides steht im kurzen Text', () => {
      rules({ d2d4: [EARLY] });
      vi.mocked(fallbackReason).mockReturnValue(reason('attacks-piece', 'good', 33, 'Die Dame greift E5 an.'));
      const e = at('d2d4', 90, { theory: 'Testzug', hideBetter: true });
      expect(e.why.slice(1, 3)).toEqual(['Die Dame greift E5 an.', `Einen Nachteil gibt es: ${EARLY.text}`]);
      expect(e.short).toContain('Die Dame greift E5 an. Einen Nachteil gibt es: Die Dame kommt früh heraus.');
    });
  });
  test('guter Zug oder Theorie: keine Warnung vor einer hängenden Figur (Damengambit)', () => {
    for (const kind of ['hangs-piece', 'ignores-hanging', 'removes-defender', 'stays-hanging']) {
      rules({ e2e4: [CENTER, { ...HANG, kind }], d2d4: [{ ...HANG, kind }] });
      const good = explain(START, 'e2e4', [[cp(30), 'e2e4']], [cp(-30), 'e7e5'], { level: 'stark' });
      expect(good.why.join()).not.toContain(HANG.text);
      const theory = explain(START, 'd2d4', [[cp(30), 'e2e4']], [cp(60), 'e7e5'], { level: 'stark', theory: 'Gambit' });
      expect(theory.why.join()).not.toContain(HANG.text);
    }
  });
  test('die Materialregeln bekommen die Bewertung aus Sicht des Ziehenden', () => {
    explain(START, 'g2g4', [[cp(30), 'e2e4 e7e5']], [cp(250), 'd7d5']);
    const calls = vi.mocked(materialReasons).mock.calls;
    expect(calls.find(([c]) => c.uci === 'g2g4')![1]).toEqual(cp(-250));
    expect(calls.find(([c]) => c.uci === 'e2e4')![1]).toEqual(cp(30));
    expect(vi.mocked(missedReason).mock.calls[0][2]).toEqual(cp(30));
  });
  test('bloßer Angriff entfällt, wenn ein anderer Grund ihn schon nennt', () => {
    const fork = reason('fork', 'good', 76, 'Das ist eine Gabel: Der Springer greift gleichzeitig den Turm auf A1 und den Turm auf E1 an.');
    rules({ e2e4: [fork, reason('net-material', 'good', 66, 'Der Springer greift den Turm auf A1 an.')] });
    expect(explain(START, 'e2e4', [[cp(30), 'e2e4']], [cp(-30), 'e7e5']).why).toEqual([fork.text]);
  });
  test('ein Gewinn, der schon vorher drohte, steht hinter dem eigenen Grund', () => {
    const KEEPS = reason('keeps-winning', 'good', 60, 'Weiß gewinnt laut KI den Turm auf A8.');
    const why = () => explain(START, 'e2e4', [[cp(30), 'e2e4']], [cp(-30), 'e7e5']).why;
    rules({ e2e4: [KEEPS, reason('small', 'good', 24, 'Eigener Grund.'), reason('x', 'good', 20, 'Kleinkram.')] });
    expect(why()).toEqual(['Eigener Grund.', KEEPS.text]);
    rules({ e2e4: [KEEPS] });
    expect(why()).toEqual([KEEPS.text]);
    vi.mocked(fallbackReason).mockReturnValue(reason('supports-piece', 'good', 33, 'Der Turm deckt E4.'));
    expect(why()).toEqual(['Der Turm deckt E4.', KEEPS.text]);
  });
  test('Glossar: nur Begriffe, die im Text vorkommen', () => {
    rules({ e2e4: [reason('x', 'good', 50, 'Der Bauer rückt vor.', { term: 'zentrum' })] });
    expect(explain(START, 'e2e4', [[cp(30), 'e2e4']], [cp(-30), 'e7e5']).glossary).toEqual([]);
  });
  test.each([
    ['Das ist ein Doppelangriff.', ['gabel']], ['Das ist eine Gabel.', ['gabel']],
    ['Der Turm kommt auf die offene E-Linie.', ['offene-linie']],
    // „Offene Linie: kein Bauer“ würde dem Satz widersprechen.
    ['Der Turm kommt auf die halboffene E-Linie.', []],
    ['Weiß darf nicht mehr rochieren.', ['rochade']],
    ['Der Bauer steht im Zentrum und ist isoliert.', ['zentrum', 'isolani']],
  ])('Glossar zu: %s', (text, terms) => {
    rules({ e2e4: [reason('x', 'good', 50, text)] });
    expect(explain(START, 'e2e4', [[cp(30), 'e2e4']], [cp(-30), 'e7e5']).glossary.map((g) => g.term)).toEqual(terms);
  });
  test('dieselbe Deckung aus zwei Regeln steht nur einmal da', () => {
    const fen = fenAfter(fenAfter(START, 'e2e4'), 'e7e5');
    const both = 'Der Springer kommt ins Spiel und deckt den Bauern auf E5.';
    rules({ b8c6: [reason('defends-piece', 'good', 35, 'Der Springer deckt jetzt den Bauern auf E5, der vorher in Gefahr war.', { squares: ['e5'] })] });
    rules({ b8c6: [reason('develops', 'good', 30, both, { squares: ['c6'] })] }, openingReasons);
    const c = fenAfter(fen, 'g1f3');
    expect(explain(c, 'b8c6', [[cp(-30), 'b8c6']], [cp(30), 'f1b5']).why).toEqual([both]);
  });
  test('Rückfall ohne Gründe', () => {
    const e = explain(START, 'e2e4', [[cp(30), 'e2e4']], [cp(-30), 'e7e5 g1f3']);
    expect(e.why).toEqual([
      'Die KI findet hier keinen besseren Zug.',
      'Die KI bewertet die Stellung danach mit +0,3: Weiß steht etwas besser.',
      'Die KI erwartet danach: 1… E5 2. SF3.',
    ]);
    expect(e.short.length).toBeLessThanOrEqual(200);
  });
  test('Stufe stark: Zahlen aus Sicht Weiß und Variante, auch für Schwarz', () => {
    const fen = fenAfter(START, 'e2e4');
    rules({ e7e5: [CENTER] });
    const e = explain(fen, 'e7e5', [[cp(-30), 'e7e5']], [cp(40), 'g1f3 b8c6'], { level: 'stark' });
    expect(e.why).toEqual([CENTER.text, 'Bewertung aus Sicht von Weiß: vorher +0,3, danach +0,4.', 'Die KI erwartet danach: 2. SF3 SC6.']);
  });
  test('einziger Zug und erzwungener Zug', () => {
    const only = explain(START, 'e2e4', [[cp(0), 'e2e4'], [cp(-300), 'g2g4']], [cp(0), 'e7e5']);
    expect(only.title).toBe('Einziger Zug');
    expect(only.why[0]).toBe('Jeder andere Zug wäre laut KI deutlich schlechter.');
    const forced = explain('k7/8/1K6/8/8/8/8/7R b - - 0 1', 'a8b8', [[mate(-1), 'a8b8 h1h8']], [mate(1), 'h1h8']);
    expect(forced.title).toBe('Erzwungen');
    expect(forced.short).toContain('nur diesen einen legalen Zug');
    expect(forced.better).toBeNull();
  });
  test('leere Variante', () => {
    const e = explain(START, 'e2e4', [[cp(0), 'e2e4']], [cp(0), '']);
    expect(e.why).toEqual(['Die KI findet hier keinen besseren Zug.', 'Die KI bewertet die Stellung danach mit 0,0: ausgeglichen.']);
  });
});

describe('schlechte Züge', () => {
  const bad = (more: Partial<ExplainInput> = {}) =>
    explain(START, 'g2g4', [[cp(30), 'e2e4 e7e5']], [cp(250), 'd7d5 h2h3'], more);

  test('Patzer: kein „Immerhin“ und keine kleinen Grundsätze neben dem echten Grund', () => {
    rules({ g2g4: [CENTER, HANG, reason('edge-pawn', 'bad', 34, 'Der Randbauer hilft nicht.')] });
    expect(bad().why).toEqual([HANG.text]);
  });
  test('schlechte Gründe führen, Gutes nur untergeordnet', () => {
    rules({ g2g4: [CENTER, HANG], e2e4: [DEV] });
    vi.mocked(narrateLine).mockReturnValue(['Schwarz spielt D5.']);
    const e = explain(START, 'g2g4', [[cp(30), 'e2e4 e7e5']], [cp(90), 'd7d5 h2h3']);
    expect(e).toMatchObject({
      title: 'Fehler', refutation: ['Schwarz spielt D5.'], threat: { from: 'd7', to: 'd5' }, squares: ['g4'],
      better: { uci: 'e2e4', display: 'E4', why: [DEV.text] },
    });
    expect(e.why).toEqual([HANG.text, `Immerhin: ${CENTER.text} Das wiegt den Nachteil aber nicht auf.`]);
    expect(e.short).toBe(`${HANG.text} Besser war E4.`);
    expect(e.glossary.map((g) => g.term)).toEqual(['ungedeckt', 'zentrum', 'entwicklung']);
    expect(narrateLine).toHaveBeenCalledWith(fenAfter(START, 'g2g4'), ['d7d5', 'h2h3'], 4, expect.objectContaining({ fen: START, uci: 'g2g4', prev: null }));
  });
  test('Rückfall: nüchtern, Variante als Widerlegung, ehrliche Begründung für den besseren Zug', () => {
    const e = bad();
    expect(e.why).toEqual([
      'Die Gewinnchance von Weiß sinkt laut KI von 53 % auf 28 %.', 'Die KI erwartet danach: 1… D5 2. H3.',
    ]);
    expect(e.refutation).toEqual(['Die KI erwartet danach: 1… D5 2. H3.']);
    expect(e.better!.why[0]).toBe('Die KI bewertet die Stellung danach mit +0,3: Weiß steht etwas besser.');
  });
  test('ein leichter Grund erklärt keinen Patzer allein', () => {
    rules({ g2g4: [reason('doubled', 'bad', 15, 'Das schwächt die Bauern.')] });
    // 25 Punkte Verlust: Der kleine Grundsatz wäre nur Ablenkung.
    expect(bad().why.join()).not.toContain('Das schwächt die Bauern.');
    expect(bad().squares).toEqual([]);
    const e = explain(START, 'g2g4', [[cp(30), 'e2e4']], [cp(150), 'd7d5 h2h3']);
    expect(e.title).toBe('Patzer');
    expect(e.why[0]).toContain('Gewinnchance');
    expect(e.why[2]).toBe('Dazu kommt: Das schwächt die Bauern.');
  });
  test('Grund, der auch für den gespielten Zug gilt, begründet nicht den besseren', () => {
    rules({ g2g4: [HANG, CENTER], e2e4: [CENTER] });
    expect(bad().better!.why.join()).not.toContain(CENTER.text);
  });
  test('Regeln bekommen für den besseren Zug dessen eigene Variante', () => {
    bad();
    const ctx = vi.mocked(materialReasons).mock.calls.map(([c]) => c);
    expect(ctx.find((c) => c.uci === 'e2e4')!.pv).toEqual(['e7e5']);
    expect(ctx.find((c) => c.uci === 'g2g4')!.pv).toEqual(['d7d5', 'h2h3']);
  });
  test('verpasster Gewinn: nur bei schlechten Zügen', () => {
    const MISSED = reason('missed-capture', 'bad', 84, 'Weiß konnte mit dem Turm den Springer auf D5 gewinnen.');
    vi.mocked(missedReason).mockReturnValue(MISSED);
    expect(bad().short).toBe(`${MISSED.text} Besser war E4.`);
    const fine = explain(START, 'd2d4', [[cp(30), 'e2e4']], [cp(-20), 'd7d5'], { level: 'stark' });
    expect(fine.why.join()).not.toContain(MISSED.text);
  });
  test('hideBetter: der bessere Zug wird nirgends genannt', () => {
    rules({ g2g4: [HANG], e2e4: [CENTER] });
    vi.mocked(missedReason).mockReturnValue(reason('missed-capture', 'bad', 84, 'Weiß konnte E4 spielen.'));
    const e = bad({ hideBetter: true });
    expect(e).toMatchObject({ title: 'Patzer', better: null, short: HANG.text, why: [HANG.text] });
    const t = bad({ hideBetter: true, theory: 'Grob-Angriff' });
    expect(t.short).toContain('Die KI zieht hier einen anderen Zug vor.');
    for (const x of [e, t]) expect(JSON.stringify(x)).not.toMatch(/E4|e2e4|Besser war/);
  });
  test('short: höchstens 200 Zeichen, das Wichtigste und der bessere Zug bleiben', () => {
    const first = 'Auf G4 ist der Bauer nicht sicher: Er ist ungedeckt, und Schwarz kann ihn mit dem Läufer schlagen.';
    const long = `${first} ${'Danach fällt auch noch der Rest der weißen Stellung auseinander. '.repeat(3).trim()}`;
    rules({ g2g4: [reason('hangs-piece', 'bad', 85, long), reason('x', 'bad', 70, `Zweitens. ${'Und noch viel mehr Text dazu. '.repeat(4).trim()}`)] });
    const e = bad();
    expect(e.short).toBe(`${first} Zweitens. Besser war E4.`);
    expect(e.short.length).toBeLessThanOrEqual(200);
    expect(e.why[0]).toBe(long);
  });
  test.each(['', ', den gespielten Zug mitgerechnet,'])('Widerlegung endet nicht mit einem Plus für den, der gepatzt hat%s', (more) => {
    rules({ g2g4: [HANG] });
    vi.mocked(narrateLine).mockReturnValue(['Schwarz spielt D5.', `Am Ende dieser Folge${more} hat Weiß einen Bauern gewonnen.`]);
    expect(bad().refutation).toEqual(['Schwarz spielt D5.', 'Die KI bewertet die Stellung danach mit −2,5: Schwarz steht deutlich besser.']);
  });
  test('ein Bauer allein erklärt keinen riesigen Verlust', () => {
    rules({ g2g4: [reason('hangs-piece', 'bad', 60, 'Ein Bauer geht verloren.')] });
    expect(explain(START, 'g2g4', [[cp(30), 'e2e4']], [cp(600), 'd7d5']).why[0]).toContain('Gewinnchance');
  });
  test('leere Variante: weder Widerlegung noch Pfeil', () => {
    expect(explain(START, 'g2g4', [[cp(30), 'e2e4']], [cp(250), '']))
      .toMatchObject({ title: 'Patzer', refutation: null, threat: null });
  });
});

describe('Matt und Remis', () => {
  test('Schachmatt', () => {
    const e = explain(SCHOLAR, 'h5f7', [[mate(1), 'h5f7']], null);
    expect(e).toMatchObject({ title: 'Schachmatt!', short: 'Schachmatt: Weiß gewinnt die Partie.', better: null, threat: null });
  });
  test('Matt verpasst, aber weiter auf Gewinn', () => {
    const e = explain(SCHOLAR, 'h5e5', [[mate(1), 'h5f7']], [cp(-1200), 'c6e5']);
    expect(e.title).toBe('Matt verpasst');
    expect(e.short).toContain('Weiß konnte laut KI sofort mattsetzen');
    expect(e.short).toContain('Weiß steht aber weiter auf Gewinn');
    expect(e.better).toMatchObject({ display: 'DxF7#', why: ['Das ist sofort Schachmatt.'] });
  });
  test('Matt zugelassen; ein Matt-Grund der Regeln ersetzt die Einleitung', () => {
    const run = () => explain(FOOL, 'g2g4', [[cp(-60), 'e2e4']], [mate(1), 'd8h4']);
    expect(run()).toMatchObject({ title: 'Lässt Matt zu', threat: { from: 'd8', to: 'h4' } });
    expect(run().short).toBe('Schwarz kann jetzt sofort mattsetzen. Besser war E4.');
    rules({ g2g4: [reason('mate', 'bad', 100, 'Schwarz setzt mit DH4 matt.')] });
    expect(run().why).toEqual(['Schwarz setzt mit DH4 matt.']);
    // Wer matt gesetzt wird, dem hilft kein anderer Grund und kein „Immerhin“.
    rules({ g2g4: [reason('mate', 'bad', 100, 'Schwarz setzt mit DH4 matt.'), HANG, CENTER] });
    expect(run().why).toEqual(['Schwarz setzt mit DH4 matt.']);
  });
  test('hoffnungslose Stellung: ein gleich schlechter Zug heißt nicht „Bester Zug“', () => {
    const at = (uci: string) => explain(START, uci, [[cp(-1500), 'e2e4']], [cp(1500), 'e7e5']).title;
    expect(at('d2d4')).toBe('Schon verloren');
    expect(at('e2e4')).toBe('Bester Zug');
  });
  test('schon verloren: kein Lob', () => {
    const e = explain(FOOL, 'g2g4', [[mate(-5), 'e2e4']], [mate(1), 'd8h4'], { level: 'fortgeschritten' });
    expect(e.title).toBe('Schon verloren');
    expect(e.short).toContain('Weiß war schon vorher nicht mehr zu retten');
    rules({ g2g4: [reason('mate', 'bad', 100, 'Schwarz setzt mit DH4 matt.')] });
    const f = explain(FOOL, 'g2g4', [[cp(-2000), 'e2e4']], [mate(1), 'd8h4'], { level: 'fortgeschritten' });
    expect(f.why.join(' ')).not.toMatch(/für gut|Nachteil/);
  });
  test('langsameres Matt', () => {
    const e = explain(SCHOLAR, 'h5e5', [[mate(1), 'h5f7']], [mate(-4), 'c6e5']);
    expect(e.title).toBe('Guter Zug');
    expect(e.short).toContain('Weiß setzt laut KI in 4 weiteren Zügen matt. Es ging aber schneller.');
  });
  test('Patt statt Matt', () => {
    rules({ f5f7: [CENTER] });
    const e = explain(STALE, 'f5f7', [[mate(1), 'f5f8']], null);
    expect(e.short).toMatch(/^Patt: Schwarz steht nicht im Schach/);
    expect(e.why).toHaveLength(2);
    expect(e.why.join()).not.toContain(CENTER.text);
    expect(e).toMatchObject({ title: 'Matt verpasst', refutation: null, threat: null, better: { display: 'DF8#' } });
  });
  test('Remis durch zu wenig Material', () => {
    const e = explain('4k3/8/8/8/8/8/4p3/4K3 w - - 0 1', 'e1e2', [[cp(0), 'e1e2']], null);
    expect(e).toMatchObject({ title: 'Bester Zug', short: 'Es ist zu wenig Material zum Mattsetzen übrig: Die Partie endet remis.' });
  });
});

describe('Theorie', () => {
  test('wird nie Fehler genannt, sagt aber die Vorliebe der KI', () => {
    rules({ g2g4: [CENTER, WEAK] });
    const e = explain(START, 'g2g4', [[cp(30), 'e2e4']], [cp(250), 'd7d5'], { theory: 'Grob-Angriff' });
    expect(e).toMatchObject({ title: 'Theoriezug', refutation: null, threat: null, verdict: { category: 'good', special: null } });
    expect(e.why[0]).toBe('Das ist Eröffnungstheorie: Grob-Angriff.');
    expect(e.why).toContain(`Einen Nachteil gibt es: ${WEAK.text}`);
    expect(e.short).toContain('Der Zug ist aber riskant: Die KI zieht hier E4 vor.');
    expect(e.short).toContain(CENTER.text);
    expect(JSON.stringify(e)).not.toMatch(/Patzer|Fehler|Ungenau/);
  });
  test('ohne deutlichen Verlust kein Zusatz', () => {
    rules({ e2e4: [CENTER] });
    const e = explain(START, 'e2e4', [[cp(30), 'e2e4']], [cp(-30), 'e7e5'], { theory: 'Königsbauer' });
    expect(e.short).toBe(`Das ist Eröffnungstheorie: Königsbauer. ${CENTER.text}`);
  });
});

describe('Vorschlag und Randfälle', () => {
  test('suggestMove: höchstens zwei Gründe', () => {
    rules({ e2e4: [CENTER, DEV, reason('x', 'good', 10, 'Mehr.')] });
    expect(suggestMove(an(START, [cp(30), 'e2e4 e7e5']), null, null, 'stark')).toEqual({ uci: 'e2e4', display: 'E4', why: [CENTER.text, DEV.text] });
  });
  test('suggestMove ohne Linien', () => {
    expect(suggestMove(an(START), null, null, 'stark')).toBeNull();
    expect(suggestMove(an(START, [cp(0), '']), null, null, 'stark')).toBeNull();
  });
  test('Umwandlung', () => {
    const fen = '8/P6k/8/8/8/8/8/K7 w - - 0 1';
    expect(suggestMove(an(fen, [cp(900), 'a7a8q h7g7']), null, null, 'einsteiger')!.display).toBe('A8=D');
    expect(explain(fen, 'a7a8q', [[cp(900), 'a7a8q']], [cp(-900), 'h7g7']).title).toBe('Bester Zug');
  });
  test('illegaler Zug oder keine Bewertung: nichts behaupten', () => {
    const base = input(START, 'e2e4', [[cp(30), 'e2e4']], [cp(-30), 'e7e5']);
    expect(explainMove({ ...base, uci: 'e2e5' })).toBeNull();
    expect(explainMove({ ...base, before: an(START) })).toBeNull();
    expect(explainMove({ ...base, uci: 'a2a3', after: { fen: '', depth: 0, lines: [] } })).toBeNull();
  });
});
