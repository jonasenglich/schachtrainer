import { Chess } from 'chess.js';
import data from '../../src/openings/data.json';
import { createBook, displayName, loadBook, type OpeningBook } from '../../src/openings/book';
import { applyUci, boardKey, startBoard } from '../../src/openings/miniBoard';

// Die handgeschriebenen Texte entstehen getrennt; hier zählt nur die Verknüpfung.
vi.mock('../../src/openings/texts', () => {
  const texts = [
    { family: 'Sicilian Defense', de: 'Sizilianische Verteidigung' },
    { family: 'Sicilian Defense: Najdorf Variation', de: 'Sizilianisch: Najdorf-Variante' },
    { family: 'Italian Game', de: 'Italienische Partie' },
  ];
  return {
    OPENING_TEXTS: texts,
    textFor: (name: string) => texts
      .filter(t => name === t.family || name.startsWith(`${t.family}:`) || name.startsWith(`${t.family},`))
      .sort((a, b) => b.family.length - a.family.length)[0] ?? null,
  };
});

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

  it('beachtet das Limit und zeigt ohne Eingabe Haupteröffnungen', () => {
    expect(book.search('defense', 7)).toHaveLength(7);
    const main = names('  ', 12);
    expect(main.slice(0, 3).sort()).toEqual(['Italian Game', 'Sicilian Defense', 'Sicilian Defense: Najdorf Variation']);
    expect(main).toContain('French Defense');
    expect(new Set(main).size).toBe(12);
    expect(book.search('zzzz')).toEqual([]);
  });
});

describe('displayName', () => {
  const de = (name: string): string => displayName({ name });

  it('übersetzt Familien und gängige Varianten', () => {
    expect(de('Sicilian Defense')).toBe('Sizilianische Verteidigung');
    expect(de('Sicilian Defense: Najdorf Variation')).toBe('Sizilianisch: Najdorf-Variante');
    expect(de('Sicilian Defense: Najdorf Variation, English Attack')).toBe('Sizilianisch: Najdorf-Variante, Englischer Angriff');
    expect(de('Sicilian Defense: Smith-Morra Gambit Accepted')).toBe('Sizilianische Verteidigung: Angenommenes Smith-Morra-Gambit');
    expect(de('Italian Game: Evans Gambit Declined')).toBe('Italienische Partie: Abgelehntes Evans-Gambit');
    expect(de('French Defense: Modern Exchange Variation')).toBe('Französische Verteidigung: Moderne Abtauschvariante');
    expect(de('Vienna Gambit, with Max Lange Defense')).toBe('Wiener Gambit, mit Max-Lange-Verteidigung');
    expect(de('London System, with Be2')).toBe('Londoner System, mit LE2');
    expect(de('Nimzo-Indian Defense: St. Petersburg Variation')).toBe('Nimzowitsch-Indische Verteidigung: Sankt Petersburger Variante');
  });

  it('lässt englisch, was kein sauberes Deutsch ergibt', () => {
    expect(de('Rat Defense: Small Center Defense')).toBe('Rat Defense: Small Center Defense');
    expect(de("King's Pawn Game: Wayward Queen Attack")).toBe('Königsbauernspiel: Wayward Queen Attack');
  });

  it('macht aus verschiedenen Namen nicht denselben', () => {
    const names = [...new Set(book.all.map(o => o.name))];
    // Einzige Ausnahme: Keene Defense / Keene’s Defense
    expect(new Set(names.map(de)).size).toBeGreaterThanOrEqual(names.length - 1);
  });
});

describe('loadBook', () => {
  it('liefert beim zweiten Aufruf dasselbe Buch', async () => {
    expect(await loadBook()).toBe(book);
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
