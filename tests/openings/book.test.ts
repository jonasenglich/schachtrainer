import { Chess } from 'chess.js';
import data from '../../src/openings/data.json';
import { buildGraph, createBook, displayName, loadBook, type OpeningBook } from '../../src/openings/book';
import { createSearch } from '../../src/openings/bookSearch';
import { FAMILIES } from '../../src/openings/nameWords';
import { translatePhrase } from '../../src/openings/names';
import { OPENING_TEXTS } from '../../src/openings/texts';
import { applyUci, boardKey, startBoard } from '../../src/openings/miniBoard';

/** Zugfolge in englischer SAN → UCI; wirft bei illegalen Zügen. */
function uci(san: string): string[] {
  const chess = new Chess();
  for (const m of san.split(' ').filter(Boolean)) chess.move(m);
  return chess.history({ verbose: true }).map(m => m.from + m.to + (m.promotion ?? ''));
}

const ITALIAN = 'e4 e5 Nf3 Nc6 Bc4';
const NAJDORF = 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6';

let book: OpeningBook;
beforeAll(async () => { book = await loadBook(); });

describe('Daten', () => {
  it('enthält alle Eröffnungen mit eindeutiger Kennung', () => {
    expect(book.all.length).toBe(3865);
    expect(new Set(book.all.map(o => o.id)).size).toBe(book.all.length);
    for (const o of book.all) {
      expect(o.id).toBe(o.moves.join(' '));
      expect(o.eco).toMatch(/^[A-E]\d\d$/);
      expect(book.byId(o.id)).toBe(o);
    }
    expect(book.byId('e2e5')).toBeNull();
  });

  it('besteht aus legalen Zügen (Stichprobe)', () => {
    for (let i = 0; i < book.all.length; i += 60) {
      const chess = new Chess();
      for (const m of book.all[i].moves) chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
    }
  }, 30_000);

  it('Zusammenlegungen aus dem Skript stimmen mit dem schlanken Brett überein', () => {
    const keys = new Set<string>([boardKey(startBoard())]);
    let positions = 1;
    const seen = new Set<string>();
    for (const o of book.all) {
      let board = startBoard();
      let path = '';
      for (const m of o.moves) {
        board = applyUci(board, m)!;
        path += m;
        if (!seen.has(path)) { seen.add(path); positions++; }
        keys.add(boardKey(board));
      }
    }
    expect(positions - data.same.length / 2).toBe(keys.size);
  });
});

