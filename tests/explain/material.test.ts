import { Chess } from 'chess.js';
import { buildContext, exchangeGain } from '../../src/explain/position';
import { materialReasons, realGain } from '../../src/explain/rules/material';
import type { MoveContext, Reason } from '../../src/explain/types';

const START = new Chess().fen();
/** Spielt `before` (SAN) ab `fen`, dann den Zug und die Hauptvariante; wirft bei illegalen Zügen. */
function reasons(fen: string, before: string, move: string, pv = ''): Reason[] {
  const c = new Chess(fen);
  let prev: MoveContext['prev'] = null;
  for (const s of before.split(' ').filter(Boolean)) {
    const m = c.move(s);
    prev = { uci: m.from + m.to + (m.promotion ?? ''), captured: m.captured ?? null };
  }
  const from = c.fen();
  const [first, ...rest] = [move, ...pv.split(' ').filter(Boolean)].map((s) => { const m = c.move(s); return m.from + m.to + (m.promotion ?? ''); });
  return materialReasons(buildContext(from, first, rest, prev)!);
}
const kinds = (rs: Reason[]): string[] => rs.map((r) => r.kind);
const text = (rs: Reason[], kind: string): string | undefined => rs.find((r) => r.kind === kind)?.text;

test('Läufer auf F4 übersehen, mit und ohne Hauptvariante', () => {
  const say = 'Auf F4 ist der Läufer nicht sicher: Er ist ungedeckt, und Schwarz kann ihn mit der Dame schlagen.';
  const rs = reasons(START, 'd4 d5 Nc3 Qd6', 'Bf4', 'Qxf4 Nxd5 Qd6 e4 c6');
  expect(rs[0]).toMatchObject({ kind: 'hangs-piece', polarity: 'bad', term: 'ungedeckt', text: say, squares: ['f4', 'd6'] });
  expect(rs[0].weight).toBeGreaterThanOrEqual(80);
  expect(rs[1]).toMatchObject({
    kind: 'net-material', polarity: 'bad',
    text: 'Am Ende dieser Folge hat Weiß einen Läufer verloren und dafür nur einen Bauern bekommen.',
  });
  expect(reasons(START, 'd4 d5 Nc3 Qd6', 'Bf4')[0].text).toBe(say);
});

test('Damiano: Zurückschlagen, aber drei Bauern für den Springer', () => {
  const rs = reasons(START, 'e4 e5 Nf3 f6 Nxe5', 'fxe5', 'Qh5+ Ke7 Qxe5+ Kf7 Bc4+ d5 Bxd5+ Kg6');
  expect(text(rs, 'recapture')).toBe('Schwarz schlägt zurück und holt sich den Springer auf E5.');
  expect(rs.find((r) => r.kind === 'net-material')).toMatchObject({
    polarity: 'bad', text: 'Mit dem Zug davor zusammengerechnet hat Schwarz drei Bauern gegen einen Springer getauscht.',
  });
});

test('Opfer, das sich in der Folge auszahlt', () => {
  const rs = reasons(START, 'e4 e5 Nf3 f6', 'Nxe5', 'fxe5 Qh5+ Ke7 Qxe5+ Kf7 Bc4+ d5 Bxd5+ Kg6');
  expect(rs[0]).toMatchObject({ kind: 'sacrifice', polarity: 'good' });
  expect(rs.every((r) => r.polarity === 'good')).toBe(true);
});

test.each([
  ['Bauer', '4k3/8/8/3p4/8/8/3R4/4K3 w - - 0 1', 'Rxd5', 'Weiß gewinnt den Bauern auf D5: Er war ungedeckt.'],
  ['Springer', '4k3/8/8/3n4/8/8/3R4/4K3 w - - 0 1', 'Rxd5', 'Weiß gewinnt den Springer auf D5: Er war ungedeckt.'],
  ['Läufer', '4k3/3r4/8/8/3B4/8/8/4K3 b - - 0 1', 'Rxd4', 'Schwarz gewinnt den Läufer auf D4: Er war ungedeckt.'],
  ['Turm', '4k3/7p/8/3r4/8/1B6/P7/4K3 w - - 0 1', 'Bxd5', 'Weiß gewinnt den Turm auf D5: Er war ungedeckt.'],
  ['Dame', '4k3/7p/4n3/8/3Q4/8/P7/4K3 b - - 0 1', 'Nxd4', 'Schwarz gewinnt die Dame auf D4: Sie war ungedeckt.'],
])('gewinnt umsonst: %s', (_n, fen, move, say) => {
  const rs = reasons(fen, '', move);
  expect(rs[0]).toMatchObject({ kind: 'wins-material', polarity: 'good', text: say });
});

