import { Chess } from 'chess.js';
import { buildContext } from '../../src/explain/position';
import { positionalReasons } from '../../src/explain/rules/positional';
import type { Reason } from '../../src/explain/types';

/** Dieselbe Stellung mit vertauschten Farben. */
function flipFen(fen: string): string {
  const swap = (s: string): string => s.replace(/[a-z]/gi, (x) => (x === x.toLowerCase() ? x.toUpperCase() : x.toLowerCase()));
  const [b, t, c, e, h, n] = fen.split(' ');
  const rights = swap(c).split('').sort().join('');
  return [b.split('/').reverse().map(swap).join('/'), t === 'w' ? 'b' : 'w', rights, e, h, n].join(' ');
}
const flipUci = (u: string): string => u.replace(/[1-8]/g, (r) => String(9 - Number(r)));

function run(fen: string, uci: string, pv: string[] = []): Reason[] {
  expect(new Chess(fen).fen()).toBe(fen);
  const ctx = buildContext(fen, uci, pv);
  expect(ctx).not.toBeNull();
  return positionalReasons(ctx!);
}
/** Regeln für Weiß; prüft nebenbei, dass Schwarz spiegelbildlich dasselbe bekommt. */
function both(fen: string, uci: string, pv: string[] = []): Reason[] {
  const white = run(fen, uci, pv);
  const black = run(flipFen(fen), flipUci(uci), pv.map(flipUci));
  const key = (r: Reason): string => `${r.kind} ${r.polarity} ${r.weight}`;
  expect(black.map(key)).toEqual(white.map(key));
  for (const r of white) {
    expect(r.weight).toBeGreaterThanOrEqual(10);
    expect(r.weight).toBeLessThanOrEqual(30);
  }
  return white;
}
const kinds = (r: Reason[]): string[] => r.map((x) => x.kind);

describe('Turm und Linien', () => {
  test('offene Linie', () => expect(both('4k3/pp3ppp/8/8/8/8/PP3PPP/R5K1 w - - 0 20', 'a1d1')).toEqual([expect.objectContaining({
    kind: 'rook-file', term: 'offene-linie', text: 'Der Turm kommt auf die offene D-Linie: Dort steht kein Bauer im Weg.',
  })]));
  test('halboffene Linie mit Ziel', () => expect(both('4k3/pp3ppp/3p4/8/8/8/PP3PPP/R5K1 w - - 0 20', 'a1d1')[0].text)
    .toBe('Der Turm kommt auf die halboffene D-Linie: Dort steht kein eigener Bauer im Weg, und er greift den Bauern auf D6 an.'));
  test('schon auf offener Linie: nichts Neues', () => expect(kinds(both('6k1/pp3ppp/8/8/8/8/PP3PPP/3R2K1 w - - 0 20', 'd1e1'))).not.toContain('rook-file'));
  test('eigener Bauer im Weg', () => expect(kinds(both('4k3/pp3ppp/8/8/8/3P4/PP3PPP/R5K1 w - - 0 20', 'a1d1'))).not.toContain('rook-file'));
  test('Schlagen öffnet die Linie für den Turm', () => expect(both('4k3/pp4pp/6p1/7P/8/8/PP4P1/4K2R w - - 0 20', 'h5g6'))
    .toContainEqual(expect.objectContaining({ kind: 'opens-file', text: 'Die H-Linie wird frei für den Turm auf H1: Dort steht kein eigener Bauer mehr im Weg.' })));
});

describe('Freibauer', () => {
  test('wird vom Gegner geschlagen: kein Lob', () => expect(both('4k3/2p5/8/1B1P4/8/8/8/4K3 w - - 0 40', 'd5d6')).toEqual([]));
  test('entsteht durch Schlagen', () => {
    const r = both('6k1/8/2p5/8/3PN3/8/8/6K1 w - - 0 40', 'e4c5');
    expect(kinds(r)).not.toContain('passed-pawn');
    expect(both('6k1/8/2p5/4N3/3P4/8/8/6K1 w - - 0 40', 'e5c6')).toContainEqual(expect.objectContaining({
      kind: 'passed-pawn', squares: ['d4'],
      text: 'Der Bauer auf D4 ist jetzt ein Freibauer: Vor ihm steht auf seiner Linie und den Linien daneben kein gegnerischer Bauer mehr.',
    }));
  });
  test('in der Eröffnung ist ein neuer Freibauer nicht der Grund für den Zug', () => {
    expect(run('rnb1kb1r/1p3ppp/p3P3/3p2B1/3N4/q7/P1PQ2PP/1R2KB1R b Kkq - 0 12', 'f7e6')).toEqual([]);
    expect(kinds(run('rnb1kb1r/pp3ppp/4pn2/2pp4/3P1B2/2P1PN2/Pq1N1PPP/1R1QKB1R b Kkq - 1 7', 'b2a2'))).not.toContain('passed-pawn');
  });
  test('rückt vor', () => {
    expect(both('6k1/8/8/3P4/8/8/8/3K4 w - - 0 40', 'd5d6')[0].text).toBe('Der Freibauer rückt vor. Bis zur Umwandlung fehlen ihm noch 2 Felder.');
    expect(both('6k1/8/3P4/8/8/8/8/3K4 w - - 0 40', 'd6d7')[0].text).toBe('Der Freibauer rückt vor. Bis zur Umwandlung fehlt ihm nur noch ein Feld.');
  });
  test('geht erst etwas später verloren: auch kein Lob', () => {
    const fen = '8/pp3pkp/6p1/3P4/8/1P3P2/P4KPP/8 w - - 0 30';
    expect(kinds(both(fen, 'd5d6'))).toContain('passed-pawn-advance');
    expect(both(fen, 'd5d6', ['g7f6', 'f2g3', 'f6e6', 'g3g4', 'e6d6'])).toEqual([]);
  });
  test('wird einfach geschlagen: kein Lob', () => expect(both('8/3k4/8/3P4/8/8/8/3K4 w - - 0 40', 'd5d6')).toEqual([]));
  test('Umwandlung gehört anderen Regeln', () => expect(kinds(both('8/3P2k1/8/8/8/8/8/3K4 w - - 0 40', 'd7d8q'))).not.toContain('passed-pawn-advance'));
});

