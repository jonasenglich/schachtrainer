import type { Opening } from './types';
import { toDisplaySan } from '../chess/notation';
import { OPENING_TEXTS } from './texts';
import { ADJECTIVES, COMPOUNDS, ENGLISH, FAMILIES, INVARIANT, NOUNS, PHRASES, SPELLING, type Gender } from './nameWords';

/** Familie = Name vor dem Doppelpunkt, ohne Zusatz wie „, with Bf5“. */
export function familyOf(name: string): string {
  return name.split(/[:,]/)[0];
}

const ENDING: Record<Gender, string> = { f: 'e', m: 'er', n: 'es' };
const OUTCOME: Record<string, string> = { Accepted: 'Angenommen', Declined: 'Abgelehnt', Deferred: 'Verzögert' };
const SAN = /^(O-O(-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=[QRBN])?)[+#]?$/;

/** Eigennamen in deutscher Schreibweise, mit Bindestrichen; null bei englischen Wörtern. */
function properName(words: string[]): string | null {
  const out: string[] = [];
  for (const word of words) {
    const base = word.replace(/'s$|'$/, '');
    const pieces = base.split('-').map(p => (ENGLISH.has(p) || ADJECTIVES[p] || COMPOUNDS[p] ? null : SPELLING[p] ?? p));
    if (pieces.includes(null) || ENGLISH.has(base)) return null;
    out.push(pieces.join('-'));
  }
  return out.join('-');
}

/** Übersetzt eine Wortgruppe wie „Modern Exchange Variation“; null, wenn kein sauberes Deutsch herauskommt. */
export function translatePhrase(phrase: string): string | null {
  const fixed = PHRASES[phrase];
  if (fixed) return fixed;
  if (SAN.test(phrase)) return toDisplaySan(phrase);

  if (phrase.startsWith('with ')) {
    const rest = phrase.slice(5);
    const parts = rest.split(' ').map(w => (w === 'and' ? 'und' : w === '..' ? '…' : SAN.test(w) ? toDisplaySan(w) : null));
    if (!parts.includes(null)) return `mit ${parts.join(' ')}`;
    const noun = translatePhrase(rest);
    return noun && /^\S+-\S+$/.test(noun) ? `mit ${noun}` : null;
  }

  const words = phrase.split(' ');
  const outcome = OUTCOME[words[words.length - 1]];
  if (outcome) words.pop();
  const noun = NOUNS[words.pop() ?? ''];
  if (!noun) return null;
  const [german, gender] = noun;

  let lead = outcome ? `${outcome}${ENDING[gender]} ` : '';
  while (words.length > 0 && (ADJECTIVES[words[0]] || INVARIANT[words[0]])) {
    const word = words.shift()!;
    lead += `${INVARIANT[word] ?? ADJECTIVES[word] + ENDING[gender]} `;
  }
  if (words.length === 0) return lead ? lead + german : null;

  const compound = COMPOUNDS[words.join(' ')];
  if (compound) return lead + compound + german.toLowerCase();
  if (words.length === 1 && SAN.test(words[0])) return `${lead}${toDisplaySan(words[0])}-${german}`;
  const name = properName(words);
  return name && `${lead}${name}-${german}`;
}

const phrases = new Map<string, string>();
/** Wie `translatePhrase`, sonst englisch; gemerkt, weil dieselben Namensteile hundertfach vorkommen. */
function phraseOrEnglish(phrase: string): string {
  let shown = phrases.get(phrase);
  if (shown === undefined) phrases.set(phrase, (shown = translatePhrase(phrase) ?? phrase));
  return shown;
}

const textNames = new Map(OPENING_TEXTS.map(t => [t.family, t.de]));
const cache = new Map<string, string>();

/**
 * Deutscher Anzeigename, soweit es sauberes Deutsch ergibt; der Rest bleibt englisch.
 * Ersetzt immer nur ganze Namensteile. `textFor` hilft hier nicht: Es findet Texte auch unter anderem Namen.
 */
export function displayName(o: Pick<Opening, 'name'>): string {
  let shown = cache.get(o.name);
  if (shown === undefined) {
    const pieces = o.name.split(/([:,] )/); // Teil, Trenner, Teil, …
    let used = pieces.length;
    while (used > 1 && !textNames.has(pieces.slice(0, used).join(''))) used -= 2;
    const head = pieces.slice(0, used).join('');
    shown = (textNames.get(head) ?? FAMILIES[head] ?? phraseOrEnglish(head))
      + pieces.slice(used).map((p, i) => (i % 2 ? phraseOrEnglish(p) : p)).join('');
    cache.set(o.name, shown);
  }
  return shown;
}
