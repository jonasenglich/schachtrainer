import type { Opening } from './types';
import type { BookGraph } from './book';
import { applyUci, squareIndex, startBoard, type MiniBoard } from './miniBoard';
import { displayName, familyOf } from './names';
import { OPENING_TEXTS } from './texts';

const DEFAULT_LIMIT = 60;
const LETTERS: Record<string, string> = { n: 'ns', b: 'bl', r: 'rt', q: 'qd', k: 'k' };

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

/** 0 = kein Treffer, 1 = im Wort, 2 = am Wortanfang, 3 = ganzes Wort. */
function hit(text: string, word: string): number {
  if (text.includes(` ${word} `)) return 3;
  if (text.includes(` ${word}`)) return 2;
  return word.length >= 3 && text.includes(word) ? 1 : 0;
}

interface Spot { node: number; board: MiniBoard }

/** Alle Schreibweisen eines Zuges, deutsch und englisch, klein und ohne x + # = -. */
function notations(board: MiniBoard, uci: string): string[] {
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const piece = board.squares[squareIndex(from)].toLowerCase();
  if (piece === 'k' && from[0] === 'e' && 'gc'.includes(to[0]) && from[1] === to[1]) {
    return [to[0] === 'g' ? 'oo' : 'ooo', uci];
  }
  if (piece === 'p') {
    const promo = uci[4] ? [...LETTERS[uci[4]]] : [''];
    return [uci, ...promo.map(p => (from[0] === to[0] ? '' : from[0]) + to + p)];
  }
  return [uci, ...[...LETTERS[piece]].flatMap(l => ['', from[0], from[1], from].map(d => l + d + to))];
}

/** Liest eine Zugfolge entlang des Buchs; null, wenn es keine ist oder sie das Buch verlässt. */
function readMoves(graph: BookGraph, query: string): number[] | null {
  const tokens = query.replace(/\d+\s*(\.+|…)/g, ' ').replace(/…/g, ' ').split(/[\s,]+/).filter(t => /[a-z0]/i.test(t));
  let spots: Spot[] = [{ node: 0, board: startBoard() }];
  let moved = false;
  for (const [i, token] of tokens.entries()) {
    const text = token.replace(/0/g, 'o').replace(/[-+#!?x:=]/gi, '').toLowerCase();
    const complete = /[1-8][qrbndtls]?$|^ooo?$/.test(text);
    if (!text || (!complete && (i === 0 || i < tokens.length - 1))) return null;
    const next: (Spot & { pawn: boolean })[] = [];
    for (const { node, board } of spots) {
      for (const [uci, target] of graph.edges[node]) {
        // Der letzte Zug darf beim Tippen noch unfertig sein.
        if (!notations(board, uci).some(n => (complete ? n === text : n.startsWith(text)))) continue;
        const pawn = board.squares[squareIndex(uci)].toLowerCase() === 'p';
        next.push({ node: target, board: applyUci(board, uci)!, pawn });
      }
    }
    if (next.length === 0) return null;
    // „Bc4“ ist der Läufer, „bc4“ der Bauer – falls beides möglich ist.
    const wanted = next.filter(s => s.pawn === /^[a-h]/.test(token));
    spots = wanted.length > 0 ? wanted : next;
    moved = true;
  }
  return moved ? spots.map(s => s.node) : null;
}

export function createSearch(graph: BookGraph, all: Opening[]): (query: string, limit?: number) => Opening[] {
  const pathOf = new Map(graph.openings.map((o, i) => [o, graph.paths[i]]));
  let docs: Doc[] | null = null;
  let mains: Opening[] | null = null;

  const sizes = new Map<string, number>();
  for (const o of all) sizes.set(familyOf(o.name), (sizes.get(familyOf(o.name)) ?? 0) + 1);
  const size = (o: Opening): number => sizes.get(familyOf(o.name))!;

  const buildDocs = (): Doc[] => {
    const seen = new Set<string>();
    return all.map(opening => {
      const { name, eco } = opening;
      const german = displayName(opening);
      const repeat = seen.has(name);
      seen.add(name);
      return {
        opening,
        family: searchText(familyOf(name)) + searchText(familyOf(german)),
        full: `${searchText(name)}${searchText(german)} ${eco.toLowerCase()} `,
        repeat,
        depth: name.split(/[:,]/).length - 1,
        familySize: size(opening),
      };
    });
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

  return (query, limit = DEFAULT_LIMIT) => {
    const words = fold(query).split(' ').filter(Boolean);
    if (words.length === 0) return (mains ??= buildMains()).slice(0, limit);

    const nodes = readMoves(graph, query);
    if (nodes) {
      const ends = new Set(nodes);
      return all.filter(o => pathOf.get(o)!.some(n => ends.has(n))).slice(0, limit);
    }

    docs ??= buildDocs();
    const found: { doc: Doc; score: number }[] = [];
    for (const doc of docs) {
      const { family, full } = doc;
      let inFull = 3;
      let inFamily = 3;
      for (const word of words) {
        inFull = Math.min(inFull, hit(full, word));
        if (inFull === 0) break;
        inFamily = Math.min(inFamily, hit(family, word));
      }
      // Ganze Wörter und Wortanfänge vor Treffern mitten im Wort, Familienname vor Variantenname.
      if (inFull > 0) found.push({ doc, score: (inFull > 1 ? 2 : 0) + (inFamily > 1 ? 1 : 0) });
    }
    // Danach Hauptnamen und große Familien zuerst, gleichnamige Zugfolgen später; `sort` ist stabil, also bleiben kurze Zugfolgen vorn.
    const rank = (a: Doc, b: Doc): number => a.depth - b.depth
      || Number(a.repeat) - Number(b.repeat) || (a.depth === 0 ? b.familySize - a.familySize : 0);
    return found.sort((a, b) => b.score - a.score || rank(a.doc, b.doc)).slice(0, limit).map(f => f.doc.opening);
  };
}
