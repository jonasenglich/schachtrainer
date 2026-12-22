import { mirrorFen, reasons } from './tacticsHelp';

type Case = [name: string, kind: string, fen: string, uci: string, pv: string, text: string];

const GOOD: Case[] = [
  ['Gabel', 'fork', 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'b5c7', 'e8d7 c7a8',
    'Das ist eine Gabel: Der Springer auf C7 greift gleichzeitig den König auf E8 und den Turm auf A8 an.'],
  ['Gabel ohne Variante', 'fork', 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'b5c7', '',
    'Das ist eine Gabel: Der Springer auf C7 greift gleichzeitig den König auf E8 und den Turm auf A8 an.'],
  ['Bauerngabel', 'fork', '4k3/8/2n1n3/8/3P4/8/8/3RK3 w - - 0 1', 'd4d5', 'e6d8 d5c6 d8c6',
    'Das ist eine Gabel: Der Bauer auf D5 greift gleichzeitig den Springer auf C6 und den Springer auf E6 an.'],
  ['Doppelangriff der Dame', 'fork', '4k3/8/8/8/7n/8/8/3QK3 w - - 0 1', 'd1a4', '',
    'Das ist ein Doppelangriff: Die Dame auf A4 greift gleichzeitig den König auf E8 und den Springer auf H4 an.'],
  ['Fesselung an den König', 'pin', '4k3/8/2n5/8/8/8/8/4KB2 w - - 0 1', 'f1b5', '',
    'Das ist eine Fesselung: Der Springer auf C6 darf nicht wegziehen, weil sonst der Läufer auf B5 den König auf E8 angreifen würde.'],
  ['Fesselung an die Dame', 'pin', '3qk3/8/5n2/8/8/8/8/2B1K3 w - - 0 1', 'c1g5', '',
    'Das ist eine Fesselung: Zieht der Springer auf F6 weg, kann der Läufer auf G5 die Dame auf D8 schlagen.'],
  ['Spieß', 'skewer', '4q3/8/8/4k3/8/8/8/R5K1 w - - 0 1', 'a1e1', 'e5d5 e1e8',
    'Das ist ein Spieß: Der Turm auf E1 greift den König auf E5 an, und wenn der König wegzieht, kann der Turm die Dame auf E8 schlagen.'],
  ['Abzugsangriff', 'discovered-attack', '3qk3/pp3p1p/8/8/8/3B4/PP3PPP/3QK3 w - - 0 1', 'd3b5', 'e8f8 d1d8',
    'Das ist ein Abzugsangriff: Der Läufer macht mit Schach den Weg frei, sodass die Dame auf D1 die Dame auf D8 angreift.'],
  ['Abzugsschach mit Beute', 'discovered-check', '4k3/1q6/8/8/4N3/8/8/4R1K1 w - - 0 1', 'e4c5', 'e8f8 c5b7',
    'Das ist ein Abzugsschach: Der Springer macht den Weg frei, sodass der Turm auf E1 Schach gibt, und gleichzeitig greift der Springer die Dame auf B7 an.'],
  ['Abzugsschach', 'discovered-check', '4k3/q7/8/8/4N3/8/8/4R1K1 w - - 0 1', 'e4c5', 'a7e7', ''],
  ['Doppelschach', 'double-check', '4k3/8/8/8/4N3/8/8/4R1K1 w - - 0 1', 'e4f6', 'e8f7',
    'Das ist ein Doppelschach: Der Turm auf E1 und der Springer auf F6 geben gleichzeitig Schach, deshalb muss der König ziehen.'],
  ['Mattdrohung', 'mate-threat', 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5Q2/PPPP1PPP/RNB1KBNR w KQkq - 2 3', 'f1c4', '',
    'Weiß droht jetzt, mit DxF7# matt zu setzen.'],
  ['Grundreihenmatt', 'back-rank-mate', '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'a1a8', '',
    'Weiß setzt mit TA8# matt: Der König auf G8 kommt nicht von der Grundreihe weg, weil eigene Figuren auf F7, G7 und H7 im Weg stehen.'],
  ['Grundreihenmatt, ein Fluchtfeld angegriffen', 'back-rank-mate', 'r1b1k1nr/pppp1ppp/2n5/4P3/8/2Q2N2/PqP1PPPP/RN2KB1R b KQkq - 0 8', 'b2c1', '',
    'Schwarz setzt mit DC1# matt: Der König auf E1 kommt nicht von der Grundreihe weg, weil eigene Figuren auf E2 und F2 im Weg stehen und D2 angegriffen ist.'],
  ['Matt', 'checkmate', '7k/8/5KQ1/8/8/8/8/8 w - - 0 1', 'g6g7', '', 'Weiß setzt mit DG7# matt.'],
  ['erzwungenes Matt', 'forced-mate', '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1', 'f6f7', 'h8h7 g1g7',
    'Weiß erzwingt damit das Matt in einem weiteren Zug: Nach KH7 folgt DG7#.'],
  ['Überlastung', 'overload', 'n2r2k1/5ppp/8/3n4/8/8/5PPP/R2R2K1 w - - 0 1', 'a1a8', 'd8a8 d1d5',
    'Das nutzt eine Überlastung aus: Der Turm auf D8 muss gleichzeitig A8 und den Springer auf D5 decken und schafft nur eines davon.'],
  ['Verteidiger weg', 'removes-defender', '6k1/5ppp/5n2/3r2B1/8/8/5PPP/3R2K1 w - - 0 1', 'g5f6', 'g7f6 d1d5',
    'Damit verschwindet ein Verteidiger: Der Springer auf F6 hat den Turm auf D5 gedeckt, und ohne diesen Schutz geht der Turm verloren.'],
];
const swapColours = (t: string): string => t.replace(/Weiß|Schwarz/g, (x) => (x === 'Weiß' ? 'Schwarz' : 'Weiß')).replace(/([A-H])([1-8])/g, (_, f: string, r: string) => f + (9 - Number(r)));