describe('Bauernbild', () => {
  const RUY = 'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4';
  test('Doppelbauer beim Gegner nach dem Zurückschlagen', () => expect(both(RUY, 'b5c6', ['d7c6'])).toEqual([expect.objectContaining({
    kind: 'opp-doubled', polarity: 'good', minLevel: 'fortgeschritten', term: 'doppelbauer',
    text: 'Nach dxC6 hat Schwarz einen Doppelbauern auf der C-Linie: Diese Bauern können sich nicht gegenseitig decken.',
  })]));
  test('ohne Hauptvariante keine Behauptung', () => expect(both(RUY, 'b5c6')).toEqual([]));
  test('eigener Doppelbauer', () => {
    const fen = 'r1bqkbnr/1ppp1ppp/p1B5/4p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 0 4';
    expect(both(fen, 'd7c6')).toEqual([expect.objectContaining({ kind: 'own-doubled', polarity: 'bad' })]);
  });
  test('nur vorübergehend verdoppelt', () => {
    const fen = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    expect(both(fen, 'e4d5', ['d8d5', 'b1c3'])).toEqual([]);
    const sicilian = 'rnbqkbnr/pp2pppp/3p4/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3';
    expect(both(sicilian, 'd2d4', ['c5d4', 'f3d4'])).toEqual([]);
  });
  test('isolierter Bauer', () => {
    const fen = '4k3/pp3ppp/4p3/2p5/3P4/4P3/PP3PPP/4K3 b - - 0 20';
    const r = both(fen, 'c5d4', ['e3d4']);
    expect(r).toContainEqual(expect.objectContaining({ kind: 'opp-isolated', squares: ['d4'], text: 'Nach exD4 hat Weiß einen isolierten Bauern auf D4: Kein Bauer daneben kann ihn decken.' }));
  });
});

describe('Königsschutz', () => {
  const FEN = 'r2q1rk1/ppp2ppp/2np1n2/4p3/4P1b1/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 9';
  test('G-Bauer verlässt den König', () => {
    const fen = 'r2q1rk1/ppp2ppp/2np1n2/4p3/4P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 9';
    expect(both(fen, 'g2g4')).toContainEqual(expect.objectContaining({ kind: 'king-shield', polarity: 'bad' }));
    expect(kinds(both(fen, 'h2h3'))).not.toContain('king-shield');
  });
  test('beim Gegner nach gxF3', () => {
    const c = new Chess(FEN); c.move('Nd5');
    expect(run(c.fen(), 'g4f3', ['g2f3'])).toContainEqual(expect.objectContaining({
      kind: 'opp-king-shield', polarity: 'good', text: 'Nach gxF3 fehlt der Bauer auf G2 vor dem weißen König, und der König hat weniger Schutz.',
    }));
  });
  test('ohne Damen kein Thema', () =>
    expect(kinds(both('5rk1/ppp2ppp/8/8/8/8/PPP2PPP/5RK1 w - - 0 25', 'g2g4'))).not.toContain('king-shield'));
});

describe('Aktivität, Vorposten, Läufer', () => {
  test('Springer aktiver', () => {
    const r = both('6k1/5ppp/8/8/8/8/N4PPP/6K1 w - - 0 30', 'a2c3');
    expect(r).toEqual([expect.objectContaining({ kind: 'active-piece', minLevel: 'fortgeschritten', text: 'Der Springer auf C3 steht jetzt aktiver: Er hat dort 8 mögliche Züge, vorher waren es 3.' })]);
  });
  test('kleiner Unterschied: nichts', () => expect(both('6k1/5ppp/8/8/8/2N5/5PPP/6K1 w - - 0 30', 'c3d5')).toEqual([]));
  test('Vorposten', () => {
    const good = both('6k1/pp3ppp/8/8/2P5/2N5/5PPP/6K1 w - - 0 30', 'c3d5');
    expect(good).toContainEqual(expect.objectContaining({ kind: 'outpost', minLevel: 'stark', squares: ['d5', 'c4'] }));
    expect(kinds(both('6k1/ppp2ppp/8/8/2P5/2N5/5PPP/6K1 w - - 0 30', 'c3d5'))).not.toContain('outpost');
  });
  test('eingesperrter Läufer', () => {
    expect(both('6k1/5ppp/8/4P3/8/P5P1/1BP5/6K1 w - - 0 30', 'c2c3')).toContainEqual(expect.objectContaining({
      kind: 'bad-bishop', minLevel: 'stark',
      text: 'Der eigene Läufer auf B2 wird eingeengt: 4 eigene Bauern stehen auf seiner Feldfarbe, und er hat nur noch 2 Züge.',
    }));
    // hatte schon vorher kaum Züge
    expect(kinds(both('6k1/8/8/3p1p2/3P4/P3P3/1B3PP1/6K1 w - - 0 30', 'f2f4'))).not.toContain('bad-bishop');
  });
});

test('Patt und Matt: keine Stellungssätze', () => {
  expect(run('7k/5Q2/8/8/8/8/8/K5R1 w - - 0 50', 'f7f8')).toEqual([]);
});
