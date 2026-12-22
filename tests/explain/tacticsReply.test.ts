import { reasons } from './tacticsHelp';

// Weiß zieht harmlos oder falsch, Schwarz antwortet mit pv[0].
const BAD: [name: string, kind: string, fen: string, uci: string, pv: string, text: string][] = [
  ['Gabel', 'fork', '4k3/8/8/8/1n6/8/7P/R3K3 w - - 0 1', 'h2h3', 'b4c2 e1d2 c2a1',
    'Schwarz antwortet SC2+ mit einer Gabel: Der Springer auf C2 greift gleichzeitig den König auf E1 und den Turm auf A1 an.'],
  ['Fesselung', 'pin', '4kb2/8/8/8/8/2N5/7P/4K3 w - - 0 1', 'h2h3', 'f8b4',
    'Schwarz antwortet LB4 mit einer Fesselung: Der Springer auf C3 darf nicht wegziehen, weil sonst der Läufer auf B4 den König auf E1 angreifen würde.'],
  ['Spieß', 'skewer', 'r5k1/8/8/8/4K3/8/7P/4Q3 w - - 0 1', 'h2h3', 'a8e8 e4d3 e8e1',
    'Schwarz antwortet TE8+ mit einem Spieß: Der Turm auf E8 greift den König auf E4 an, und wenn der König wegzieht, kann der Turm die Dame auf E1 schlagen.'],
  ['Doppelschach', 'double-check', '4r1k1/8/8/4n3/8/8/7P/4K3 w - - 0 1', 'h2h3', 'e5f3 e1f2', ''],
  ['Mattdrohung', 'mate-threat', 'rnb1kbnr/pppp1ppp/5q2/4p3/4P3/2N5/PPPP1PPP/R1BQKBNR w KQkq - 0 3', 'a2a3', 'f8c5',
    'Schwarz antwortet LC5 und droht, mit DxF2# matt zu setzen.'],
  ['Narrenmatt', 'allows-mate', 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2', 'g2g4', 'd8h4',
    'Schwarz setzt mit DH4# sofort matt.'],
  ['Grundreihe frei', 'opens-back-rank', '4r1k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 'a1a7', 'e8e1',
    'Der Turm auf A1 gibt die Grundreihe frei, und Schwarz setzt mit TE1# matt.'],
  ['erzwungenes Matt', 'allows-forced-mate', '6q1/8/8/8/8/5k2/P7/7K w - - 0 1', 'a2a3', 'f3f2 h1h2 g8g2', ''],
];
describe.each([false, true])('beste Antwort, Farben getauscht: %s', (mirrored) => {
  test.each(BAD)('%s', (_n, kind, fen, uci, pv, text) => {
    const hit = reasons(fen, uci, pv, mirrored).find((r) => r.kind === kind && r.polarity === 'bad');
    expect(hit).toBeDefined();
    if (text && !mirrored) expect(hit!.text).toBe(text);
  });
});

test.each([
  ['Gabel ohne Gewinn', 'fork', '4k3/8/8/8/1n6/3B4/7P/R3K3 w - - 0 1', 'h2h3', 'b4c2 d3c2'],
  ['Matt war auch vorher da', 'opens-back-rank', '4r1k1/5ppp/8/8/8/8/R4PPP/6K1 w - - 0 1', 'a2a7', 'e8e1'],
  ['kein Matt, weil H3 frei ist', 'opens-back-rank', '4r1k1/5ppp/8/8/8/7P/5PP1/R5K1 w - - 0 1', 'a1a7', 'e8e1 g1h2'],
] as const)('kein falsches Motiv: %s', (_n, kind, fen, uci, pv) => {
  expect(reasons(fen, uci, pv).map((r) => r.kind)).not.toContain(kind);
});

test('ohne Variante keine Aussage über die Antwort', () => {
  expect(reasons('4r1k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 'a1a7')).toEqual([]);
});

test('Taktik, die schon vor dem Zug ging, zählt nicht als sein Nachteil (unter 60)', () => {
  // LH3 mit Spieß war schon vor KF8 möglich.
  const old = reasons('4r1k1/pp1n1pp1/2p5/8/1P4r1/P5P1/2K5/5B2 b - - 0 26', 'g8f8', 'f1h3 g4g3 h3d7 e8e2').find((r) => r.kind === 'skewer');
  expect(old!.weight).toBeLessThan(60);
  // Die Gabel auf C2 geht erst, seit die Dame das Feld nicht mehr deckt.
  const fresh = reasons('4k3/8/8/8/1n6/8/3Q3P/R3K3 w - - 0 1', 'd2h6', 'b4c2 e1f2 c2a1').find((r) => r.kind === 'fork');
  expect(fresh!.weight).toBeGreaterThanOrEqual(60);
});
