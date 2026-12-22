import { describe, expect, test } from 'vitest';
import { Chess } from 'chess.js';
import { OTHER_TEXTS } from '../../src/openings/texts/other';

/** Zugfolgen aus lichess-org/chess-openings, an denen die Eröffnung ihren Namen bekommt. */
const DEFINING: Record<string, string> = {
  "Queen's Gambit Declined": 'd4 d5 c4 e6',
  "Queen's Gambit Accepted": 'd4 d5 c4 dxc4',
  'Slav Defense': 'd4 d5 c4 c6',
  'Semi-Slav Defense': 'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6',
  'Tarrasch Defense': 'd4 d5 c4 e6 Nc3 c5',
  "Queen's Pawn Game: London System": 'd4 d5 Nf3 Nf6 Bf4',
  "Queen's Pawn Game: Colle System": 'd4 d5 Nf3 Nf6 e3',
  'Trompowsky Attack': 'd4 Nf6 Bg5',
  "King's Indian Defense": 'd4 Nf6 c4 g6 Nc3 Bg7',
  'Grünfeld Defense': 'd4 Nf6 c4 g6 Nc3 d5',
  'Nimzo-Indian Defense': 'd4 Nf6 c4 e6 Nc3 Bb4',
  "Queen's Indian Defense": 'd4 Nf6 c4 e6 Nf3 b6',
  'Catalan Opening': 'd4 Nf6 c4 e6 g3',
  'Benoni Defense': 'd4 Nf6 c4 c5',
  'Benko Gambit': 'd4 Nf6 c4 c5 d5 b5',
  'Indian Defense: Budapest Gambit': 'd4 Nf6 c4 e5',
  'Dutch Defense': 'd4 f5',
  'Englund Gambit': 'd4 e5',
  'English Opening': 'c4',
  'Réti Opening': 'Nf3 d5 c4',
  'Bird Opening': 'f4',
};

function play(san: string[]): Chess {
  const c = new Chess();
  for (const m of san) {
    const played = c.move(m, { strict: true }); // wirft bei illegalem Zug
    expect(played.san).toBe(m);
  }
  return c;
}

test('jede Haupteröffnung kommt genau einmal vor', () => {
  const families = OTHER_TEXTS.map(t => t.family);
  expect(new Set(families).size).toBe(families.length);
  expect([...families].sort()).toEqual(Object.keys(DEFINING).sort());
  expect(new Set(OTHER_TEXTS.map(t => t.de)).size).toBe(OTHER_TEXTS.length);
});

test('nur das Englund-Gambit gilt als zweifelhaft', () => {
  expect(OTHER_TEXTS.filter(t => t.dubious).map(t => t.family)).toEqual(['Englund Gambit']);
});

describe.each(OTHER_TEXTS.map(t => [t.family, t] as const))('%s', (family, t) => {
  test('Hauptzugfolge ist legal und gehört zur Eröffnung', () => {
    play(t.main);
    expect(t.main.join(' ').startsWith(DEFINING[family])).toBe(true);
    expect(t.main.length).toBeGreaterThanOrEqual(8);
  });

  test('Fallen sind legal, Matt nur mit #', () => {
    expect(t.traps.length).toBeGreaterThanOrEqual(1);
    expect(t.traps.length).toBeLessThanOrEqual(2);
    for (const trap of t.traps) {
      const end = play(trap.san);
      expect(end.isCheckmate()).toBe(trap.san[trap.san.length - 1].endsWith('#'));
      // Eine Falle darf aus der Eröffnung stammen, aber nicht aus einer fremden.
      expect(trap.san.join(' ').startsWith(DEFINING[family])).toBe(true);
    }
  });

  test('Felder gefüllt', () => {
    expect(t.idea.length).toBeGreaterThan(80);
    for (const plans of [t.plansWhite, t.plansBlack]) {
      expect(plans.length).toBeGreaterThanOrEqual(2);
      expect(plans.length).toBeLessThanOrEqual(4);
    }
    const texts = [t.de, t.idea, ...t.plansWhite, ...t.plansBlack, ...t.traps.flatMap(x => [x.title, x.text])];
    for (const s of texts) {
      expect(s.trim()).toBe(s);
      expect(s).not.toBe('');
      expect(s).not.toMatch(/[a-h][1-8]/); // Felder immer groß
      expect(s).not.toMatch(/ {2}|undefined/);
    }
    for (const s of [t.idea, ...t.plansWhite, ...t.plansBlack, ...t.traps.map(x => x.text)]) expect(s).toMatch(/[.!]$/);
  });

  test('genannte Züge stehen so in der Falle oder sind an der Stelle legal', () => {
    const piece: Record<string, string> = { S: 'N', L: 'B', T: 'R', D: 'Q', K: 'K' };
    for (const trap of t.traps) {
      // z. B. „6. SxD5“, „4... C6“, „8... dxC4“, „8. SC7+“
      for (const [, no, dots, de] of trap.text.matchAll(/(\d+)(\.{3}|\.) ([SLTDK]?[a-h]?x?[A-H][1-8]\+?)/g)) {
        const ply = (Number(no) - 1) * 2 + (dots === '...' ? 1 : 0);
        const c = play(trap.san.slice(0, ply));
        const target = de.match(/[A-H][1-8]/)![0].toLowerCase();
        const kind = /^[SLTDK][a-h]?x?[A-H]/.test(de) ? piece[de[0]] : '';
        const file = kind ? '' : (de.match(/^[a-h]/)?.[0] ?? '');
        const hit = c.moves({ verbose: true }).filter(m => m.to === target && m.piece === (kind || 'p').toLowerCase()
          && (!file || m.from[0] === file) && m.san.includes('x') === de.includes('x'));
        expect(hit.length, `${trap.title}: ${no}${dots} ${de}`).toBe(1);
        expect(hit[0].san.endsWith('+'), `${trap.title}: ${de}`).toBe(de.endsWith('+'));
      }
    }
  });
});
