import { GLOSSARY } from '../../src/explain/glossary';
import type { Term } from '../../src/explain/types';

const TERMS: Term[] = [
  'gabel', 'fesselung', 'spiess', 'abzug', 'doppelschach', 'ueberlastung', 'grundreihenmatt', 'entwicklung',
  'zentrum', 'rochade', 'freibauer', 'doppelbauer', 'isolani', 'offene-linie', 'ungedeckt',
];

test('erklärt genau alle Fachwörter', () => expect(Object.keys(GLOSSARY).sort()).toEqual([...TERMS].sort()));

test.each(TERMS)('%s: Titel und 1–2 Sätze, Felder groß', (t) => {
  const { title, text } = GLOSSARY[t];
  expect(title).not.toBe('');
  expect(text).toMatch(/\.$/);
  expect(text.match(/\.(\s|$)/g)!.length).toBeLessThanOrEqual(2);
  expect(text).not.toMatch(/\b[a-h][1-8]\b/);
});
