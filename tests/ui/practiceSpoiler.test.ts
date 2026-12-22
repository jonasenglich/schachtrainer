import { Chess } from 'chess.js';
import { START_FEN } from '../../src/core/fen';
import type { Explanation } from '../../src/explain/types';
import { spoilerTest, withoutSolution } from '../../src/ui/practiceSpoiler';

const explanation = (over: Partial<Explanation>): Explanation => ({
  verdict: { category: 'mistake', special: null, loss: 12, winBefore: 50, winAfter: 38 },
  title: 'Fehler', short: '', why: [], refutation: null, better: { uci: 'g1f3', display: 'SF3', why: ['x'] },
  glossary: [], threat: null, squares: ['f3'], ...over,
});
const knight = spoilerTest(START_FEN, 'g1f3', 'b1a3');
const hide = (over: Partial<Explanation>) => withoutSolution(explanation(over), knight);

test('recognises the move, its target and its piece', () => {
  expect(['Besser war SF3.', 'Er zielt auf F3.', 'zum Beispiel den Springer auf G1.'].map(knight)).toEqual([true, true, true]);
  expect(knight('Der Springer steht am Rand auf A3.')).toBe(false);
});

test('squares of the played move itself give nothing away', () => {
  const same = spoilerTest(START_FEN, 'e2e4', 'e2e3');
  expect(same('Der Bauer von E2 steht auf E3.')).toBe(false);
  expect(same('Besser stünde er auf E4.')).toBe(true);
});

test('castling is recognised by its name', () => {
  const c = new Chess();
  for (const s of ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5']) c.move(s);
  const castle = spoilerTest(c.fen(), 'e1g1', 'e1e2');
  expect(castle('Nach diesem Königszug darf Weiß nicht mehr rochieren.')).toBe(true);
  expect(castle('Meist hilft die Rochade.')).toBe(true);
});

test('drops hinting sentences and keeps the rest', () => {
  const e = hide({
    why: [
      'Der Springer hat schon gezogen. Meist bringt man zuerst die anderen Figuren ins Spiel, zum Beispiel den Springer auf G1.',
      'Am Rand hat der Springer weniger Wirkung: Von H3 aus springt er auf höchstens 4 Felder, von F3 aus auf 8.',
      'Die KI erwartet danach: 1… D5 2. D4 SF6.',
      'Immerhin: Der Zug deckt den Läufer auf F3. Das wiegt den Nachteil aber nicht auf.',
    ],
  });
  expect(e.why).toEqual(['Der Springer hat schon gezogen.', 'Am Rand hat der Springer weniger Wirkung.']);
  expect(e.short).toBe('Der Springer hat schon gezogen. Am Rand hat der Springer weniger Wirkung.');
  expect(e.better).toBeNull();
  expect(e.squares).toEqual([]);
});

test('a first sentence does not start with „Dazu kommt“', () => {
  expect(hide({ why: ['Die KI erwartet danach: 1… D5.', 'Dazu kommt: Der Bauer hängt.'] }).short).toBe('Der Bauer hängt.');
});

test('nothing left: title only', () => {
  const e = hide({ why: ['Auf F3 stünde er besser.'], refutation: ['Schwarz schlägt auf F3.', 'Weiß spielt D4.'] });
  expect(e).toMatchObject({ title: 'Fehler', short: '', why: [], refutation: null });
});

test('only the first sentence of the refutation, glossary only for shown words', () => {
  const g = (term: 'gabel' | 'rochade') => ({ term, title: term, text: '' });
  const e = hide({
    why: ['Schwarz droht eine Gabel.'], refutation: ['Schwarz spielt D5.', 'Weiß spielt SF3.', 'Dann kommt die Rochade.'],
    glossary: [g('gabel'), g('rochade')], threat: { from: 'd7', to: 'd5' },
  });
  expect(e.refutation).toEqual(['Schwarz spielt D5.']);
  expect(e.glossary.map((x) => x.term)).toEqual(['gabel']);
  expect(e.threat).toEqual({ from: 'd7', to: 'd5' });
  expect(hide({ threat: { from: 'd8', to: 'f3' } }).threat).toBeNull();
});

test('short stays below 200 characters', () => {
  const long = 'Die Figur steht hier ungünstig und kann vom Gegner sehr leicht angegriffen werden.';
  expect(hide({ why: [long, `${long} A.`, `${long} B.`] }).short.length).toBeLessThanOrEqual(200);
});

test('short never cuts a paragraph that belongs together', () => {
  const plus = 'Immerhin: Der Bauer besetzt das Zentrum. Das wiegt den Nachteil aber nicht auf.';
  const long = 'Die Gewinnchance von Schwarz sinkt laut KI von 47 % auf 40 %, und das liegt vor allem daran, dass die Figuren noch fehlen.';
  expect(hide({ why: [long, plus] }).short).toBe(long);
});
