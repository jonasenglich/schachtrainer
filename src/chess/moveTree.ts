import { Chess } from 'chess.js';

export interface MoveNode {
  id: number;
  parent: MoveNode | null;
  uci: string;
  san: string;
  fen: string;
  children: MoveNode[];
}

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export class MoveTree {
  root: MoveNode;
  current: MoveNode;
  private nextId = 1;

  constructor(startFen: string = START_FEN) {
    new Chess(startFen); // wirft bei ungültiger FEN
    this.root = { id: 0, parent: null, uci: '', san: '', fen: startFen, children: [] };
    this.current = this.root;
  }

  play(uci: string): MoveNode | null {
    const existing = this.current.children.find(c => c.uci === uci);
    if (existing) { this.current = existing; return existing; }
    let san: string;
    let fen: string;
    try {
      const chess = new Chess(this.current.fen);
      const m = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.length > 4 ? uci[4] : undefined });
      san = m.san;
      fen = chess.fen();
    } catch {
      return null;
    }
    const node: MoveNode = { id: this.nextId++, parent: this.current, uci, san, fen, children: [] };
    this.current.children.push(node);
    this.current = node;
    return node;
  }

  back(): boolean {
    if (!this.current.parent) return false;
    this.current = this.current.parent;
    return true;
  }

  forward(): boolean {
    const next = this.current.children[0];
    if (!next) return false;
    this.current = next;
    return true;
  }

  toStart(): void { this.current = this.root; }

  toEnd(): void { while (this.forward()) { /* bis zum Ende */ } }

  goTo(node: MoveNode): void { this.current = node; }

  line(): MoveNode[] {
    const path: MoveNode[] = [];
    for (let n: MoveNode | null = this.current; n && n.parent; n = n.parent) path.unshift(n);
    for (let n = this.current.children[0]; n; n = n.children[0]) path.push(n);
    return path;
  }

  isMainline(node: MoveNode): boolean {
    for (let n = node; n.parent; n = n.parent) {
      if (n.parent.children[0] !== n) return false;
    }
    return true;
  }

  siblings(node: MoveNode): MoveNode[] {
    return node.parent ? node.parent.children.filter(c => c !== node) : [];
  }

  mainlineNodeAt(node: MoveNode): MoveNode {
    let result = node;
    for (let n = node; n.parent; n = n.parent) {
      if (n.parent.children[0] !== n) result = n.parent;
    }
    return result;
  }
}
