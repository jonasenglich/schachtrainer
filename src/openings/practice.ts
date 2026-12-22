import { Chess, type Move } from 'chess.js';
import type { OpeningBook } from './book';
import { applyUci, startBoard, type MiniBoard } from './miniBoard';
import { familyOf } from './names';
import { cardKey, positionKey, type CardState } from './progress';
import { OPENING_TEXTS } from './texts';
import type { Opening } from './types';

type Side = 'white' | 'black';

interface TreeMove { uci: string; count: number; to: string }
interface TreePosition { turn: 'w' | 'b'; moves: Map<string, TreeMove> }

/** Alle Varianten einer Eröffnungsfamilie zusammengeführt; Zugumstellungen teilen sich eine Stellung. */
export interface PracticeTree {
  positions: Map<string, TreePosition>;
  /** Stellung → Zug der gelernten Zugfolge (beide Seiten), in Zugreihenfolge; darf das Buch verlassen. */
  line: Map<string, { uci: string; to: string }>;
}

/** Anteil der Durchgänge mit Abweichung, sobald die gelernte Zugfolge einmal richtig gespielt ist. */
const DEVIATE = 0.5;
const DEVIATE_LINE_DUE = 0.25;
/**
 * Abseits der gelernten Zugfolge wird ein Zug nur abgefragt, wenn mindestens so viele Buchlinien ihn spielen.
 * Einzelgänger sind oft zweifelhafte Gambits (1. D4 SF6 2. SD2 E5); die soll niemand als „richtig“ lernen.
 */
const MIN_LINES = 2;

const turnOf = (key: string): 'w' | 'b' => (key.split(' ')[1] === 'b' ? 'b' : 'w');

function tryMove(c: Chess, uci: string): Move | null {
  try {
    return c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  } catch {
    return null;
  }
}

/** Derselbe Schlüssel wie `positionKey` aus einer FEN, nur ohne chess.js. */
function keyOf(b: MiniBoard): string {
  let rows = '';
  for (let r = 0; r < 8; r++) {
    let empty = 0;
    if (r > 0) rows += '/';
    for (let f = 0; f < 8; f++) {
      const piece = b.squares[r * 8 + f];
      if (!piece) { empty++; continue; }
      rows += (empty || '') + piece;
      empty = 0;
    }
    rows += empty || '';
  }
  const ep = b.ep < 0 ? '-' : 'abcdefgh'[b.ep % 8] + String(8 - Math.floor(b.ep / 8));
  return positionKey(`${rows} ${b.white ? 'w' : 'b'} ${b.castling || '-'} ${ep}`);
}

interface TrieNode { count: number; next: Map<string, TrieNode> }

function mergeFamily(family: Opening[]): Map<string, TreePosition> {
  // Erst nur über die Züge zusammenfassen, damit jede gemeinsame Zugfolge nur einmal gespielt wird.
  const root: TrieNode = { count: 0, next: new Map() };
  for (const { moves } of family) {
    let node = root;
    for (const uci of moves) {
      let child = node.next.get(uci);
      if (!child) { child = { count: 0, next: new Map() }; node.next.set(uci, child); }
      child.count++;
      node = child;
    }
  }
  const positions = new Map<string, TreePosition>();
  const visit = (node: TrieNode, board: MiniBoard, key: string): void => {
    if (node.next.size === 0) return;
    let pos = positions.get(key);
    if (!pos) { pos = { turn: board.white ? 'w' : 'b', moves: new Map() }; positions.set(key, pos); }
    for (const [uci, child] of node.next) {
      const after = applyUci(board, uci);
      if (!after) continue;
      const to = keyOf(after);
      const known = pos.moves.get(uci);
      if (known) known.count += child.count;
      else pos.moves.set(uci, { uci, count: child.count, to });
      visit(child, after, to);
    }
  };
  visit(root, startBoard(), keyOf(startBoard()));
  return positions;
}

const families = new WeakMap<OpeningBook, Map<string, Map<string, TreePosition>>>();

