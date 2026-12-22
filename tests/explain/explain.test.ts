import { Chess } from 'chess.js';
import type { Score } from '../../src/engine/uci';
import { explainMove, suggestMove, type ExplainInput } from '../../src/explain/explain';
import { narrateLine } from '../../src/explain/narrate';
import { play } from '../../src/explain/position';
import { materialReasons } from '../../src/explain/rules/material';
import { openingReasons } from '../../src/explain/rules/opening';
import { tacticReasons } from '../../src/explain/rules/tactics';
import type { MoveContext, PositionAnalysis, Reason } from '../../src/explain/types';

vi.mock('../../src/explain/rules/material', () => ({ materialReasons: vi.fn() }));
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

const DEV = reason('develops', 'good', 35, 'Der Springer kommt ins Spiel.', { squares: ['f3'], term: 'entwicklung' });
const CENTER = reason('center', 'good', 40, 'Der Bauer besetzt das Zentrum.', { squares: ['e4'], term: 'zentrum' });
const WEAK = reason('king-weak', 'bad', 60, 'Der König wird geschwächt.', { squares: ['e1'] });
const HANG = reason('hangs-piece', 'bad', 85, 'Der Bauer auf G4 geht verloren.', { squares: ['g4'], term: 'ungedeckt' });

beforeEach(() => {
  for (const rule of [materialReasons, tacticReasons, openingReasons]) vi.mocked(rule).mockReset().mockReturnValue([]);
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
  test('Nachteil: für Einsteiger weg, sonst als Preis', () => {
    rules({ e2e4: [CENTER, WEAK] });
    const at = (level: ExplainInput['level']) => explain(START, 'e2e4', [[cp(30), 'e2e4']], [cp(-30), 'e7e5'], { level });
    expect(at('einsteiger').why.join()).not.toContain(WEAK.text);
    expect(at('fortgeschritten').why).toEqual([CENTER.text, `Das hat aber seinen Preis. ${WEAK.text} Etwas Besseres sieht die KI hier aber nicht.`]);
    expect(at('fortgeschritten').short).toBe(CENTER.text);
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

  test('schlechte Gründe führen, Gutes nur untergeordnet', () => {
    rules({ g2g4: [CENTER, HANG], e2e4: [DEV] });
    vi.mocked(narrateLine).mockReturnValue(['Schwarz spielt D5.']);
    const e = bad();
    expect(e).toMatchObject({
      title: 'Patzer', refutation: ['Schwarz spielt D5.'], threat: { from: 'd7', to: 'd5' }, squares: ['g4'],
      better: { uci: 'e2e4', display: 'E4', why: [DEV.text] },
    });
    expect(e.why).toEqual([HANG.text, `Immerhin: ${CENTER.text} Das wiegt den Nachteil aber nicht auf.`]);
    expect(e.short).toBe(`${HANG.text} Besser war E4.`);
    expect(e.glossary.map((g) => g.term)).toEqual(['ungedeckt', 'zentrum', 'entwicklung']);
    expect(narrateLine).toHaveBeenCalledWith(fenAfter(START, 'g2g4'), ['d7d5', 'h2h3'], 4);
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
    const e = bad();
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
  });
  test('schon verloren: kein Lob', () => {
    const e = explain(FOOL, 'g2g4', [[mate(-5), 'e2e4']], [mate(1), 'd8h4'], { level: 'fortgeschritten' });
    expect(e.title).toBe('Schon verloren');
    expect(e.short).toContain('Weiß war schon vorher nicht mehr zu retten');
    rules({ g2g4: [reason('mate', 'bad', 100, 'Schwarz setzt mit DH4 matt.')] });
    const f = explain(FOOL, 'g2g4', [[cp(-2000), 'e2e4']], [mate(1), 'd8h4'], { level: 'fortgeschritten' });
    expect(f.why.join(' ')).not.toMatch(/für gut|seinen Preis/);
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
    rules({ g2g4: [CENTER, HANG] });
    const e = explain(START, 'g2g4', [[cp(30), 'e2e4']], [cp(250), 'd7d5'], { theory: 'Grob-Angriff' });
    expect(e).toMatchObject({ title: 'Theoriezug', refutation: null, threat: null, verdict: { category: 'good', special: null } });
    expect(e.why[0]).toBe('Das ist Eröffnungstheorie: Grob-Angriff.');
    expect(e.why).toContain(`Das hat aber seinen Preis. ${HANG.text}`);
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