test('gefesselter Verteidiger kann nicht zurückschlagen', () => {
  const rs = reasons('4k3/4n3/8/3p4/8/1B6/8/4R1K1 w - - 0 1', '', 'Bxd5');
  expect(rs[0].text).toBe('Weiß gewinnt den Bauern auf D5, denn Schwarz kann nicht zurückschlagen.');
});

test('gleicher Tausch und ausgeglichenes Zurückschlagen', () => {
  const spanish = 'e4 e5 Nf3 Nc6 Bb5 a6';
  const trade = reasons(START, spanish, 'Bxc6', 'dxc6 O-O');
  expect(kinds(trade)).toContain('equal-trade');
  expect(text(trade, 'equal-trade')).toBe('Weiß tauscht den Läufer gegen den Springer auf C6, das ist ein gleichwertiger Tausch.');
  expect(trade.some((r) => r.polarity === 'bad')).toBe(false);
  expect(reasons(START, `${spanish} Bxc6`, 'dxc6', 'O-O')[0].text).toContain('Schwarz schlägt zurück');
});

test('Figur für einen Bauern', () => {
  const rs = reasons('4k3/6p1/7p/8/8/8/3B4/4K3 w - - 0 1', '', 'Bxh6', 'gxh6 Kf2');
  expect(rs[0]).toMatchObject({
    kind: 'bad-trade', polarity: 'bad', text: 'Weiß gibt den Läufer für einen Bauern: Schwarz kann auf H6 mit dem Bauern zurückschlagen.',
  });
});

test.each([
  ['stellt die Dame in den Bauern', '4k3/8/4p3/8/8/8/3Q4/3RK3 w - - 0 1', 'Qd5', 'exd5 Rxd5', 'hangs-piece',
    'Auf D5 ist die Dame nicht sicher: Schwarz kann sie mit dem Bauern schlagen, und der ist weniger wert.'],
  ['übersieht die alte Drohung', '4k3/7p/8/8/1b6/8/3R3P/4K1N1 w - - 0 1', 'Nf3', 'Bxd2+ Nxd2', 'ignores-hanging',
    'Der Turm auf D2 war schon vorher in Gefahr, und der Zug hilft ihm nicht: Schwarz kann ihn mit dem Läufer schlagen, und der ist weniger wert.'],
  ['nimmt die Deckung weg', '3rk3/8/8/8/3N4/5N2/8/6K1 w - - 0 1', 'Nh4', 'Rxd4', 'removes-defender',
    'Der Springer deckt den Springer auf D4 jetzt nicht mehr: Er ist ungedeckt, und Schwarz kann ihn mit dem Turm schlagen.'],
  ['öffnet die Linie', '3rk3/8/8/3N4/8/8/8/3Q2K1 w - - 0 1', 'Nf4', 'Rxd1+', 'hangs-piece',
    'Nach diesem Zug hängt die Dame auf D1: Sie ist ungedeckt, und Schwarz kann sie mit dem Turm schlagen.'],
])('%s', (_n, fen, move, pv, kind, say) => {
  for (const line of [pv, '']) {
    const rs = reasons(fen, '', move, line);
    expect(rs[0]).toMatchObject({ kind, polarity: 'bad', text: say });
  }
});

test('gedeckte Figur hängt nicht', () => {
  expect(reasons('3rk3/8/8/8/3N4/5N2/8/6K1 w - - 0 1', '', 'Kg2').filter((r) => r.polarity === 'bad')).toEqual([]);
});