/** `line`: gelernte Zugfolge (UCI ab Grundstellung). Der Baum einer Familie wird nur einmal gebaut. */
export function buildPracticeTree(book: OpeningBook, opening: Opening, line: string[] = opening.moves): PracticeTree {
  let known = families.get(book);
  if (!known) { known = new Map(); families.set(book, known); }
  const name = familyOf(opening.name);
  let positions = known.get(name);
  if (!positions) { positions = mergeFamily(book.family(opening.name)); known.set(name, positions); }

  const steps: PracticeTree['line'] = new Map();
  let board: MiniBoard | null = startBoard();
  for (const uci of line) {
    const key = keyOf(board);
    board = applyUci(board, uci);
    if (!board) break;
    if (!steps.has(key)) steps.set(key, { uci, to: keyOf(board) });
  }
  return { positions, line: steps };
}

let taughtMoves: Set<string> | null = null;
/** Steht der Zug in dieser Stellung auf der Hauptzugfolge irgendeines Eröffnungstextes? */
function isTaught(key: string, uci: string): boolean {
  if (!taughtMoves) {
    taughtMoves = new Set();
    for (const text of OPENING_TEXTS) {
      const c = new Chess();
      for (const san of text.main) {
        const at = positionKey(c.fen());
        let m: Move;
        try { m = c.move(san); } catch { break; }
        taughtMoves.add(`${at} ${m.from}${m.to}${m.promotion ?? ''}`);
      }
    }
  }
  return taughtMoves.has(`${key} ${uci}`);
}

/**
 * expected: gelernter Zug · theory: anderer Buchzug abseits der gelernten Zugfolge, zählt als richtig ·
 * other-line: Buchzug, aber nicht der der gelernten Zugfolge (kein Fehler) · wrong: kein Buchzug.
 */
export type Judgement = 'expected' | 'theory' | 'other-line' | 'wrong';

export interface PracticeResult { fen: string; history: string[]; expected: string; correct: boolean }

interface Option { uci: string; count: number; to?: string }

