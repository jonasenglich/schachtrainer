import type { Opening } from './types';
import { applyUci, boardKey, startBoard, type MiniBoard } from './miniBoard';
import { familyOf } from './names';
import { createSearch } from './bookSearch';

export { displayName, familyOf } from './names';

export interface OpeningBook {
  all: Opening[];
  /** Name (englisch oder deutsch), ECO-Code oder Zugfolge (deutsche/englische Kürzel); Hauptlinien zuerst. */
  search(query: string, limit?: number): Opening[];
  byId(id: string): Opening | null;
  /** Benannte Eröffnung am weitesten entlang der Zugfolge (UCI ab Grundstellung); null, wenn keine passt. */
  nameOf(history: string[]): Opening | null;
  /** Liegt die ganze Zugfolge auf einer Buchlinie? (Zugumstellungen zählen über die Stellung.) */
  isTheory(history: string[]): boolean;
  /** Buchzüge in der Stellung nach `history`, häufigste (meiste Varianten) zuerst. */
  continuations(history: string[]): { uci: string; count: number }[];
  /** Alle Varianten derselben Familie (gleicher Name vor dem Doppelpunkt). */
  family(name: string): Opening[];
}

/** Aufbau von data.json, erklärt in scripts/build-openings.mjs. */
export interface BookData { lines: string[]; same: number[]; extra: string[] }

/** Buchstellungen als Graph; Zugumstellungen führen in denselben Knoten. Knoten 0 ist die Grundstellung. */
export interface BookGraph {
  openings: Opening[];
  /** Knoten je Eröffnung, einschließlich Grundstellung. */
  paths: number[][];
  /** Züge je Knoten (UCI → Knoten); zusammengelegte Knoten bleiben leer. */
  edges: Map<string, number>[];
  /** Zahl der Eröffnungen, deren Zugfolge durch den Knoten läuft. */
  counts: number[];
}

/** Kurze Hauptlinien vor langen Varianten, sonst nach Name. */
export function byLength(a: Opening, b: Opening): number {
  return a.moves.length - b.moves.length || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
}

export function buildGraph(data: BookData): BookGraph {
  const same = new Map<number, number>();
  for (let i = 0; i < data.same.length; i += 2) same.set(data.same[i], data.same[i + 1]);

  const edges: Map<string, number>[] = [new Map()];
  const openings: Opening[] = [];
  const paths: number[][] = [];
  const counts: number[] = [];
  let moves: string[] = [];
  let path: number[] = [0];
  for (const line of data.lines) {
    const [eco, name, shared, rest] = line.split('|');
    moves = moves.slice(0, Number(shared));
    path = path.slice(0, Number(shared) + 1);
    for (const uci of rest.split(' ')) {
      const index = edges.length;
      edges.push(new Map());
      const node = same.get(index) ?? index;
      edges[path[path.length - 1]].set(uci, node);
      moves.push(uci);
      path.push(node);
    }
    openings.push({ id: moves.join(' '), eco, name, moves });
    paths.push(path);
    for (const node of path) counts[node] = (counts[node] ?? 0) + 1;
  }
  for (const entry of data.extra) {
    const [from, uci, to] = entry.split(' ');
    edges[Number(from)].set(uci, Number(to));
  }
  return { openings, paths, edges, counts };
}

/** `warmUp`: Namenssuche gleich in der Leerlaufzeit vorbereiten statt beim ersten Tippen. */
export function createBook(data: BookData, warmUp = false): OpeningBook {
  const graph = buildGraph(data);
  const { openings, paths, edges, counts } = graph;
  const all = openings.slice().sort(byLength);
  const ids = new Map(openings.map(o => [o.id, o]));
  // Die Daten benennen jede Stellung höchstens einmal; sonst gewinnt die kürzere Zugfolge.
  const named = new Map<number, Opening>();
  openings.forEach((o, i) => {
    const end = paths[i][paths[i].length - 1];
    const old = named.get(end);
    if (!old || byLength(o, old) < 0) named.set(end, o);
  });

  /** Stellungsschlüssel → Knoten; erst nötig, wenn eine Partie das Buch verlassen hat. */
  let keys: Map<string, number> | null = null;
  const nodeByKey = (key: string): number | undefined => {
    if (!keys) {
      keys = new Map();
      const visit = (node: number, board: MiniBoard): void => {
        const k = boardKey(board);
        if (keys!.has(k)) return;
        keys!.set(k, node);
        for (const [uci, next] of edges[node]) visit(next, applyUci(board, uci)!);
      };
      visit(0, startBoard());
    }
    return keys.get(key);
  };

  /** Knoten nach jedem Halbzug, `undefined` außerhalb des Buchs. */
  const walk = (history: string[]): (number | undefined)[] => {
    const nodes: (number | undefined)[] = [0];
    let i = 0;
    for (let node: number | undefined = 0; i < history.length; i++) {
      node = edges[node].get(history[i]);
      if (node === undefined) break;
      nodes.push(node);
    }
    if (i === history.length) return nodes;
    let board: MiniBoard | null = startBoard();
    for (let ply = 0; ply < history.length; ply++) {
      board = board && applyUci(board, history[ply]);
      if (ply < i) continue;
      // Hin- und Herziehen zurück in die Grundstellung ist keine Theorie.
      nodes.push((board && nodeByKey(boardKey(board))) || undefined);
    }
    return nodes;
  };
  const lastNode = (history: string[]): number | undefined => walk(history)[history.length];

  const names = createSearch(graph, all);
  if (warmUp) names.warmUp();

  return {
    all,
    search: names.search,
    byId: id => ids.get(id) ?? null,
    nameOf(history) {
      const nodes = walk(history);
      for (let i = nodes.length - 1; i > 0; i--) {
        const node = nodes[i];
        const hit = node === undefined ? undefined : named.get(node);
        if (hit) return ids.get(history.slice(0, i).join(' ')) ?? hit;
      }
      return null;
    },
    isTheory: history => lastNode(history) !== undefined,
    continuations(history) {
      const node = lastNode(history);
      if (node === undefined) return [];
      return [...edges[node]]
        .map(([uci, next]) => ({ uci, count: counts[next] }))
        .sort((a, b) => b.count - a.count || (a.uci < b.uci ? -1 : 1));
    },
    family(name) {
      const family = familyOf(name);
      return all.filter(o => familyOf(o.name) === family);
    },
  };
}

let loading: Promise<OpeningBook> | null = null;

/** Lädt die Daten als eigenes Paket (offline vom Service Worker vorgehalten); nach einem Fehler erneut möglich. */
export function loadBook(): Promise<OpeningBook> {
  loading ??= import('./data.json')
    .then(m => createBook(m.default, true))
    .catch((err: unknown) => {
      loading = null;
      throw err;
    });
  return loading;
}
