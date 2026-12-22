import type { PositionAnalysis } from '../../src/explain/types';
import { explainMove, type ExplainInput } from '../../src/explain/explain';

const FEN = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
const AFTER = 'rnbqkbnr/pppp1ppp/8/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 1 2';
const an = (fen: string, value: number, pv: string): PositionAnalysis =>
  ({ fen, depth: 12, lines: [{ multipv: 1, depth: 12, score: { kind: 'cp', value }, pv: pv.split(' ') }] });
/** 1.e4 e5 2.DH5 mit den echten Regeln. */
const dh5 = (more: Partial<ExplainInput>) => explainMove({
  fen: FEN, uci: 'd1h5', before: an(FEN, 34, 'g1f3 b8c6 f1b5'), after: an(AFTER, 40, 'b8c6 f1c4 g7g6 h5f3'),
  prev: { uci: 'e7e5', captured: null }, history: ['e2e4', 'e7e5'], level: 'einsteiger', ...more,
})!;
const ATTACK = 'Die Dame greift den ungedeckten Bauern auf E5 an und zielt auf F7.';

test.each(['einsteiger', 'fortgeschritten', 'stark'] as const)('2.DH5 als Theorie sagt, warum: %s', (level) => {
  const e = dh5({ theory: 'Wayward Queen Attack', hideBetter: true, level });
  expect(e.title).toBe('Theoriezug');
  expect(e.short).toContain(`${ATTACK} Einen Nachteil gibt es: Die Dame kommt früh heraus.`);
  expect(e.short).not.toMatch(/bewertet|erwartet/);
  expect(e.short.length).toBeLessThanOrEqual(200);
  expect(e.why[1]).toBe(ATTACK);
  expect(e.why[2]).toMatch(/^Einen Nachteil gibt es: Die Dame kommt früh heraus.* Meist entwickelt man zuerst Springer und Läufer/);
});

test('2.DH5 ohne Theorie: der Nachteil führt, der Angriff steht nur daneben', () => {
  const e = dh5({});
  expect(e.title).toBe('Ungenau');
  expect(e.short).toMatch(/^Die Dame kommt früh heraus.* Besser war SF3\.$/);
  expect(e.why).toContain(`Immerhin: ${ATTACK} Das wiegt den Nachteil aber nicht auf.`);
});
