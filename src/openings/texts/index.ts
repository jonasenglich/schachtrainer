import type { OpeningText } from '../types';
import { E4_TEXTS } from './e4';
import { OTHER_TEXTS } from './other';

export const OPENING_TEXTS: OpeningText[] = [...E4_TEXTS, ...OTHER_TEXTS];

/** Dieselbe Eröffnung läuft in den Daten unter mehreren Namen. */
const ALIASES: [prefix: string, family: string][] = [
  ['London System', "Queen's Pawn Game: London System"],
  ['Indian Defense: London System', "Queen's Pawn Game: London System"],
  ["Queen's Pawn Game: Accelerated London System", "Queen's Pawn Game: London System"],
  ["Queen's Gambit Declined: Tarrasch Defense", 'Tarrasch Defense'],
];

/** Text zur Eröffnung: genauer Name vor längstem passenden Namensanfang; sonst null. */
export function textFor(name: string): OpeningText | null {
  const alias = ALIASES.find(([prefix]) => name.startsWith(prefix));
  if (alias) return OPENING_TEXTS.find((t) => t.family === alias[1]) ?? null;
  let best: OpeningText | null = null;
  for (const t of OPENING_TEXTS) {
    const hit = name === t.family || name.startsWith(`${t.family}:`) || name.startsWith(`${t.family},`)
      || name.startsWith(`${t.family} Accepted`) || name.startsWith(`${t.family} Declined`);
    if (hit && (!best || t.family.length > best.family.length)) best = t;
  }
  return best;
}
