import { Chess } from 'chess.js';
import { buildContext } from '../../src/explain/position';
import { isOpening, openingReasons } from '../../src/explain/rules/opening';
import type { Reason } from '../../src/explain/types';

/** Spielt `sans` ab der Grundstellung und erklärt den letzten Zug. */
function last(sans: string): Reason[] {
  const c = new Chess();
  for (const s of sans.split(' ')) c.move(s);
  const h = c.history({ verbose: true });
  const m = h[h.length - 1];
  const uci = (x: typeof m): string => x.from + x.to + (x.promotion ?? '');
  return openingReasons(buildContext(m.before, uci(m), [], null, h.slice(0, -1).map(uci))!);
}
function at(fen: string, uci: string): Reason[] {
  expect(new Chess(fen).fen()).toBe(fen); // legal
  return openingReasons(buildContext(fen, uci, [])!);
}
const kinds = (r: Reason[]): string[] => r.map((x) => x.kind);
const texts = (r: Reason[]): string => r.map((x) => x.text).join(' ');

test.each([
  ['e4', 'Der Bauer besetzt das Zentrum und öffnet Linien für die Dame und den Läufer auf F1.'],
  ['e4 e5', 'Der Bauer besetzt das Zentrum und öffnet Linien für die Dame und den Läufer auf F8.'],
  ['e4 e5 Nf3', 'Der Springer kommt ins Spiel und greift den Bauern auf E5 an.'],
  ['e4 e5 Nf3 Nc6', 'Der Springer kommt ins Spiel und deckt den Bauern auf E5.'],
  ['e4 e5 Nf3 Nc6 Bc4', 'Der Läufer kommt ins Spiel und macht den Weg zur kurzen Rochade frei. Er zielt auf F7: Diesen Bauern deckt nur der König.'],
  ['e4 e5 Nf3 Nc6 Bc4 Nf6', 'Der Springer kommt ins Spiel und greift den Bauern auf E4 an.'],
  ['e4 e5 Nf3 Nc6 Bc4 Nf6 O-O', 'Die Rochade bringt den König aus der Mitte hinter seine Bauern, und der Turm kommt ins Spiel.'],
  ['d4 d5 c4', 'Der Bauer greift den Bauern auf D5 an.'],
  ['d4 Nf6 c4 g6', 'Der Bauer macht G7 für den Läufer auf F8 frei.'],
  ['e4 e6 d4 d5 e5', 'Der Bauer rückt im Zentrum vor.'],
  ['e4 e5 Nf3 d6 d4 exd4 Nxd4', 'Der Springer steht jetzt im Zentrum auf D4. Von dort wirkt er auf 8 Felder.'],
  ['e4 e5 Nf3 Nc6 Bb5 d6 O-O Bd7 d4 Nf6 Nc3 Be7 Re1 exd4 Nxd4 O-O', 'Die Rochade bringt den König aus der Mitte hinter seine Bauern, und der Turm kommt ins Spiel.'],
])('gut: %s', (moves, text) => expect(last(moves)).toEqual([expect.objectContaining({ polarity: 'good', text })]));

describe('Dame zu früh', () => {
  test.each(['e4 e5 Qh5', 'e4 e5 Nf3 Qf6', 'e4 d5 e5 d4 Qf3'])('%s', (m) => {
    const r = last(m).find((x) => x.kind === 'queen-early')!;
    expect(r.polarity).toBe('bad');
    expect(r.text).toContain('Meist entwickelt man zuerst');
  });
  test('nennt nur einen Angriff, der wirklich geht', () => {
    expect(texts(last('d4 d5 Qd3 Nf6 Nc3 Bg4'))).not.toContain('Dame kommt');
    // Abgelehntes Damengambit: Der Läufer auf G4 wäre durch den Springer F6 gedeckt
    expect(texts(last('d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 c6 e3 Bf5 Qf3'))).toContain('Die Dame kommt früh heraus und kann mit LG4 angegriffen werden.');
    // 2… SF6 griffe die Dame an, ließe aber E5 hängen: nicht empfehlen
    expect(texts(last('e4 e5 Qh5'))).not.toContain('kann mit');
  });
  test.each([
    ['Schlagen', 'e4 d5 exd5 Qxd5'],
    ['Zurückschlagen', 'e4 c5 d4 cxd4 Qxd4'],
    ['Weichen nach Angriff', 'e4 d5 exd5 Qxd5 Nc3 Qa5'],
    ['kleiner Schritt', 'e4 e5 Qe2'],
  ])('nicht bei: %s', (_n, m) => expect(kinds(last(m))).not.toContain('queen-early'));
});

