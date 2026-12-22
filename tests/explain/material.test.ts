import { Chess } from 'chess.js';
import { buildContext, exchangeGain } from '../../src/explain/position';
import { fallbackReason, materialReasons, missedReason, realGain } from '../../src/explain/rules/material';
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
/** Verpasstes: gespielter und bester Zug, jeweils mit Hauptvariante (SAN). */
function missed(fen: string, before: string, played: string, best: string): Reason | null {
  const c = new Chess(fen);
  let prev: MoveContext['prev'] = null;
  for (const s of before.split(' ').filter(Boolean)) {
    const m = c.move(s);
    prev = { uci: m.from + m.to, captured: m.captured ?? null };
  }
  const [p, b] = [played, best].map((line) => {
    const d = new Chess(c.fen());
    const [uci, ...pv] = line.split(' ').map((s) => { const m = d.move(s); return m.from + m.to + (m.promotion ?? ''); });
    return buildContext(c.fen(), uci, pv, prev)!;
  });
  return missedReason(p, b);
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
    text: 'Nach der erwarteten Zugfolge hat Weiß einen Läufer verloren und dafür nur einen Bauern bekommen.',
  });
  expect(reasons(START, 'd4 d5 Nc3 Qd6', 'Bf4')[0].text).toBe(say);
});

