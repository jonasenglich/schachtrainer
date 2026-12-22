import { toDisplaySan, uciToSan } from '../chess/notation';
import type { Explanation, Term } from '../explain/types';

const SHORT_MAX = 200;

/** Woran man im Text erkennt, dass ein Fachwort vorkommt (klein geschrieben). */
const STEMS: Record<Term, string> = {
  gabel: 'gabel', fesselung: 'fessel', spiess: 'spieß', abzug: 'abzug', doppelschach: 'doppelschach',
  ueberlastung: 'überlast', grundreihenmatt: 'grundreihe', entwicklung: 'entwick', zentrum: 'zentrum',
  rochade: 'roch', freibauer: 'freibauer', doppelbauer: 'doppelbauer', isolani: 'isoliert',
  'offene-linie': 'offene', ungedeckt: 'ungedeckt',
};

/** Zerlegt in Sätze; „2. SF3“ beendet keinen Satz. */
function sentences(text: string): string[] {
  const out: string[] = [];
  let current: string[] = [];
  const words = text.split(' ').filter(Boolean);
  words.forEach((w, i) => {
    current.push(w);
    const ends = /[.!?]$/.test(w) && !/^\d+\.$/.test(w) && /^[A-ZÄÖÜ]/.test(words[i + 1] ?? 'A');
    if (ends) { out.push(current.join(' ')); current = []; }
  });
  return current.length > 0 ? [...out, current.join(' ')] : out;
}

/**
 * Prüft, ob ein Text den gesuchten Zug `expected` verrät: seine Schreibweise, sein Zielfeld oder das Feld, auf dem
 * die Figur steht. Felder, die auch der gespielte Zug benutzt, sind schon bekannt und verraten nichts.
 */
export function spoilerTest(fen: string, expected: string, played: string): (text: string) => boolean {
  const san = uciToSan(fen, expected);
  const castles = san?.startsWith('O-O') ?? false;
  const hints = [0, 2].map((i) => expected.slice(i, i + 2))
    .filter((square, i) => square !== played.slice(2 * i, 2 * i + 2)).map((square) => square.toUpperCase());
  if (san) hints.push(toDisplaySan(san).replace(/[+#]$/, ''));
  return (text) => hints.some((x) => text.includes(x)) || (castles && /Roch|rochier/.test(text));
}

/** Was von einem Absatz übrig bleibt, wenn alles Verräterische wegfällt; '' = nichts. */
function clean(paragraph: string, spoils: (t: string) => boolean): string {
  // Diese Absätze gehören zusammen: ganz oder gar nicht.
  if (/^(Immerhin|Einen Nachteil gibt es): /.test(paragraph)) return spoils(paragraph) ? '' : paragraph;
  return sentences(paragraph).flatMap((s) => {
    if (s.includes('Die KI erwartet danach')) return [];
    if (!spoils(s)) return [s];
    // „Am Rand hat der Springer weniger Wirkung: Von … aus …“ – der allgemeine Teil darf bleiben.
    const [general, ...rest] = s.split(': ');
    return rest.length > 0 && general.split(' ').length >= 4 && !spoils(general) ? [`${general}.`] : [];
  }).join(' ');
}

/** Erklärung zu einem Zug, ohne den gesuchten Zug zu verraten. Bleibt nichts übrig, steht nur der Titel da. */
export function withoutSolution(e: Explanation, spoils: (text: string) => boolean): Explanation {
  const why = e.why.map((p) => clean(p, spoils)).filter(Boolean);
  if (why[0]) why[0] = why[0].replace(/^Dazu kommt: /, '');
  let short = '';
  const add = (t: string): void => {
    const longer = short ? `${short} ${t}` : t;
    if (longer.length <= SHORT_MAX || !short) short = longer;
  };
  // Der erste Absatz notfalls gekürzt, weitere nur ganz.
  why.forEach((p, i) => { if (i === 0 && p.length > SHORT_MAX) add(sentences(p)[0]); else add(p); });
  const answer = e.refutation?.[0];
  const refutation = answer && !spoils(answer) && !answer.includes('Die KI erwartet danach') ? [answer] : null;
  const shown = [...why, ...(refutation ?? [])].join(' ').toLowerCase();
  const threat = e.threat && !spoils(`${e.threat.from} ${e.threat.to}`.toUpperCase()) ? e.threat : null;
  return {
    ...e, short, why, refutation, better: null, threat, squares: [],
    glossary: e.glossary.filter((g) => shown.includes(STEMS[g.term])),
  };
}