describe('zweimal dieselbe Figur', () => {
  test.each(['d4 d5 Nc3 Nf6 Nb5', 'e4 e5 Nf3 Nc6 a3 Nb8'])('%s', (m) => expect(kinds(last(m))).toContain('moved-twice'));
  test.each([
    ['nach Angriff', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4'],
    ['Springer weicht', 'e4 Nf6 e5 Nd5'],
    ['Schlagen', 'e4 e5 Nf3 Nf6 Nxe5'],
    ['Zurückschlagen', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4'],
    ['echter Angriff auf F7', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5'],
  ])('nicht: %s', (_n, m) => expect(kinds(last(m))).not.toContain('moved-twice'));
  test('ohne Verlauf keine Behauptung', () => {
    const c = new Chess();
    for (const s of 'd4 d5 Nc3 Nf6'.split(' ')) c.move(s);
    expect(at(c.fen(), 'c3b5')).toEqual([]);
  });
});

test('Springer am Rand', () => {
  expect(last('e4 e5 Nh3')).toEqual([expect.objectContaining({
    kind: 'knight-edge', polarity: 'bad',
    text: 'Am Rand hat der Springer weniger Wirkung: Von H3 aus springt er auf höchstens 4 Felder, von F3 aus auf 8.',
  })]);
  expect(kinds(last('e4 e5 Nf3 Na6'))).toContain('knight-edge');
  expect(kinds(last('e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Na5'))).not.toContain('knight-edge'); // greift C4 an
});

test('Randbauer', () => {
  expect(kinds(last('e4 e5 a3'))).toEqual(['edge-pawn']);
  expect(kinds(last('e4 e5 Nf3 h6'))).toEqual(['edge-pawn']);
  expect(kinds(last('e4 e5 Nf3 Nc6 Bb5 a6'))).toEqual(['pawn-support']); // greift den Läufer an
});

describe('Königszug', () => {
  test.each([['e4 e5 Ke2', 'Weiß'], ['e4 e5 Nf3 Ke7', 'Schwarz']])('%s', (m, side) => {
    expect(texts(last(m))).toContain(`darf ${side} nicht mehr rochieren`);
  });
  test('Rochade schon verloren', () => expect(kinds(last('e4 e5 Ke2 Nc6 Ke1 Nf6 Ke2'))).not.toContain('loses-castling'));
  test('König schlägt', () => expect(kinds(last('e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7 Kxf7'))).not.toContain('loses-castling'));
  test('einziger Ausweg im Schach', () => {
    const fen = 'rnbqkbnr/ppp2ppp/8/8/8/5n2/PPPP1PPP/RNBQKB1R w KQkq - 0 5';
    expect(new Chess(fen).moves().some((s) => !s.startsWith('K'))).toBe(true); // hier ginge auch Schlagen
    expect(kinds(at(fen, 'e1e2'))).toContain('loses-castling');
  });
});

test('F-Bauer', () => {
  expect(texts(last('e4 e5 Nf3 f6'))).toContain('Der Bauernzug nach F6 öffnet die Diagonale zum eigenen König und nimmt dem Springer auf G8 das Feld F6.');
  expect(kinds(last('e4 e5 f3'))).toContain('weakens-king');
  expect(kinds(last('d4 d5 Nc3 Bg4 f3'))).not.toContain('weakens-king'); // greift den Läufer an
  expect(kinds(last('e4 e5 f4'))).not.toContain('weakens-king');
});

test('Figur, die sich einstellt, bekommt kein Entwicklungslob', () => {
  expect(kinds(last('e4 e5 Ba6'))).not.toContain('develops');
});

test('Matt und Endspiel: keine Eröffnungssätze', () => {
  expect(last('f3 e5 g4 Qh4#')).toEqual([]);
  expect(at('4k3/8/8/8/4p3/8/4P3/4K1N1 w - - 0 1', 'g1f3')).toEqual([]);
  expect(at('4k3/pp3ppp/8/8/8/8/PP3PPP/4K2R w K - 0 30', 'e1g1')).toEqual([]);
  expect(isOpening(new Chess())).toBe(true);
  expect(isOpening(new Chess('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 22'))).toBe(false);
});
