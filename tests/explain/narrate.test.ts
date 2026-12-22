import { Chess } from 'chess.js';
import { balance, balanceSentence, followLine, narrateLine, pieces } from '../../src/explain/narrate';

/** Spielt englische SAN nach; wirft bei illegalen Zügen, prüft also Stellung und Züge mit. */
function uci(fen: string, sans: string): string[] {
  const c = new Chess(fen);
  return sans.split(' ').filter(Boolean).map((s) => { const m = c.move(s); return m.from + m.to + (m.promotion ?? ''); });
}
const after = (sans: string): string => { const c = new Chess(); sans.split(' ').forEach((s) => c.move(s)); return c.fen(); };
const tell = (fen: string, sans: string, max = 10): string[] => narrateLine(fen, uci(fen, sans), max);

test('Dame schlägt den hängenden Läufer: Zugfolge mit Bilanz', () => {
  expect(tell(after('d4 d5 Nc3 Qd6 Bf4'), 'Qxf4 Nxd5 Qd6 e4 c6')).toEqual([
    'Schwarz schlägt mit der Dame den Läufer auf F4 (DxF4).',
    'Weiß schlägt mit dem Springer den Bauern auf D5 (SxD5).',
    'Danach zieht Schwarz die Dame nach D6 (DD6).',
    'Weiß zieht den Bauern nach E4 (E4).',
    'Dann spielt Schwarz den Bauern nach C6 (C6).',
  ]);
  expect(tell(after('d4 d5 Nc3 Qd6 Bf4'), 'Qxf4 Nxd5 Qd6 e4').at(-1))
    .toBe('Am Ende dieser Folge hat Schwarz einen Läufer gewonnen und dafür nur einen Bauern gegeben.');
});

test('Königsjagd: ausweichen nur, wenn alle Züge Königszüge sind; dazwischenstellen', () => {
  const out = tell(after('e4 e5 Nf3 f6 Nxe5 fxe5'), 'Qh5+ Ke7 Qxe5+ Kf7 Bc4+ d5 Bxd5+ Kg6');
  expect(out.slice(0, 8)).toEqual([
    'Weiß gibt mit der Dame auf H5 Schach (DH5+).',
    'Schwarz geht mit dem König nach E7 aus dem Schach (KE7).',
    'Weiß schlägt mit der Dame den Bauern auf E5 und gibt dabei Schach (DxE5+).',
    'Der schwarze König muss nach F7 ausweichen (KF7).',
    'Weiß gibt mit dem Läufer auf C4 Schach (LC4+).',
    'Schwarz stellt den Bauern auf D5 dazwischen (D5).',
    'Weiß schlägt mit dem Läufer den Bauern auf D5 und gibt dabei Schach (LxD5+).',
    'Schwarz geht mit dem König nach G6 aus dem Schach (KG6).',
  ]);
});

