import type { OpeningText } from '../types';
import { E4_TEXTS } from './e4';
import { OTHER_TEXTS } from './other';

export const OPENING_TEXTS: OpeningText[] = [...E4_TEXTS, ...OTHER_TEXTS];

/** Text zur Eröffnung: genauer Name vor längstem passenden Namensanfang; sonst null. */
export function textFor(name: string): OpeningText | null {
  let best: OpeningText | null = null;
  for (const t of OPENING_TEXTS) {
    const hit = name === t.family || name.startsWith(`${t.family}:`) || name.startsWith(`${t.family},`)
      || name.startsWith(`${t.family} Accepted`) || name.startsWith(`${t.family} Declined`);
    if (hit && (!best || t.family.length > best.family.length)) best = t;
  }
  return best;
}
