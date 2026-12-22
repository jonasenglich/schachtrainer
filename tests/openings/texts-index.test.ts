import { textFor } from '../../src/openings/texts';

test.each([
  ['Latvian Gambit Accepted: Main Line', 'Latvian Gambit'],
  ['Sicilian Defense: Smith-Morra Gambit Accepted', 'Sicilian Defense: Smith-Morra Gambit'],
  ['Sicilian Defense: Najdorf Variation, English Attack', 'Sicilian Defense: Najdorf Variation'],
  ["King's Gambit Accepted: Kieseritzky Gambit", "King's Gambit Accepted"],
])('textFor(%s) finds the closest text', (name, family) => expect(textFor(name)?.family).toBe(family));
test('textFor returns null for an unknown opening', () => expect(textFor('Quatsch Opening')).toBeNull());