describe('schlankes Brett', () => {
  it('stellt nach Rochade, En passant und Umwandlung dieselben Figuren auf wie chess.js', () => {
    const lines = [
      'e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 O-O',
      'd4 d5 Nc3 Nc6 Bf4 Bf5 Qd2 Qd7 O-O-O O-O-O',
      'e4 a6 e5 d5 exd6 Nf6 dxc7 Nd5 cxb8=N',
      'a4 h5 a5 b5 axb6 h4 g4 hxg3',
    ];
    for (const line of lines) {
      const chess = new Chess();
      let board = startBoard();
      for (const m of uci(line)) {
        chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
        board = applyUci(board, m)!;
        const [placement, , castling] = chess.fen().split(' ');
        const dots = placement.replace(/\//g, '').replace(/\d/g, d => '.'.repeat(Number(d)));
        expect(board.squares.map(p => p || '.').join('')).toBe(dots);
        expect(board.castling || '-').toBe(castling);
      }
    }
  });

  it('lehnt unsinnige Züge ab', () => {
    expect(applyUci(startBoard(), 'e4e5')).toBeNull();
    expect(applyUci(startBoard(), 'e7e5')).toBeNull();
    expect(applyUci(startBoard(), 'a1a2')).toBeNull();
    expect(applyUci(startBoard(), 'xx')).toBeNull();
  });
});

describe('nameOf', () => {
  it('kennt Italienisch und Najdorf', () => {
    expect(book.nameOf(uci(ITALIAN))?.name).toBe('Italian Game');
    expect(book.nameOf(uci(NAJDORF))?.name).toBe('Sicilian Defense: Najdorf Variation');
  });

  it('findet den Namen über Zugumstellungen', () => {
    // Najdorf mit vertauschten Zügen: Sc3 vor d4, a6 bleibt letzter Zug
    expect(book.nameOf(uci('e4 c5 Nc3 d6 Nf3 Nf6 d4 cxd4 Nxd4 a6'))?.name).toBe('Sicilian Defense: Najdorf Variation');
    expect(book.nameOf(uci('Nf3 Nc6 e4 e5 Bc4'))?.name).toBe('Italian Game');
  });

  it('behält außerhalb des Buchs den letzten Namen', () => {
    expect(book.nameOf(uci(`${ITALIAN} h5 h4 a5 a4`))?.name).toBe('Italian Game');
    expect(book.nameOf([])).toBeNull();
  });
});

describe('isTheory und continuations', () => {
  it('erkennt Buchlinien, Zugumstellungen und das Verlassen des Buchs', () => {
    expect(book.isTheory([])).toBe(true);
    expect(book.isTheory(uci(NAJDORF))).toBe(true);
    expect(book.isTheory(uci('e4 c5 Nc3 d6 Nf3 Nf6 d4 cxd4 Nxd4 a6'))).toBe(true);
    expect(book.isTheory(uci(`${ITALIAN} h5`))).toBe(false);
    expect(book.isTheory(uci(`${ITALIAN} h5 h4 a5 a4`))).toBe(false);
    expect(book.isTheory(['e2e4', 'e2e4'])).toBe(false);
    expect(book.isTheory(['quatsch'])).toBe(false);
  });

  it('findet nach einem Umweg außerhalb des Buchs zurück', () => {
    const detour = uci('e4 e5 Bc4 a6 Nf3 Nc6');
    const direct = uci('e4 e5 Nf3 Nc6 Bc4 a6');
    expect(book.isTheory(detour)).toBe(book.isTheory(direct));
    expect(book.continuations(detour)).toEqual(book.continuations(direct));
  });

  it('zählt Hin- und Herziehen in die Grundstellung nicht als Theorie', () => {
    expect(book.isTheory(uci('Nf3 Nf6 Ng1 Ng8'))).toBe(false);
  });

  it('nennt die häufigsten Züge zuerst, alle legal und Theorie', () => {
    const first = book.continuations([]);
    expect(first.slice(0, 2).map(c => c.uci)).toEqual(['e2e4', 'd2d4']);
    for (const line of ['', 'e4', 'e4 c5', ITALIAN, NAJDORF, 'd4 Nf6 c4 e6 Nc3']) {
      const history = uci(line);
      const chess = new Chess();
      for (const san of line.split(' ').filter(Boolean)) chess.move(san);
      const legal = chess.moves({ verbose: true }).map(m => m.from + m.to + (m.promotion ?? ''));
      const moves = book.continuations(history);
      expect(moves.length).toBeGreaterThan(0);
      expect(moves.map(m => m.count)).toEqual(moves.map(m => m.count).sort((a, b) => b - a));
      // Umkehrung gilt auch: Jeder legale Zug in eine Buchstellung steht in der Liste.
      expect(legal.filter(m => book.isTheory([...history, m])).sort()).toEqual(moves.map(m => m.uci).sort());
    }
  });

  it('hält En passant auseinander: nur direkt nach dem Doppelschritt', () => {
    // Boehnke-Gambit: 3. dxe6 e. p. ist Buch. Steht der Bauer nach e7–e6–e5 dort, geht das nicht.
    const has = (line: string): boolean => book.continuations(uci(line)).some(c => c.uci === 'd5e6');
    expect(has('e4 d5 exd5 e5')).toBe(true);
    expect(has('e3 d5 e4 e6 exd5 e5')).toBe(false);
  });

  it('kennt außerhalb des Buchs keine Fortsetzungen', () => {
    expect(book.continuations(uci(`${ITALIAN} h5 h4`))).toEqual([]);
  });
});

describe('family', () => {
  it('sammelt alle Varianten, Hauptlinie zuerst', () => {
    const sicilian = book.family('Sicilian Defense');
    expect(sicilian.length).toBeGreaterThan(350);
    expect(sicilian[0].name).toBe('Sicilian Defense');
    expect(sicilian.every(o => o.name.startsWith('Sicilian Defense'))).toBe(true);
    expect(book.family('Sicilian Defense: Najdorf Variation')).toEqual(sicilian);
    expect(book.family('Gibt es nicht')).toEqual([]);
  });
});

describe('search', () => {
  const names = (q: string, n = 5): string[] => book.search(q, n).map(o => o.name);

  it('findet englische und deutsche Namen, auch ohne Akzente und in beliebiger Reihenfolge', () => {
    expect(names('Sicilian')[0]).toBe('Sicilian Defense');
    expect(names('sizilian')[0]).toBe('Sicilian Defense');
    expect(names('italienisch')[0]).toBe('Italian Game');
    expect(names('spanische partie')[0]).toBe('Ruy Lopez');
    expect(names('najdorf')[0]).toBe('Sicilian Defense: Najdorf Variation');
    expect(names('najdorf sizilianisch')[0]).toBe('Sicilian Defense: Najdorf Variation');
    expect(names('damengambit abgelehnt')[0]).toBe("Queen's Gambit Declined");
    for (const q of ['Grünfeld', 'grunfeld', 'GRUENFELD']) expect(names(q)[0]).toBe('Grünfeld Defense');
    expect(names('reti')[0]).toBe('Réti Opening');
    expect(names('Aljechin')[0]).toBe('Alekhine Defense');
    expect(names('drachen')[0]).toBe('Sicilian Defense: Dragon Variation');
    expect(names('königsindisch')[0]).toBe("King's Indian Defense");
    expect(names('caro-kann')[0]).toBe('Caro-Kann Defense');
  });

  it('findet ECO-Codes', () => {
    const b90 = book.search('b90', 500);
    expect(b90.length).toBeGreaterThan(3);
    expect(b90.every(o => o.eco === 'B90')).toBe(true);
    expect(b90[0].name).toBe('Sicilian Defense: Najdorf Variation');
    expect(book.search('C5', 500).every(o => o.eco.startsWith('C5'))).toBe(true);
  });

  it('findet Zugfolgen in deutscher und englischer Schreibweise', () => {
    expect(names('1. e4 c5')[0]).toBe('Sicilian Defense');
    expect(names('1.e4 c5 2.Sf3 d6')).toEqual(names('e4 c5 Nf3 d6'));
    expect(names('E4 E5 SF3 SC6 LC4')[0]).toBe('Italian Game');
    expect(names('e2e4 e7e5 g1f3 b8c6 f1c4')[0]).toBe('Italian Game');
    expect(names('1. e4 e5 2. Sf3 Sc6 3. Lb5')[0]).toBe('Ruy Lopez');
    expect(names('1. d4 d5 2. c4 dxc4')[0]).toBe("Queen's Gambit Accepted");
    // unfertiger letzter Zug beim Tippen
    expect(names('e4 e5 Sf3 Sc6 L').length).toBe(5);
    expect(book.search('e4 e5 Ke3')).toEqual([]);
  });

  it('verzeiht Schreibweisen, die man in Deutschland tippt', () => {
    const first: [query: string, name: string][] = [
      ['Carokann', 'Caro-Kann Defense'], ['Caro Kann', 'Caro-Kann Defense'], ['Nimzoindisch', 'Nimzo-Indian Defense'],
      ['Grünfeldindisch', 'Grünfeld Defense'], ['Sizilianer', 'Sicilian Defense'], ['Franzose', 'French Defense'],
      ['Petrow', "Petrov's Defense"], ['Petroff', "Petrov's Defense"], ['Russische Partie', "Petrov's Defense"],
      ['Spanische Eröffnung', 'Ruy Lopez'], ['Englische Eröffnung', 'English Opening'],
      ['Englische Verteidigung', 'English Defense'], ['Italienische Eröffnung', 'Italian Game'],
      ['abgelehntes Damengambit', "Queen's Gambit Declined"], ['angenommenes Damengambit', "Queen's Gambit Accepted"],
      ['Schottisches Spiel', 'Scotch Game'], ['Damengambit angenommen', "Queen's Gambit Accepted"],
    ];
    for (const [query, name] of first) expect([query, names(query, 1)[0]]).toEqual([query, name]);
    for (const [query, part] of [
      ['Evansgambit', 'Evans Gambit'], ['Wolgagambit', 'Benko Gambit'], ['Marshallgambit', 'Marshall'],
      ['Dänisches Gambit', 'Danish Gambit'], ['Daenisches Gambit', 'Danish Gambit'],
    ]) expect([query, names(query, 1)[0]]).toEqual([query, expect.stringContaining(part)]);
    expect(book.search('Marshallgambit', 200).some(o => o.name.startsWith('Ruy Lopez: Marshall Attack'))).toBe(true);
    expect(book.search('Verteidigung').length).toBeGreaterThan(20);
  });

  it('trennt aneinandergeschriebene Züge', () => {
    for (const q of ['e4c5', '1.e4c5', 'E4C5', '1. e4c5']) expect([q, ...names(q)]).toEqual([q, ...names('1. e4 c5')]);
    expect(names('e4e5Sf3Sc6Lc4')[0]).toBe('Italian Game');
    expect(names('1.e4e5 2.Nf3Nc6 3.Bb5')[0]).toBe('Ruy Lopez');
    expect(names('e4e5S')).toEqual(names('e4 e5 S'));
    expect(names('e4e5Ke3')).toEqual([]);
    expect(book.search('C41', 500).every(o => o.eco === 'C41')).toBe(true);
  });

  it('beachtet das Limit und zeigt ohne Eingabe Haupteröffnungen', () => {
    expect(book.search('defense', 7)).toHaveLength(7);
    const main = names('  ', 12);
    expect(main).toContain('Sicilian Defense');
    expect(main).toContain('Italian Game');
    expect(main).toContain('French Defense');
    expect(new Set(main).size).toBe(12);
    expect(book.search('zzzz')).toEqual([]);
  });
});

describe('displayName', () => {
  const de = (name: string): string => displayName({ name });
  const allNames = [...new Set(data.lines.map(l => l.split('|')[1]))];

  it('übersetzt Familien und gängige Varianten', () => {
    const expected: Record<string, string> = {
      'Sicilian Defense': 'Sizilianische Verteidigung',
      'Sicilian Defense: Najdorf Variation, English Attack': 'Sizilianische Verteidigung: Najdorf-Variante, Englischer Angriff',
      'Sicilian Defense: Smith-Morra Gambit Accepted': 'Sizilianische Verteidigung: Angenommenes Smith-Morra-Gambit',
      'Italian Game: Evans Gambit Accepted': 'Italienische Partie: Angenommenes Evans-Gambit',
      'Italian Game: Evans Gambit Declined': 'Italienische Partie: Abgelehntes Evans-Gambit',
      'Englund Gambit Declined': 'Abgelehntes Englund-Gambit',
      'Benko Gambit Accepted': 'Angenommenes Wolga-Gambit',
      'Latvian Gambit Accepted': 'Angenommenes Lettisches Gambit',
      'French Defense: Modern Exchange Variation': 'Französische Verteidigung: Moderne Abtauschvariante',
      'Vienna Gambit, with Max Lange Defense': 'Wiener Gambit, mit Max-Lange-Verteidigung',
      'Nimzo-Indian Defense: St. Petersburg Variation': 'Nimzowitsch-Indische Verteidigung: Sankt Petersburger Variante',
    };
    for (const [name, german] of Object.entries(expected)) expect(de(name)).toBe(german);
  });

  it('schneidet nichts ab, wenn der Text unter einem anderen Namen läuft', () => {
    expect(de("Queen's Pawn Game: Accelerated London System")).toBe('Damenbauernspiel: Beschleunigtes Londoner System');
    expect(de('London System: Poisoned Pawn Variation')).toBe('Londoner System: Variante mit dem vergifteten Bauern');
    expect(de('London System, with Be2')).toBe('Londoner System, mit LE2');
    expect(de("Queen's Gambit Declined: Tarrasch Defense")).toMatch(/: Tarrasch-Verteidigung$/);
  });

  it('besteht bei allen Namen aus Übersetzungen ganzer Teile', () => {
    const texts = new Map(OPENING_TEXTS.map(t => [t.family, t.de]));
    const whole = (part: string): string => translatePhrase(part) ?? part;
    for (const name of allNames) {
      const pieces = name.split(/([:,] )/); // Teil, Trenner, Teil, …
      const candidates: string[] = [];
      for (let n = pieces.length; n > 0; n -= 2) {
        const head = pieces.slice(0, n).join('');
        const first = texts.get(head) ?? (n === 1 ? FAMILIES[head] ?? whole(head) : undefined);
        if (first) candidates.push(first + pieces.slice(n).map((p, i) => (i % 2 ? whole(p) : p)).join(''));
      }
      expect(candidates).toContain(de(name));
      if (name.includes(', with ')) expect(de(name)).toMatch(/, (mit|with) /);
    }
  });

  it('mischt Accepted und Declined nicht in deutsche Teile', () => {
    for (const name of allNames) {
      for (const part of de(name).split(/[:,] /)) {
        if (/\b(Accepted|Declined)\b/.test(part)) expect(name.split(/[:,] /)).toContain(part);
      }
    }
  });

  it('lässt englisch, was kein sauberes Deutsch ergibt', () => {
    expect(de('Rat Defense: Small Center Defense')).toBe('Rat Defense: Small Center Defense');
    expect(de("King's Pawn Game: Wayward Queen Attack")).toBe('Königsbauernspiel: Wayward Queen Attack');
  });

  it('macht aus verschiedenen Eröffnungen nicht denselben Namen', () => {
    const groups = new Map<string, string[]>();
    for (const name of [...allNames].sort()) groups.set(de(name), [...(groups.get(de(name)) ?? []), name]);
    expect([...groups.values()].filter(g => g.length > 1)).toEqual([
      ["King's Gambit Declined: Keene Defense", "King's Gambit Declined: Keene's Defense"],
      ['London System', "Queen's Pawn Game: London System"],
    ]);
  });
});

describe('loadBook', () => {
  it('liefert beim zweiten Aufruf dasselbe Buch', async () => {
    expect(await loadBook()).toBe(book);
  });

  it('baut den Suchindex in der Leerlaufzeit in kleinen Scheiben', () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    try {
      const names = vi.fn(displayName);
      const warm = createSearch(buildGraph(data), book.all, names);
      expect(names).not.toHaveBeenCalled();
      warm.warmUp();
      expect(names).not.toHaveBeenCalled();
      vi.advanceTimersToNextTimer();
      expect(names.mock.calls.length).toBeGreaterThan(0);
      expect(names.mock.calls.length).toBeLessThan(book.all.length);
      // Eine Suche mittendrin vervollständigt den Index sofort und richtig.
      expect(warm.search('najdorf', 1)[0].name).toBe('Sicilian Defense: Najdorf Variation');
      expect(names).toHaveBeenCalledTimes(book.all.length);
      vi.runAllTimers();
      expect(names).toHaveBeenCalledTimes(book.all.length);
      expect(warm.search('C41', 500)).toEqual(book.search('C41', 500));
    } finally {
      vi.useRealTimers();
    }
  });

  it('lässt sich nach einem Fehler erneut laden', async () => {
    vi.resetModules();
    vi.doMock('../../src/openings/data.json', () => { throw new Error('offline'); });
    const fresh = await import('../../src/openings/book');
    await expect(fresh.loadBook()).rejects.toThrow();
    vi.doUnmock('../../src/openings/data.json');
    await expect(fresh.loadBook()).resolves.toHaveProperty('all');
  });

  it('baut das Buch zügig auf', () => {
    const start = performance.now();
    const fresh = createBook(data);
    const built = performance.now();
    fresh.search('najdorf');
    const searched = performance.now();
    fresh.isTheory(uci(`${ITALIAN} h5`));
    const looked = performance.now();
    fresh.search('sizilianisch');
    console.info(`Aufbau ${(built - start).toFixed(0)} ms, erste Suche ${(searched - built).toFixed(0)} ms, ` +
      `erste Stellungssuche ${(looked - searched).toFixed(0)} ms, zweite Suche ${(performance.now() - looked).toFixed(1)} ms`);
    // Großzügig, weil Testläufe parallel rechnen; Ziel am PC: unter 200 ms.
    expect(built - start).toBeLessThan(1500);
  });
});
