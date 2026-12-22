import { Chess, type Move } from 'chess.js';
import type { OpeningBook } from './book';
import { cardKey, type CardState } from './progress';
import type { Opening } from './types';

type Side = 'white' | 'black';

interface TreeMove { uci: string; count: number; to: string }
interface TreePosition { turn: 'w' | 'b'; moves: Map<string, TreeMove> }

/** Zusammengeführter Baum aller Varianten einer Eröffnungsfamilie; Zugumstellungen teilen sich eine Stellung. */
export interface PracticeTree {
  positions: Map<string, TreePosition>;
  /** Stellung → Zug der ausgewählten Variante (beide Seiten), in Zugreihenfolge. */
  line: Map<string, string>;
}

/** Anteil der Durchgänge mit Abweichung, sobald die ausgewählte Variante einmal richtig gespielt ist. */
const DEVIATE = 0.5;
const DEVIATE_LINE_DUE = 0.25;

function tryMove(c: Chess, uci: string): Move | null {
  try {
    return c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  } catch {
    return null;
  }
}

interface TrieNode { count: number; next: Map<string, TrieNode> }

export function buildPracticeTree(book: OpeningBook, opening: Opening): PracticeTree {
  // Erst nur über die Züge zusammenfassen, damit jede gemeinsame Zugfolge nur einmal gespielt wird.
  const root: TrieNode = { count: 0, next: new Map() };
  const lines = new Map([opening, ...book.family(opening.name)].map((o) => [o.moves.join(' '), o.moves]));
  for (const moves of lines.values()) {
    let node = root;
    for (const uci of moves) {
      let child = node.next.get(uci);
      if (!child) { child = { count: 0, next: new Map() }; node.next.set(uci, child); }
      child.count++;
      node = child;
    }
  }
  const positions = new Map<string, TreePosition>();
  const chess = new Chess();
  const visit = (node: TrieNode, key: string): void => {
    if (node.next.size === 0) return;
    let pos = positions.get(key);
    if (!pos) { pos = { turn: chess.turn(), moves: new Map() }; positions.set(key, pos); }
    for (const [uci, child] of node.next) {
      if (!tryMove(chess, uci)) continue;
      const to = cardKey(chess.fen());
      const known = pos.moves.get(uci);
      if (known) known.count += child.count;
      else pos.moves.set(uci, { uci, count: child.count, to });
      visit(child, to);
      chess.undo();
    }
  };
  visit(root, cardKey(chess.fen()));

  const line = new Map<string, string>();
  const c = new Chess();
  for (const uci of opening.moves) {
    const key = cardKey(c.fen());
    if (!tryMove(c, uci)) break;
    if (!line.has(key)) line.set(key, uci);
  }
  return { positions, line };
}

/**
 * expected: gelernter Zug · theory: anderer Buchzug abseits der gewählten Variante, zählt als richtig ·
 * other-line: Buchzug, aber nicht der der gewählten Variante (kein Fehler) · wrong: kein Buchzug.
 */
export type Judgement = 'expected' | 'theory' | 'other-line' | 'wrong';

export interface PracticeResult { fen: string; history: string[]; expected: string; correct: boolean }

export interface PracticeRunOptions {
  book: OpeningBook;
  tree: PracticeTree;
  side: Side;
  progress: Record<string, CardState>;
  /** 0 ≤ Zahl < 1. */
  rng?: () => number;
  now?: number;
}

export interface PracticeRun {
  readonly history: string[];
  readonly fen: string;
  /** 'end', sobald das Buch keinen Zug mehr kennt. */
  turn(): 'user' | 'opponent' | 'end';
  /** Der gelernte Zug in der aktuellen Stellung (Variante, sonst häufigster Buchzug). */
  expected(): string | null;
  /** Steht die Stellung auf der ausgewählten Variante? */
  onLine(): boolean;
  judge(uci: string): Judgement;
  /** Führt einen legalen Zug aus; false, wenn er nicht geht. */
  play(uci: string): boolean;
  /** Wählt und spielt den Zug des Gegners. `deviation`: weicht von der ausgewählten Variante ab. */
  reply(): { uci: string; deviation: boolean } | null;
  /** Merkt die Antwort zur aktuellen Stellung. Nur der erste Versuch zählt; true, wenn er das war. */
  attempt(correct: boolean): boolean;
  readonly results: PracticeResult[];
}