test('hängt nur scheinbar: Matt oder etwas Größeres als Antwort', () => {
  // Turm schlägt auf D4, dann setzt Weiß auf der Grundreihe matt.
  const mate = '3r2k1/5ppp/8/8/3N4/8/6PP/4R1K1 w - - 0 1';
  expect(realGain(new Chess(mate.replace(' w ', ' b ')).fen(), 'd4')).toBe(0);
  expect(reasons(mate, '', 'h3').some((r) => r.polarity === 'bad')).toBe(false);
  // Schlägt der Turm auf D4, nimmt der Läufer auf G2 die Dame auf C6.
  const bigger = '3rk3/7p/2q5/8/3N4/6P1/P5B1/6K1 b - - 0 1';
  expect(exchangeGain(bigger, 'd4', 'b')).toBe(3);
  expect(realGain(bigger, 'd4')).toBe(0);
});

test('erst einen Bauern nehmen und dafür eine Figur verlieren ist kein Gewinn', () => {
  const rs = reasons('3rk3/7p/8/p7/3N4/8/7P/R5K1 w - - 0 1', '', 'Rxa5', 'Rxd4 Kf2 Ke7');
  expect(rs[0].kind).toBe('ignores-hanging');
  expect(rs.some((r) => r.polarity === 'good')).toBe(false);
});

test('Hauptvariante schlägt nicht: keine Aussage über eine hängende Figur', () => {
  const rs = reasons(START, 'd4 d5 Nc3 Qd6', 'Bf4', 'Nc6 Bxd6');
  expect(kinds(rs)).not.toContain('hangs-piece');
});

test('rettet und deckt eine angegriffene Figur', () => {
  expect(reasons('3rk3/8/8/8/3N4/8/8/6K1 w - - 0 1', '', 'Nf3')[0]).toMatchObject({
    kind: 'rescues-piece', polarity: 'good', text: 'Weiß bringt den Springer in Sicherheit: Auf D4 war er in Gefahr.',
  });
  expect(reasons('3rk3/8/8/8/3N4/8/4P3/6K1 w - - 0 1', '', 'e3')[0]).toMatchObject({
    kind: 'defends-piece', polarity: 'good', text: 'Der Bauer deckt jetzt den Springer auf D4, der vorher in Gefahr war.',
  });
  // Nichts war in Gefahr: keine Rettung.
  expect(reasons(START, '', 'Nf3')).toEqual([]);
});

test('Folge endet mitten im Tausch oder mit hängender Figur: kein falscher Gewinn', () => {
  // Schwarz hat gerade geschlagen, Weiß nimmt gleich zurück.
  expect(reasons(START, 'd4', 'e5', 'e4 exd4').some((r) => r.kind === 'net-material')).toBe(false);
  expect(reasons(START, 'd4', 'e5', 'dxe5 Nc6 Nf3 Nxe5').some((r) => r.polarity === 'good')).toBe(false);
  // Der Springer schlägt einen Bauern und bleibt angegriffen stehen (Weiß am Zug, dann Schwarz am Zug).
  expect(reasons(START, 'e4 e5 Nf3 Nf6', 'Nc3', 'a6 Nxe5').some((r) => r.kind === 'net-material')).toBe(false);
  expect(reasons(START, 'd4 d5 c4 e6 Nc3', 'Nf6', 'cxd5').some((r) => r.kind === 'net-material')).toBe(false);
});

test('ein Bauer, den der Gegner freiwillig opfert, ist kein Verdienst des Zugs (Englund, e4)', () => {
  for (const pv of ['e4 exd4 Nf3 c5', 'e4 exd4 Nf3 Bb4+ c3 dxc3 Nxc3 Bxc3+ bxc3 d6']) {
    expect(reasons(START, 'd4', 'e5', pv)).toEqual([]);
  }
});

test('Umwandlung', () => {
  expect(reasons('8/P7/8/8/8/8/7k/4K3 w - - 0 1', '', 'a8=Q')[0]).toMatchObject({
    kind: 'promotes', polarity: 'good', text: 'Weiß verwandelt den Bauern auf A8 in eine Dame.',
  });
});

test('illegale Hauptvariante stört nicht, Gewichte bleiben unter Matt', () => {
  const ctx = buildContext('4k3/7p/4n3/8/3Q4/8/P7/4K3 b - - 0 1', 'e6d4', ['a1a8', 'xx'])!;
  const rs = materialReasons(ctx);
  expect(rs[0].kind).toBe('wins-material');
  for (const r of rs) expect(r.weight).toBeLessThanOrEqual(95);
});
