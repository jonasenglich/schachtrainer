import type { Opening } from './types';
import type { BookGraph } from './book';
import { readMoves } from './bookMoves';
import { displayName, familyOf } from './names';
import { SEARCH_ALIASES } from './nameWords';
import { OPENING_TEXTS } from './texts';

const DEFAULT_LIMIT = 60;

/** Kleinschreibung ohne Akzente; Bindestriche und Satzzeichen trennen Wörter. */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/ß/g, 'ss').replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/['’.]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}
/** Wie `fold`, aber Umlaute ausgeschrieben („Gruenfeld“). */
const foldLong = (s: string): string => fold(s.normalize('NFC').replace(/[äöü]/gi, c => `${c}e`));

/** Suchtext mit Leerzeichen an den Wortgrenzen; je Text nur einmal berechnet, weil sich viele Namen wiederholen. */
const searchTexts = new Map<string, string>();
function searchText(s: string): string {
  let text = searchTexts.get(s);
  if (text === undefined) {
    text = ` ${fold(s)} ${/[äöü]/i.test(s) ? ` ${foldLong(s)} ` : ''}`;
    searchTexts.set(s, text);
  }
  return text;
}

interface Doc {
  opening: Opening;
  family: string;
  full: string;
  /** 0 = Hauptname, sonst Zahl der Namensteile dahinter. */
  depth: number;
  /** Eine kürzere Zugfolge trägt denselben Namen schon. */
  repeat: boolean;
  familySize: number;
}

/** Spätestens so viele Eröffnungen am Stück aufbereiten, damit Tippen und Scrollen flüssig bleiben. */
const SLICE = 100;
/** Zählen nur als Zusatz: „Spanische Eröffnung“ meint die Spanische Partie. */
const OPTIONAL = new Set(['eroffnung', 'eroeffnung', 'partie', 'verteidigung', 'spiel', 'opening', 'game', 'defense', 'defence']);

/** Suchwort ohne deutsche Endung, dazu ein Muster, das Wortgrenzen überspringt („carokann“). */
interface Term { word: string; stem: string; glued: RegExp | null; optional: boolean }

function parseTerms(query: string): Term[] {
  const terms = fold(query).split(' ').filter(Boolean).map((word): Term => {
    const stem = word.length >= 6 ? word.replace(/e[rsnm]?$/, '') : word;
    return {
      // Bei Beiwörtern sagt die Endung nichts: „Schottisches Spiel“ meint die Schottische Partie.
      word: /(isch|t)$/.test(stem) ? stem : word,
      stem,
      glued: stem.length >= 5 ? new RegExp(` ${[...stem].join(' ?')}`) : null,
      optional: OPTIONAL.has(word),
    };
  });
  return terms.some(t => !t.optional) ? terms : terms.map(t => ({ ...t, optional: false }));
}

/** 0 = kein Treffer, 1 = im Wort, 2 = am Wortanfang ohne Endung, 3 = am Wortanfang wie getippt. */
function hit(text: string, { word, stem, glued }: Term): number {
  if (text.includes(` ${word}`)) return 3;
  if (text.includes(` ${stem}`) || glued?.test(text)) return 2;
  return stem.length >= 3 && text.includes(stem) ? 1 : 0;
}

/** Weitere Namen, unter denen man Eröffnungen sucht. */
function aliasesFor(text: string): string {
  return SEARCH_ALIASES.filter(([part]) => text.includes(part)).map(([, alias]) => searchText(alias)).join('');
}

export interface BookSearch {
  search(query: string, limit?: number): Opening[];
  /** Bereitet die Namenssuche in der Leerlaufzeit vor. */
  warmUp(): void;
}

export function createSearch(graph: BookGraph, all: Opening[], germanName = displayName): BookSearch {
  const pathOf = new Map(graph.openings.map((o, i) => [o, graph.paths[i]]));
  const docs: Doc[] = [];
  const seen = new Set<string>();
  let mains: Opening[] | null = null;

  const sizes = new Map<string, number>();
  for (const o of all) sizes.set(familyOf(o.name), (sizes.get(familyOf(o.name)) ?? 0) + 1);
  const size = (o: Opening): number => sizes.get(familyOf(o.name))!;

  /** Bereitet die nächsten Eröffnungen auf, höchstens bis `end`. */
  const buildDocs = (end: number): void => {
    for (const opening of all.slice(docs.length, end)) {
      const { name, eco } = opening;
      const german = germanName(opening);
      const family = familyOf(name);
      docs.push({
        opening,
        family: searchText(family) + searchText(familyOf(german)) + aliasesFor(family),
        full: `${searchText(name)}${searchText(german)}${aliasesFor(name)} ${eco.toLowerCase()} `,
        repeat: seen.has(name),
        depth: name.split(/[:,]/).length - 1,
        familySize: size(opening),
      });
      seen.add(name);
    }
  };
  // Safari kennt requestIdleCallback nicht; kurze Pausen zwischen den Scheiben genügen.
  const warmUp = (): void => {
    if (docs.length >= all.length) return;
    setTimeout(() => {
      buildDocs(docs.length + SLICE);
      warmUp();
    }, 20);
  };

  /** Eröffnungen mit eigenem Text, danach die übrigen Familien; jeweils die mit den meisten Varianten zuerst. */
  const buildMains = (): Opening[] => {
    const roots = new Map<string, Opening>();
    for (const o of all) {
      const family = familyOf(o.name);
      if (!roots.has(family) || (o.name === family && roots.get(family)!.name !== family)) roots.set(family, o);
    }
    const bySize = (a: Opening, b: Opening): number => size(b) - size(a) || a.moves.length - b.moves.length;
    const texts = OPENING_TEXTS
      .map(t => all.find(o => o.name === t.family) ?? roots.get(t.family))
      .filter((o): o is Opening => o !== undefined)
      .sort(bySize);
    return [...new Set([...texts, ...[...roots.values()].sort(bySize)])];
  };

  const search = (query: string, limit = DEFAULT_LIMIT): Opening[] => {
    const terms = parseTerms(query);
    if (terms.length === 0) return (mains ??= buildMains()).slice(0, limit);

    const nodes = readMoves(graph, query);
    if (nodes) {
      const ends = new Set(nodes);
      return all.filter(o => pathOf.get(o)!.some(n => ends.has(n))).slice(0, limit);
    }

    buildDocs(all.length);
    const found: { doc: Doc; score: number }[] = [];
    for (const doc of docs) {
      let inFull = 3;
      let inFamily = 3;
      let bonus = 0;
      for (const term of terms) {
        if (term.optional) {
          if (hit(doc.family, term) > 0) bonus++;
          continue;
        }
        inFull = Math.min(inFull, hit(doc.full, term));
        if (inFull === 0) break;
        inFamily = Math.min(inFamily, hit(doc.family, term));
      }
      // Wortanfänge vor Treffern mitten im Wort, Familienname vor Variantenname, dann genaue Schreibweise und Zusatzwörter.
      if (inFull > 0) found.push({ doc, score: (inFull > 1 ? 20 : 0) + (inFamily > 1 ? 10 : 0) + (inFull > 2 ? 5 : 0) + bonus });
    }
    // Danach Hauptnamen und große Familien zuerst, gleichnamige Zugfolgen später; `sort` ist stabil, also bleiben kurze Zugfolgen vorn.
    const rank = (a: Doc, b: Doc): number => a.depth - b.depth
      || Number(a.repeat) - Number(b.repeat) || (a.depth === 0 ? b.familySize - a.familySize : 0);
    return found.sort((a, b) => b.score - a.score || rank(a.doc, b.doc)).slice(0, limit).map(f => f.doc.opening);
  };
  return { search, warmUp };
}