export function startRun(o: PracticeRunOptions): PracticeRun {
  const { book, tree, progress } = o;
  const rng = o.rng ?? Math.random;
  const now = o.now ?? Date.now();
  const me = o.side === 'white' ? 'w' : 'b';
  const chess = new Chess();
  const history: string[] = [];
  const results = new Map<string, PracticeResult>();
  let key = cardKey(chess.fen());

  /** 0…2: fällig und/oder oft falsch. Noch nie gesehene Stellungen drängeln nicht. */
  const need = (k: string): number => {
    const c = progress[k];
    if (!c) return 0;
    return (c.due <= now ? 1 : 0) + (c.box < 3 && c.seen > 0 ? Math.min(1, c.misses / c.seen) : 0);
  };
  const urgencyMemo = new Map<string, number>();
  /** Dringendste eigene Stellung, die von hier aus noch kommen kann. */
  function urgency(k: string): number {
    const known = urgencyMemo.get(k);
    if (known !== undefined) return known;
    urgencyMemo.set(k, 0); // Schutz gegen Zugwiederholungen
    const pos = tree.positions.get(k);
    let max = pos?.turn === me ? need(k) : 0;
    for (const m of pos?.moves.values() ?? []) max = Math.max(max, urgency(m.to));
    urgencyMemo.set(k, max);
    return max;
  }

  /** Züge der Familie, häufigste zuerst; kennt sie die Stellung nicht, die des ganzen Buchs. */
  function moves(): { uci: string; count: number; to?: string }[] {
    const own = [...(tree.positions.get(key)?.moves.values() ?? [])].sort((a, b) => b.count - a.count);
    return own.length > 0 ? own : book.continuations([...history]);
  }

  function pick(options: { uci: string; count: number; to?: string }[]): string | null {
    const total = options.reduce((s, m) => s + m.count, 0) || 1;
    const weights = options.map((m) => m.count / total + (m.to ? urgency(m.to) : 0));
    let r = rng() * weights.reduce((s, w) => s + w, 0);
    for (let i = 0; i < options.length; i++) {
      r -= weights[i];
      if (r < 0) return options[i].uci;
    }
    return options.at(-1)?.uci ?? null;
  }

  /** Stellung, in der der Gegner in diesem Durchgang von der Variante abweicht; null = gar nicht. */
  function chooseDeviation(): string | null {
    const mine: string[] = [];
    const forks: string[] = [];
    for (const k of tree.line.keys()) {
      const pos = tree.positions.get(k);
      if (pos?.turn === me) mine.push(k);
      else if (pos && pos.moves.size > 1) forks.push(k);
    }
    // Erst muss die Variante selbst sitzen.
    if (forks.length === 0 || mine.some((k) => (progress[k]?.box ?? 0) === 0)) return null;
    const chance = mine.some((k) => progress[k].due <= now) ? DEVIATE_LINE_DUE : DEVIATE;
    return rng() < chance ? forks[Math.min(forks.length - 1, Math.floor(rng() * forks.length))] : null;
  }
  const deviateAt = chooseDeviation();

  const run: PracticeRun = {
    history,
    get fen() { return chess.fen(); },
    get results() { return [...results.values()]; },
    turn() {
      if (!tree.line.has(key) && moves().length === 0) return 'end';
      return chess.turn() === me ? 'user' : 'opponent';
    },
    expected: () => tree.line.get(key) ?? moves()[0]?.uci ?? null,
    onLine: () => tree.line.has(key),
    judge(uci) {
      const expected = run.expected();
      if (uci === expected) return 'expected';
      const inBook = tree.positions.get(key)?.moves.has(uci)
        || book.continuations([...history]).some((m) => m.uci === uci)
        || book.isTheory([...history, uci]);
      if (!inBook) return 'wrong';
      return tree.line.has(key) ? 'other-line' : 'theory';
    },
    play(uci) {
      if (!tryMove(chess, uci)) return false;
      history.push(uci);
      key = cardKey(chess.fen());
      return true;
    },
    reply() {
      if (run.turn() !== 'opponent') return null;
      const lineMove = tree.line.get(key);
      const uci = lineMove && key !== deviateAt
        ? lineMove
        : pick(moves().filter((m) => m.uci !== lineMove));
      if (!uci || !run.play(uci)) return null;
      return { uci, deviation: lineMove !== undefined && uci !== lineMove };
    },
    attempt(correct) {
      const expected = run.expected();
      if (!expected || results.has(key)) return false;
      results.set(key, { fen: chess.fen(), history: [...history], expected, correct });
      return true;
    },
  };
  return run;
}
