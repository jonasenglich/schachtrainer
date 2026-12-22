import { describe, expect, test } from 'vitest';
import { Chess } from 'chess.js';
import { E4_TEXTS } from '../../src/openings/texts/e4';

/** Zugfolgen, mit denen die Familien in lichess-org/chess-openings beginnen. */
const START: Record<string, string> = {
  'Italian Game': 'e4 e5 Nf3 Nc6 Bc4',
  'Italian Game: Two Knights Defense': 'e4 e5 Nf3 Nc6 Bc4 Nf6',
  'Italian Game: Evans Gambit': 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4',
  'Ruy Lopez': 'e4 e5 Nf3 Nc6 Bb5',
  'Scotch Game': 'e4 e5 Nf3 Nc6 d4',
  'Four Knights Game': 'e4 e5 Nf3 Nc6 Nc3 Nf6',
  'Vienna Game': 'e4 e5 Nc3',
  "Bishop's Opening": 'e4 e5 Bc4',
  'Philidor Defense': 'e4 e5 Nf3 d6',
  "Petrov's Defense": 'e4 e5 Nf3 Nf6',
  "King's Gambit": 'e4 e5 f4',
  "King's Gambit Accepted": 'e4 e5 f4 exf4',
  "King's Gambit Declined": 'e4 e5 f4 Bc5',
  "King's Pawn Game: Damiano Defense": 'e4 e5 Nf3 f6',
  'Latvian Gambit': 'e4 e5 Nf3 f5',
  'Sicilian Defense': 'e4 c5',
  'Sicilian Defense: Najdorf Variation': 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6',
  'Sicilian Defense: Dragon Variation': 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6',
  'Sicilian Defense: Smith-Morra Gambit': 'e4 c5 d4 cxd4 c3',
  'French Defense': 'e4 e6',
  'Caro-Kann Defense': 'e4 c6',
  'Scandinavian Defense': 'e4 d5',
  'Pirc Defense': 'e4 d6',
  'Modern Defense': 'e4 g6',
  'Alekhine Defense': 'e4 Nf6',
};

/** Spielt die Folge nach; chess.js wirft bei illegalen Zügen. */
function play(san: string[]): Chess {
  const c = new Chess();
  for (const move of san) expect(c.move(move).san).toBe(move);
  return c;
}

test('Familien sind eindeutig und vollständig', () => {
  const families = E4_TEXTS.map(t => t.family);
  expect(new Set(families).size).toBe(families.length);
  expect([...families].sort()).toEqual(Object.keys(START).sort());
  expect(new Set(E4_TEXTS.map(t => t.de)).size).toBe(E4_TEXTS.length);
});

test('nur klar widerlegte Eröffnungen sind zweifelhaft', () => {
  expect(E4_TEXTS.filter(t => t.dubious).map(t => t.family))
    .toEqual(["King's Pawn Game: Damiano Defense", 'Latvian Gambit']);
});

describe.each(E4_TEXTS.map(t => [t.family, t] as const))('%s', (family, t) => {
  test('Hauptzugfolge ist legal und passt zur Familie', () => {
    play(t.main);
    expect(t.main.join(' ').startsWith(START[family])).toBe(true);
  });

  test('Fallen sind legal, passen zur Eröffnung, und Matt steht nur im letzten Zug', () => {
    for (const trap of t.traps) {
      const c = play(trap.san);
      expect(c.isCheckmate()).toBe(trap.san[trap.san.length - 1].endsWith('#'));
      expect(trap.san.join(' ').startsWith(START[family])).toBe(true);
    }
  });

  test('Felder sind gefüllt', () => {
    expect(['white', 'black']).toContain(t.side);
    expect(t.de.trim()).not.toBe('');
    const sentences = t.idea.split(/[.!?](?:\s|$)/).filter(Boolean).length;
    expect(sentences).toBeGreaterThanOrEqual(2);
    for (const plans of [t.plansWhite, t.plansBlack]) {
      expect(plans.length).toBeGreaterThanOrEqual(2);
      expect(plans.length).toBeLessThanOrEqual(4);
    }
    expect(t.traps.length).toBeGreaterThanOrEqual(1);
    expect(t.traps.length).toBeLessThanOrEqual(2);
  });

  test('deutsche Texte: Felder groß, deutsche Kürzel', () => {
    const texts = [t.de, t.idea, ...t.plansWhite, ...t.plansBlack, ...t.traps.flatMap(x => [x.title, x.text])];
    for (const text of texts) {
      expect(text.trim().length).toBeGreaterThan(3);
      expect(text).not.toMatch(/[a-h][1-8]/);
      expect(text).not.toMatch(/\b[NRQ][a-hA-H]?x?[a-hA-H][1-8]/);
    }
  });
});
