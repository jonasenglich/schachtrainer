import { Chess } from 'chess.js';
import type { PieceType, Side } from '../explain/types';

export type ExplainMode = 'live' | 'after';
export type EndReason = 'checkmate' | 'stalemate' | 'repetition' | 'fifty' | 'material' | 'resign';
export interface GameResult { reason: EndReason; winner: Side | null }

export interface Ply {
  uci: string;
  san: string;
  mover: Side;
  captured: PieceType | null;
  before: string;
  after: string;
}

export interface GameSetup {
  /** Farbe des Spielers. */
  color: Side;
  strength: number;
  explain: ExplainMode;
  /** Vorgegebene Züge (UCI ab Grundstellung); sie lassen sich nicht zurücknehmen. */
  opening: string[];
}

/** Speicherform einer Partie. */
export interface GameData {
  color: Side;
  strength: number;
  explain: ExplainMode;
  moves: string[];
  openingPlies: number;
  resigned: boolean;
}

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

/** Der legal spielbare Anfang einer Zugfolge ab der Grundstellung. */
export function legalPrefix(moves: unknown): string[] {
  const g = new Game({ color: 'w', strength: 0, explain: 'after', opening: [] });
  for (const m of Array.isArray(moves) ? moves : []) if (!g.play(m)) break;
  return g.moves;
}

/** Eine Partie ab der Grundstellung. Kennt den ganzen Verlauf (nötig für die Stellungswiederholung). */
export class Game {
  readonly color: Side;
  readonly strength: number;
  readonly explain: ExplainMode;
  readonly plies: Ply[] = [];
  readonly openingPlies: number;
  private readonly chess = new Chess();
  private resigned = false;

  constructor(setup: GameSetup) {
    this.color = setup.color;
    this.strength = setup.strength;
    this.explain = setup.explain;
    for (const m of setup.opening) if (!this.play(m)) break;
    this.openingPlies = this.plies.length;
  }

  /** Stellt eine gespeicherte Partie her; null bei beschädigten Daten. */
  static restore(raw: unknown): Game | null {
    if (typeof raw !== 'object' || raw === null) return null;
    const d = raw as Partial<Record<keyof GameData, unknown>>;
    if (d.color !== 'w' && d.color !== 'b') return null;
    if (d.explain !== 'live' && d.explain !== 'after') return null;
    if (typeof d.strength !== 'number' || !Array.isArray(d.moves)) return null;
    const n = d.openingPlies;
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > d.moves.length) return null;
    const g = new Game({ color: d.color, strength: d.strength, explain: d.explain, opening: d.moves.slice(0, n) });
    if (g.openingPlies !== n) return null;
    for (const m of d.moves.slice(n)) if (!g.play(m)) return null;
    if (d.resigned === true) g.resign();
    return g;
  }

  toData(): GameData {
    return {
      color: this.color, strength: this.strength, explain: this.explain,
      moves: this.moves, openingPlies: this.openingPlies, resigned: this.resigned,
    };
  }

  get fen(): string { return this.chess.fen(); }
  get turn(): Side { return this.chess.turn(); }
  get moves(): string[] { return this.plies.map((p) => p.uci); }
  get inCheck(): boolean { return this.chess.isCheck(); }
  get playerToMove(): boolean { return !this.result && this.turn === this.color; }

  get result(): GameResult | null {
    const c = this.chess;
    if (this.resigned) return { reason: 'resign', winner: this.color === 'w' ? 'b' : 'w' };
    if (c.isCheckmate()) return { reason: 'checkmate', winner: c.turn() === 'w' ? 'b' : 'w' };
    if (c.isStalemate()) return { reason: 'stalemate', winner: null };
    if (c.isInsufficientMaterial()) return { reason: 'material', winner: null };
    if (c.isThreefoldRepetition()) return { reason: 'repetition', winner: null };
    if (c.isDrawByFiftyMoves()) return { reason: 'fifty', winner: null };
    return null;
  }

  /** Spielt einen Zug für die Seite am Zug; false, wenn er nicht möglich ist. */
  play(uci: unknown): boolean {
    if (typeof uci !== 'string' || !UCI.test(uci) || this.result) return false;
    const before = this.fen;
    try {
      const m = this.chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      this.plies.push({
        uci: m.from + m.to + (m.promotion ?? ''), san: m.san, mover: m.color,
        captured: m.captured ?? null, before, after: this.fen,
      });
      return true;
    } catch {
      return false;
    }
  }

  /** Entstünde mit diesem Zug dieselbe Stellung zum dritten Mal? */
  wouldRepeat(uci: string): boolean {
    if (!this.play(uci)) return false;
    const repeats = this.chess.isThreefoldRepetition();
    this.chess.undo();
    this.plies.pop();
    return repeats;
  }

  /** Index des letzten eigenen Zuges nach der Eröffnung, sonst -1. */
  private lastOwn(): number {
    for (let i = this.plies.length - 1; i >= this.openingPlies; i--) if (this.plies[i].mover === this.color) return i;
    return -1;
  }

  get canTakeBack(): boolean { return !this.resigned && this.lastOwn() >= 0; }

  /** Nimmt den letzten eigenen Zug samt Antwort der KI zurück. */
  takeBack(): boolean {
    if (!this.canTakeBack) return false;
    const to = this.lastOwn();
    while (this.plies.length > to) {
      this.chess.undo();
      this.plies.pop();
    }
    return true;
  }

  resign(): void {
    if (!this.result) this.resigned = true;
  }
}

/** Ergebnis in einfachem Deutsch aus Sicht des Spielers. */
export function resultText(r: GameResult, player: Side): { title: string; detail: string } {
  const won = r.winner === player;
  const title = r.winner === null ? 'Remis (unentschieden)' : won ? 'Gewonnen!' : 'Verloren';
  switch (r.reason) {
    case 'checkmate':
      return { title, detail: won ? 'Schachmatt – du hast den König der KI mattgesetzt.' : 'Schachmatt – dein König kann nicht mehr entkommen.' };
    case 'stalemate':
      return { title, detail: 'Patt – die Seite am Zug hat keinen erlaubten Zug, steht aber nicht im Schach.' };
    case 'repetition':
      return { title, detail: 'Dieselbe Stellung ist zum dritten Mal entstanden.' };
    case 'fifty':
      return { title, detail: '50 Züge lang wurde keine Figur geschlagen und kein Bauer gezogen.' };
    case 'material':
      return { title, detail: 'Zu wenig Material – mit diesen Figuren kann niemand mehr mattsetzen.' };
    case 'resign':
      return { title, detail: 'Du hast aufgegeben.' };
  }
}