test.each([
  ['k', '4k3/8/8/8/8/8/4r3/4K3 w - - 0 1', 'Kxe2', 'Weiß schlägt mit dem König den Turm auf E2 (KxE2).'],
  ['q', '4k3/8/8/8/3q4/8/8/B3K3 b - - 0 1', 'Qxa1+', 'Schwarz schlägt mit der Dame den Läufer auf A1 und gibt dabei Schach (DxA1+).'],
  ['r', '4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1', 'Rxd5', 'Weiß schlägt mit dem Turm die Dame auf D5 (TxD5).'],
  ['b', '4k3/8/8/3b4/8/1N6/8/4K3 b - - 0 1', 'Bxb3', 'Schwarz schlägt mit dem Läufer den Springer auf B3 (LxB3).'],
  ['n', '4k3/8/3p4/8/4N3/8/8/4K3 w - - 0 1', 'Nxd6+', 'Weiß schlägt mit dem Springer den Bauern auf D6 und gibt dabei Schach (SxD6+).'],
  ['p', '4k3/8/8/3r4/4P3/8/8/4K3 w - - 0 1', 'exd5', 'Weiß schlägt mit dem Bauern den Turm auf D5 (exD5).'],
  ['Rochade kurz', '4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'O-O', 'Weiß rochiert kurz (O-O).'],
  ['Rochade lang mit Schach', 'r3k3/8/8/8/8/8/8/3K4 b q - 0 1', 'O-O-O+', 'Schwarz rochiert lang und gibt dabei Schach (O-O-O+).'],
  ['Umwandlung', '8/P7/8/8/8/8/k7/4K3 w - - 0 1', 'a8=N', 'Weiß verwandelt den Bauern auf A8 in einen Springer (A8=S).'],
  ['Schlagen, Umwandlung, Schach', '3rk3/4P3/8/8/8/8/8/4K3 w - - 0 1', 'exd8=Q+',
    'Weiß schlägt den Turm auf D8, verwandelt den Bauern in eine Dame und gibt dabei Schach (exD8=D+).'],
  ['en passant', '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'exd6', 'Weiß schlägt den Bauern auf D5 im Vorbeigehen (en passant) (exD6).'],
  ['Springerschach', '4k3/8/8/3N4/8/8/8/4K3 w - - 0 1', 'Nc7+', 'Weiß gibt mit dem Springer auf C7 Schach (SC7+).'],
  ['Matt', '6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1', 'Ra8#', 'Weiß setzt mit dem Turm auf A8 matt (TA8#).'],
  ['Matt durch Schlagen', 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', 'Qxf7#',
    'Weiß schlägt mit der Dame den Bauern auf F7 und setzt damit matt (DxF7#).'],
  ['Abzugsschach', '4k3/8/8/8/4N3/8/8/4RK2 w - - 0 1', 'Nc5+', 'Weiß zieht den Springer nach C5 und deckt damit ein Schach auf (SC5+).'],
  ['Doppelschach', '4k3/8/8/8/4N3/8/8/4RK2 w - - 0 1', 'Nf6+', 'Weiß gibt mit dem Springer auf F6 Doppelschach (SF6+).'],
  ['Patt', '7k/8/8/6Q1/8/8/8/K7 w - - 0 1', 'Qg6', 'Weiß zieht die Dame nach G6, und Schwarz ist patt (DG6).'],
] as const)('ein Zug: %s', (_n, fen, san, text) => expect(tell(fen, san)[0]).toBe(text));

test('Zurückschlagen', () => {
  expect(tell(after('e4 e5 Nf3 Nc6 Bb5 a6'), 'Bxc6 dxc6')).toEqual([
    'Weiß schlägt mit dem Läufer den Springer auf C6 (LxC6).',
    'Schwarz schlägt mit dem Bauern zurück und nimmt den Läufer auf C6 (dxC6).',
  ]);
});

test('der König muss ausweichen und hat mehrere Felder', () => {
  expect(tell('4k3/8/8/8/8/8/8/K3R3 b - - 0 1', 'Kd7')[0]).toBe('Der schwarze König muss ausweichen und geht nach D7 (KD7).');
});

test('keine Bilanz mitten im Tausch', () => {
  const out = tell(after('e4 e5 Nf3 Nc6 Bb5 a6'), 'Bxc6');
  expect(out).toHaveLength(1);
  // Der Zug davor war ein Schlagen: 'Schwarz gewinnt einen Läufer' wäre irreführend.
  expect(tell(after('e4 e5 Nf3 Nc6 Bb5 a6 Bxc6'), 'dxc6 O-O')).toHaveLength(2);
});

test('illegale, kurze und leere Folgen', () => {
  const start = new Chess().fen();
  expect(narrateLine(start, [], 4)).toEqual([]);
  expect(narrateLine('Unsinn', ['e2e4'], 4)).toEqual([]);
  expect(narrateLine(start, ['e2e5'], 4)).toEqual([]);
  expect(narrateLine(start, ['e2e4', 'e2e4', 'x'], 4)).toEqual(['Weiß zieht den Bauern nach E4 (E4).']);
  expect(narrateLine(start, uci(start, 'e4 e5 Nf3 Nc6 Bb5'), 2)).toHaveLength(2);
  expect(followLine('Unsinn', [], 'w')).toBeNull();
});

test('Bilanz: Umwandlung und Qualität', () => {
  const promo = balance('8/P7/8/8/8/8/k7/4K3 w - - 0 1', 'Q7/8/8/8/8/8/k7/4K3 b - - 0 1', 'w');
  expect(promo.value).toBe(8);
  expect(balanceSentence(promo, 'w')).toBe('Am Ende dieser Folge hat Weiß eine neue Dame bekommen.');
  const quality = balance('4k3/8/8/8/8/8/8/R3K1b1 w - - 0 1', '4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'w');
  expect(balanceSentence(quality, 'w')).toBe('Am Ende dieser Folge hat Weiß die Qualität verloren (Turm gegen Läufer).');
  expect(pieces(['q', 'p', 'p', 'r'])).toBe('eine Dame, einen Turm und zwei Bauern');
});