function keyAfter(moves: string[]): string | null {
  let board: MiniBoard | null = startBoard();
  for (const uci of moves) if (board) board = applyUci(board, uci);
  return board && keyOf(board);
}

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
  /** 'end', sobald Zugfolge und Buch keinen verlässlichen Zug mehr kennen. */
  turn(): 'user' | 'opponent' | 'end';
  /** Der gelernte Zug in der aktuellen Stellung (Zugfolge, sonst häufigster Buchzug). */
  expected(): string | null;
  /** Steht die Stellung auf der gelernten Zugfolge? */
  onLine(): boolean;
  judge(uci: string): Judgement;
  /** Führt einen legalen Zug aus; false, wenn er nicht geht. */
  play(uci: string): boolean;
  /** Wählt und spielt den Zug des Gegners. `deviation`: weicht von der gelernten Zugfolge ab. */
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
  let key = positionKey(chess.fen());

  /** Weitest gelernte Karte je Stellung (abseits der Zugfolge zählt jeder Buchzug). */
  const best = new Map<string, CardState>();
  for (const [k, card] of Object.entries(progress)) {
    const pos = k.slice(0, k.lastIndexOf(' '));
    const old = best.get(pos);
    if (!old || card.box > old.box) best.set(pos, card);
  }
  const lineCard = (k: string): CardState | undefined => progress[`${k} ${tree.line.get(k)!.uci}`];
  /** 0…2: fällig und/oder oft falsch. Noch nie gesehene Stellungen drängeln nicht. */
  const need = (k: string): number => {
    const c = tree.line.has(k) ? lineCard(k) : best.get(k);
    if (!c) return 0;
    return (c.due <= now ? 1 : 0) + (c.box < 3 && c.seen > 0 ? Math.min(1, c.misses / c.seen) : 0);
  };
  const urgencyMemo = new Map<string, number>();
  /** Dringendste eigene Stellung, die von hier aus noch kommen kann. */
  function urgency(k: string): number {
    const known = urgencyMemo.get(k);
    if (known !== undefined) return known;
    urgencyMemo.set(k, 0); // Schutz gegen Zugwiederholungen
    let max = turnOf(k) === me ? need(k) : 0;
    const onward = [...(tree.positions.get(k)?.moves.values() ?? [])].map((m) => m.to);
    const step = tree.line.get(k);
    if (step) onward.push(step.to);
    for (const to of onward) max = Math.max(max, urgency(to));
    urgencyMemo.set(k, max);
    return max;
  }

  /** Züge der Familie; kennt sie die Stellung nicht, die des ganzen Buchs. */
  function moves(at: string, played: string[]): Option[] {
    const own = tree.positions.get(at)?.moves;
    return own?.size ? [...own.values()] : book.continuations([...played]);
  }
  /** Abgefragter Zug abseits der Zugfolge: der häufigste der Familie, bei Einzelgängern der des ganzen Buchs. */
  function usual(at: string, played: string[]): string | null {
    const inBook = book.continuations([...played]);
    const lines = (uci: string): number => inBook.find((m) => m.uci === uci)?.count ?? 0;
    const own = [...(tree.positions.get(at)?.moves.values() ?? [])]
      .sort((a, b) => b.count - a.count || lines(b.uci) - lines(a.uci))[0];
    if (own && own.count >= MIN_LINES) return own.uci;
    return inBook[0] && inBook[0].count >= MIN_LINES ? inBook[0].uci : null;
  }
  /** Gegnerzüge, auf die es eine verlässliche Antwort gibt. */
  function replies(at: string, played: string[]): Option[] {
    return moves(at, played).filter((m) => {
      const next = [...played, m.uci];
      const to = m.to ?? keyAfter(next);
      return to !== null && (tree.line.has(to) ? turnOf(to) === me : usual(to, next) !== null);
    });
  }

  function pick(options: Option[]): string | null {
    const total = options.reduce((s, m) => s + m.count, 0) || 1;
    const weights = options.map((m) => m.count / total + (m.to ? urgency(m.to) : 0));
    let r = rng() * weights.reduce((s, w) => s + w, 0);
    for (let i = 0; i < options.length; i++) {
      r -= weights[i];
      if (r < 0) return options[i].uci;
    }
    return options.at(-1)?.uci ?? null;
  }

  /** Stellung, in der der Gegner in diesem Durchgang von der Zugfolge abweicht; null = gar nicht. */
  function chooseDeviation(): string | null {
    const steps = [...tree.line];
    const mine = steps.map(([k]) => k).filter((k) => turnOf(k) === me);
    const forks = steps.filter(([k, step], i) => turnOf(k) !== me && tree.positions.has(k)
      && replies(k, steps.slice(0, i).map(([, st]) => st.uci)).some((m) => m.uci !== step.uci)).map(([k]) => k);
    // Erst muss die Zugfolge selbst sitzen.
    if (forks.length === 0 || mine.some((k) => (lineCard(k)?.box ?? 0) === 0)) return null;
    const chance = mine.some((k) => lineCard(k)!.due <= now) ? DEVIATE_LINE_DUE : DEVIATE;
    return rng() < chance ? forks[Math.min(forks.length - 1, Math.floor(rng() * forks.length))] : null;
  }
  const deviateAt = chooseDeviation();

  const run: PracticeRun = {
    history,
    get fen() { return chess.fen(); },
    get results() { return [...results.values()]; },
    turn() {
      const mine = chess.turn() === me;
      if (!tree.line.has(key) && (mine ? usual(key, history) === null : replies(key, history).length === 0)) return 'end';
      return mine ? 'user' : 'opponent';
    },
    expected: () => tree.line.get(key)?.uci ?? usual(key, history),
    onLine: () => tree.line.has(key),
    judge(uci) {
      const expected = run.expected();
      if (uci === expected) return 'expected';
      const inBook = tree.positions.get(key)?.moves.has(uci)
        || book.continuations([...history]).some((m) => m.uci === uci)
        || book.isTheory([...history, uci])
        || isTaught(key, uci);
      if (!inBook) return 'wrong';
      return tree.line.has(key) ? 'other-line' : 'theory';
    },
    play(uci) {
      if (!tryMove(chess, uci)) return false;
      history.push(uci);
      key = positionKey(chess.fen());
      return true;
    },
    reply() {
      if (run.turn() !== 'opponent') return null;
      const lineMove = tree.line.get(key)?.uci;
      const uci = lineMove && key !== deviateAt
        ? lineMove
        : pick(replies(key, history).filter((m) => m.uci !== lineMove));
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