test('Damiano: Zurückschlagen, aber drei Bauern für den Springer', () => {
  const rs = reasons(START, 'e4 e5 Nf3 f6 Nxe5', 'fxe5', 'Qh5+ Ke7 Qxe5+ Kf7 Bc4+ d5 Bxd5+ Kg6');
  expect(text(rs, 'recapture')).toBe('Schwarz schlägt zurück und holt sich den Springer auf E5.');
  expect(rs.find((r) => r.kind === 'net-material')).toMatchObject({
    polarity: 'bad', text: 'Nach der erwarteten Zugfolge, den Zug davor mitgerechnet, hat Schwarz drei Bauern gegen einen Springer getauscht.',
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

describe('verpasster Gewinn', () => {
  const W = '4k3/7p/8/3n4/8/8/P7/3RK3 w - - 0 1';
  test('Schlagen, für beide Seiten', () => {
    expect(missed(W, '', 'a3 Nf6', 'Rxd5 Ke7')).toMatchObject({
      kind: 'missed-capture', polarity: 'bad', squares: ['d5'], text: 'Weiß konnte mit dem Turm den Springer auf D5 gewinnen.',
    });
    expect(missed('3rk3/p7/8/8/3N4/8/7P/4K3 b - - 0 1', '', 'a6 Nf3', 'Rxd4 Ke2')!.text)
      .toBe('Schwarz konnte mit dem Turm den Springer auf D4 gewinnen.');
  });
  test('Zurückschlagen', () => {
    expect(missed(START, 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6', 'h6 Ba4', 'dxc6 O-O')).toMatchObject({
      kind: 'missed-recapture', text: 'Schwarz hat nicht zurückgeschlagen, obwohl der Bauer den Läufer auf C6 nehmen konnte.',
    });
  });
  test('Umwandeln', () => {
    expect(missed('8/P1k5/8/8/8/8/7P/4K3 w - - 0 1', '', 'h3 Kb7 Kf2 Kxa7', 'a8=Q Kd7')).toMatchObject({
      kind: 'missed-promotion', text: 'Weiß konnte den Bauern auf A8 in eine Dame verwandeln.',
    });
  });
  test('nichts verpasst: Der Gewinn kommt noch, die Figur wird anders geschlagen, oder die Folge fehlt', () => {
    expect(missed(W, '', 'a3 h6 Rxd5 Ke7', 'Rxd5 Ke7')).toBeNull();
    expect(missed('4k3/7p/8/3n4/8/1B6/P7/3RK3 w - - 0 1', '', 'Bxd5 Ke7', 'Rxd5 Ke7')).toBeNull();
    expect(missed(W, '', 'a3', 'Rxd5')).toBeNull();
  });
  test('Schlagen bringt am Ende nichts: keine Behauptung', () => {
    // Der Springer ist gedeckt, der Turm geht dafür verloren.
    expect(missed('4k3/8/4p3/3n4/8/8/P7/3RK3 w - - 0 1', '', 'a3 Nf6', 'Rxd5 exd5')).toBeNull();
  });
});

test('ruhiger Zug, der Gegner opfert danach freiwillig: kein Gewinn durch den Zug', () => {
  const rs = reasons('4k3/p7/3b4/8/8/8/P6P/6K1 w - - 0 1', '', 'a3', 'Bxh2+ Kxh2 Ke7');
  expect(rs.some((r) => r.kind === 'net-material')).toBe(false);
});

describe('Schlagen, dessen Bilanz offen ist: wenigstens sagen, was geschlagen wird', () => {
  const said = (fen: string, move: string, pv: string): string | undefined => text(reasons(fen, '', move, pv), 'captures');
  test('Bauer auf E5 und Zurückschlagen auf E6', () => {
    expect(said('r1bqkbnr/pppp1ppp/8/4p3/2BnP3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4', 'Nxe5', 'Qg5 Bxf7+ Kd8 c3')).toBe('Weiß schlägt den Bauern auf E5.');
    expect(said('rnb1kb1r/1p3ppp/p3P3/3p2B1/3N4/q7/P1PQ2PP/1R2KB1R b Kkq - 0 12', 'fxe6', 'Rb3 Qd6 Bf4 Qd8 Be2 Bc5 Be5 Rf8'))
      .toBe('Schwarz schlägt den Bauern auf E6.');
  });
  test('nicht neben einem Satz, der mehr sagt, und nicht bei sicherem Verlust', () => {
    expect(kinds(reasons(START, 'e4 d5', 'exd5', 'Qxd5 Nc3 Qa5'))).not.toContain('captures');
    expect(kinds(reasons('3rk3/7p/8/p7/3N4/8/7P/R5K1 w - - 0 1', '', 'Rxa5', 'Rxd4 Kf2 Ke7'))).not.toContain('captures');
  });
});

describe('Schlagen verbietet sich wegen Matt', () => {
  test('keine „hängende“ Figur, wenn das Schlagen sofort Matt erlaubt', () => {
    // cxB5 scheitert an SD6#; der Läufer geht erst nach D6 wirklich verloren.
    const fen = 'r1bqkb1r/pp1pnppp/2p2n2/1B2N3/4P3/3P4/PPP2PPP/RNBQK2R w KQkq - 0 6';
    const pv = 'd6 Nc3 cxb5 Nxb5 Ng6 Bg5 a6 Bxf6 gxf6 Nc3';
    for (const line of [pv, '']) {
      const rs = reasons(fen, '', 'Nc4', line);
      expect(rs.some((r) => /ungedeckt|nicht sicher|hängt|schlagen/.test(r.text))).toBe(false);
    }
    expect(text(reasons(fen, '', 'Nc4', pv), 'net-material')).toContain('hat Weiß einen Läufer verloren');
  });
  test('vorher durch ein Matt geschützt: nicht „schon vorher in Gefahr“', () => {
    // TxD4 ging vorher wegen TE8# nicht.
    const rs = reasons('3r2k1/5ppp/8/8/3N4/8/6PP/4R1K1 w - - 0 1', '', 'Rf1', 'Rxd4 h3');
    expect(rs[0].text).toBe('Nach diesem Zug hängt der Springer auf D4: Er ist ungedeckt, und Schwarz kann ihn mit dem Turm schlagen.');
  });
});

describe('Angriff als Vorzug', () => {
  const attack = (before: string, move: string, pv = ''): string | undefined => {
    const c = new Chess();
    before.split(' ').forEach((s) => c.move(s));
    const from = c.fen();
    const [uci, ...rest] = [move, ...pv.split(' ').filter(Boolean)].map((s) => { const m = c.move(s); return m.from + m.to; });
    return fallbackReason(buildContext(from, uci, rest)!)?.text;
  };
  test('DH5 greift E5 an und zielt auf F7', () => {
    expect(attack('e4 e5', 'Qh5', 'Nc6 Nc3')).toBe('Die Dame greift den ungedeckten Bauern auf E5 an und zielt auf F7.');
    expect(attack('e4 e5 Nc3', 'Qh4')).toBeUndefined(); // E4 ist gedeckt
    expect(attack('d3 e5 e4 d6', 'Qh5')).toBeUndefined(); // E5 ist gedeckt
  });
  test('zusätzliche Deckung nur, wenn sie gebraucht wird', () => {
    // C3 deckt E4 schon, ein Angreifer: Der zweite Verteidiger zählt. Mit D3 dazu wäre der dritte überflüssig.
    expect(attack('e4 e5 Nc3 Nf6', 'Qe2')).toBe('Die Dame deckt den Bauern auf E4 zusätzlich.');
    expect(attack('e4 e5 Nc3 Nf6 d3 a6', 'Qe2')).toBeUndefined();
  });
  test('kein Lob, wenn die angreifende Figur selbst hängt', () => {
    expect(attack('e4 e5 a3 Nf6', 'Qh5')).toBeUndefined();
  });
});

describe('Gewinn nur, wenn ganze Folge und Bewertung dazu passen', () => {
  const FEN = '4k3/p6p/8/3n4/8/8/P7/3RK3 w - - 0 1';
  const say = (pv: string, score?: number): string => {
    const c = new Chess(FEN);
    const [uci, ...rest] = `Rxd5 ${pv}`.split(' ').map((s) => { const m = c.move(s); return m.from + m.to; });
    return materialReasons(buildContext(FEN, uci, rest)!, score === undefined ? undefined : { kind: 'cp', value: score })
      .map((r) => r.text).join(' ');
  };
  const LINE = 'Ke7 a3 Kf6 a4 Kg6 a5 Kf6 a6 Kf7 Kd2';
  test('passt', () => {
    expect(say(LINE)).toBe('Weiß gewinnt den Springer auf D5: Er war ungedeckt.');
    expect(say(LINE, 900)).toContain('Weiß gewinnt den Springer');
  });
  test('hinter dem zehnten Halbzug geht es wieder verloren', () => {
    expect(say(`${LINE} Ke6 Kc2 Kxd5`)).toBe('Weiß schlägt den Springer auf D5.');
  });
  test('Bewertung zu niedrig für das gewonnene Material', () => {
    expect(say(LINE, 30)).not.toMatch(/gewinnt|gewonnen/);
  });
});

describe('angegriffene Figur bleibt stehen', () => {
  // Die KI holt den Bauern mit DE7 zurück: „verliert“ wäre falsch, „kann geschlagen werden“ stimmt.
  test('1.e4 e5 2.Nf3 a5', () => {
    expect(reasons(START, 'e4 e5 Nf3', 'a5', 'Nxe5 Qe7 d4 d6 Nf3 Qxe4+ Be2 Nf6 O-O Qf5')[0]).toMatchObject({
      kind: 'stays-hanging', polarity: 'bad', term: 'ungedeckt', squares: ['e5', 'f3'],
      text: 'Der Bauer auf E5 bleibt ungedeckt: Weiß kann ihn mit dem Springer schlagen.',
    });
  });
  test('Gegner schlägt nicht sofort, oder der Bauer war vorher nicht angegriffen: nichts sagen', () => {
    expect(kinds(reasons(START, 'e4 e5 Nf3', 'a5', 'Nc3 Nc6'))).not.toContain('stays-hanging');
    expect(kinds(reasons(START, 'd4 d5', 'c4', 'dxc4 Nf3 Nf6 e3 e6 Bxc4'))).not.toContain('stays-hanging');
  });
});

describe('Bilanz nennt Feld und schlagende Figur', () => {
  // Partie aus dem Browser: Der Läufer auf B7 gewinnt den eingesperrten Turm auf A8.
  const GAME = 'e4 e5 Nf3 b5 Bxb5 Ba6 Bxa6 Nf6';
  const find = (rs: Reason[], re: RegExp): Reason | undefined => rs.find((r) => re.test(r.text));

  test('5.LB7: neuer Angriff auf eine Figur ohne sicheres Feld', () => {
    const rs = reasons(START, GAME, 'Bb7', 'c6 O-O Bc5 Bxa8 Bxf2+ Rxf2 Nxe4 Re2');
    expect(rs.sort((x, y) => y.weight - x.weight)[0])
      .toMatchObject({ polarity: 'good', text: 'Der Läufer greift den Turm auf A8 an, der kein sicheres Feld hat.' });
    expect(rs.map((r) => r.text).join()).not.toContain('Material');
  });
  test.each([
    ['O-O', 'Bb7 d6', 'Be7 Bxa8 c6 d3 d5'],
    ['d3', 'Bb7 d6 O-O c6', 'h5 Bxa8 h4 Nc3'],
    ['Re1', 'Bb7 d6 O-O c6 d3 g6', 'Ng4 Bxa8 Bh6 Bxh6 Nxh6 d4 O-O b3 exd4'],
  ])('%s: Der Gewinn drohte schon vorher', (move, before, pv) => {
    expect(find(reasons(START, `${GAME} ${before}`, move, pv), /gewinnt/)).toMatchObject({
      kind: 'keeps-winning', text: 'Weiß gewinnt laut KI den Turm auf A8: Der Läufer auf B7 greift ihn weiter an.',
    });
  });
  test('8.TE1: eigener Grund aus der Stellung', () => {
    const c = new Chess();
    `${GAME} Bb7 d6 O-O c6 d3 g6`.split(' ').forEach((s) => c.move(s));
    expect(fallbackReason(buildContext(c.fen(), 'f1e1', ['f6g4'])!)?.text).toBe('Der Turm deckt den Bauern auf E4 zusätzlich.');
  });
  test('Verlust einer Figur erst später in der Folge', () => {
    const rs = reasons('3r2k1/5ppp/8/8/8/2N5/5PPP/6K1 w - - 0 1', '', 'h3', 'Rd3 Kf1 Rxc3 Kg1 Kh8');
    expect(text(rs, 'net-material'))
      .toBe('In der erwarteten Zugfolge verliert Weiß den Springer auf C3: Schwarz schlägt ihn mit dem Turm.');
  });
  test('mehrere Figuren getauscht: der bisherige Satz bleibt', () => {
    const rs = reasons(START, 'e4 e5 Nf3 f6 Nxe5', 'fxe5', 'Qh5+ Ke7 Qxe5+ Kf7 Bc4+ d5 Bxd5+ Kg6');
    expect(text(rs, 'net-material')).toContain('drei Bauern gegen einen Springer getauscht');
  });
});