describe.each([false, true])('gespielter Zug, Farben getauscht: %s', (mirrored) => {
  test.each(GOOD)('%s', (_n, kind, fen, uci, pv, text) => {
    const hit = reasons(fen, uci, pv, mirrored).find((r) => r.kind === kind);
    expect(hit?.polarity).toBe('good');
    if (text) expect(hit!.text).toBe(mirrored ? swapColours(text) : text);
  });
});

const NOT: [name: string, kind: string, fen: string, uci: string, pv: string][] = [
  ['Springer wird geschlagen', 'fork', 'r2bk3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'b5c7', 'd8c7'],
  ['Springer hängt, ohne Variante', 'fork', 'r2bk3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'b5c7', ''],
  ['Ziele gedeckt und billiger', 'fork', '4k3/1p3p2/2n1n3/8/8/8/8/3RK3 w - - 0 1', 'd1d6', ''],
  ['Variante rettet beides', 'fork', 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'b5c7', 'e8d7 e1e2 a8a2 e2e1'],
  ['Verteidiger steht dazwischen', 'pin', '3qk3/4b3/5n2/8/8/8/8/2B1K3 w - - 0 1', 'c1g5', ''],
  ['Angreifer wird geschlagen', 'pin', '4k3/8/p1n5/8/8/8/8/4KB2 w - - 0 1', 'f1b5', ''],
  ['Fesselung bestand schon', 'pin', '4k3/8/2n5/1B6/8/8/8/4K3 w - - 0 1', 'b5a4', ''],
  ['gleiche Figur schlägt zurück', 'pin', '4k3/4r3/8/8/8/8/8/R5K1 w - - 0 1', 'a1e1', ''],
  ['vordere Figur weniger wert', 'skewer', '4k3/8/4n3/8/8/8/8/R5K1 w - - 0 1', 'a1e1', ''],
  ['hintere Figur gedeckt', 'skewer', '4r2r/8/8/4k3/8/8/8/R5K1 w - - 0 1', 'a1e1', ''],
  ['Ziel gedeckt', 'discovered-attack', '4k3/2p5/3n4/8/3N4/8/8/3RK3 w - - 0 1', 'd4f5', ''],
  ['Linie bleibt zu', 'discovered-attack', '3qk3/8/8/8/3R4/8/8/3QK3 w - - 0 1', 'd4d5', ''],
  ['Schach nur vom Springer', 'double-check', '4k3/8/8/8/4N3/8/8/3R2K1 w - - 0 1', 'e4f6', ''],
  ['Schach nur vom Turm', 'double-check', '4k3/8/8/8/4N3/8/8/4R1K1 w - - 0 1', 'e4c5', ''],
  ['F7 gedeckt genug', 'mate-threat', 'r1bqkb1r/pppp1ppp/2n4n/4p3/4P3/5Q2/PPPP1PPP/RNB1KBNR w KQkq - 2 3', 'f1c4', ''],
  ['Mattfigur hängt', 'mate-threat', 'r1bqkbnr/ppp2ppp/2np4/4p3/4P1b1/3B1Q2/PPPP1PPP/RNB1K1NR w KQkq - 2 3', 'd3c4', ''],
  ['Drohung bestand schon vor dem Schachgebot', 'mate-threat', '4k3/1b1Q4/8/8/8/5q2/8/6K1 b - - 0 1', 'e8d7', ''],
  ['Luftloch', 'back-rank-mate', '6k1/5pp1/7p/8/8/8/8/R5K1 w - - 0 1', 'a1a8', ''],
  ['Matt mit zwei Türmen, freie Fluchtfelder abgeschnitten', 'back-rank-mate', '6k1/1R6/8/8/8/8/8/R5K1 w - - 0 1', 'a1a8', ''],
  ['zwei Verteidiger', 'overload', 'n2r2k1/5ppp/4p3/3n4/8/8/5PPP/R2R2K1 w - - 0 1', 'a1a8', 'd8a8 d1d5 e6d5'],
  // Aus der Durchsicht: L auf F8 zieht mit Angriff des Turms auf die Dame weg, das ist keine Fesselung.
  ['Turm hinten greift die Dame selbst an', 'pin', 'r1bq1b1r/p3pk1p/2p2np1/4p3/8/2N5/PPP2PPP/R1BQK2R w KQ - 0 10', 'd1d8', 'c8f5 d8a8'],
  ['Abzugsschach sagt schon dasselbe', 'fork', 'rnbqkb1r/pppp1ppp/5n2/4N3/8/8/PPPPQPPP/RNB1KB1R w KQkq - 2 5', 'e5c6', 'f8e7 c6d8 e8d8'],
  ['zweite Figur könnte zurückschlagen', 'overload', 'n2r4/1k3ppp/8/3n4/8/8/5PPP/R2R2K1 w - - 0 1', 'a1a8', 'd8a8 d1d5'],
  ['Dame fällt durch den Abzug, nicht durch Überlastung', 'overload', '3r1k2/1p2b1r1/p1n5/3b1pNp/5P2/2P1B3/PP2B2P/R2QK1R1 b - - 5 26', 'd5a2', 'a1a2 d8d1 e1d1 e7g5'],
  ['Springer auf C3 kann den Gabelspringer abtauschen', 'fork', '3k4/4n2r/3p4/p4p1p/3q1B1P/1PN5/PP3PP1/R3K2R b - - 4 28', 'e7d5', 'f4g5 d8c8 a1d1 d4e5 e1f1 d5c3 b2c3'],
  ['ohne Variante', 'overload', 'n2r2k1/5ppp/8/3n4/8/8/5PPP/R2R2K1 w - - 0 1', 'a1a8', ''],
  ['zweiter Verteidiger bleibt', 'removes-defender', '3r2k1/5ppp/5n2/3r2B1/8/8/5PPP/3R2K1 w - - 0 1', 'g5f6', 'g7f6 d1d5 d8d5'],
  // Aus Partien gegen Stockfish: Das Ziel wird nur anderswo abgetauscht oder erst durch den Zug selbst angegriffen.
  ['Läufer wird später auf G7 getauscht', 'skewer', 'r2r2k1/2nq2b1/b6p/p1pNPpp1/P1P5/1Q3P2/1B5P/1B2RR1K b - - 0 29', 'a8b8', 'b3c2 c7d5 e5e6 d7e7 b2g7 g8g7'],
  ['Turm schlägt den Abzugsspringer', 'discovered-attack', '2k4r/pp2q3/2p3pp/2n2p2/3rPP2/PPN5/1BPPB2P/2KR3R w - - 0 23', 'c3d5', 'd4d5 e4d5'],
  ['Läufertausch statt Abzug', 'discovered-attack', 'rnbq1rk1/p1p1bpp1/1p2pn1p/3P4/3P3B/2N1PN2/PP3PPP/R2QKB1R b KQ - 0 8', 'f6d5', ''],
  ['Turm fällt durch den neuen Angriff', 'removes-defender', 'rn1qk1nr/pb1p1pp1/Pp1bp3/7p/2B1P3/R1N5/1PPP1PPP/2BQK1NR w Kkq - 1 8', 'a6b7', 'b8c6 b7a8q d8a8'],
  ['Turm zieht weg', 'removes-defender', '6k1/5ppp/5n2/3r2B1/8/8/5PPP/3R2K1 w - - 0 1', 'g5f6', 'd5d1'],
];
describe.each([false, true])('kein falsches Motiv, Farben getauscht: %s', (mirrored) => {
  test.each(NOT)('%s (%s)', (_n, kind, fen, uci, pv) => {
    expect(reasons(fen, uci, pv, mirrored).map((r) => r.kind)).not.toContain(kind);
  });
});

test('relative Fesselung und Überlastung erst für Fortgeschrittene', () => {
  expect(reasons('3qk3/8/5n2/8/8/8/8/2B1K3 w - - 0 1', 'c1g5')[0].minLevel).toBe('fortgeschritten');
  expect(reasons('4k3/8/2n5/8/8/8/8/4KB2 w - - 0 1', 'f1b5')[0].minLevel).toBeUndefined();
});
test('mirrorFen', () => expect(mirrorFen('r3k3/8/8/1N6/8/8/8/4K2R w K - 0 1')).toBe('4k2r/8/8/8/1n6/8/8/R3K3 b k - 0 1'));

test('Matt in mehreren Zügen zählt ab dem nächsten Zug', () => {
  // Legals Matt: vor LxF7+ sieht die KI Matt in 2, danach fehlt noch ein Zug.
  const fen = 'rn1qkbnr/ppp2p1p/3p2p1/4N3/2B1P3/2N5/PPPP1PPP/R1BbK2R w KQkq - 0 6';
  expect(reasons(fen, 'c4f7', 'e8e7 c3d5')[0].text).toBe('Weiß erzwingt damit das Matt in einem weiteren Zug: Nach KE7 folgt SD5#.');
});
