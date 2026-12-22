import { Chess } from 'chess.js';
import type { MoveNode, MoveTree } from '../chess/moveTree';
import { lineToDisplay, toDisplaySan } from '../chess/notation';
import type { Square } from '../core/squares';
import type { BoardArrow } from '../board/board';
import type { EngineLine } from '../engine/engineClient';
import { describeEval, formatEval, toWhite, whiteShare } from '../engine/evalText';
import { h } from './dom';

export const sideToMove = (fen: string): 'w' | 'b' => (fen.split(' ')[1] === 'b' ? 'b' : 'w');

/** Spielende laut chess.js (nicht laut Engine): Text oder null. */
export function gameOverText(fen: string): string | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  if (c.isCheckmate()) return c.turn() === 'w' ? 'Schachmatt – Schwarz gewinnt' : 'Schachmatt – Weiß gewinnt';
  if (c.isStalemate()) return 'Patt – Remis';
  if (c.isDraw()) return 'Remis';
  return null;
}

export interface EvalView {
  bar: HTMLElement;
  num: HTMLElement;
  status: HTMLElement;
  lines: HTMLElement;
}

/** Balken, Zahl, Einschätzung und die Linien-Knöpfe aus den Engine-Linien; liefert die Pfeile dazu. */
export function renderEval(v: EvalView, fen: string, lines: EngineLine[], onPick: (uci: string) => void): BoardArrow[] {
  const stm = sideToMove(fen);
  const top = lines[0];
  const share = top ? whiteShare(toWhite(top.score, stm)) : 50;
  v.bar.style.setProperty('--white', `${share}%`);
  v.num.textContent = top ? formatEval(toWhite(top.score, stm)) : '';
  if (top) v.status.textContent = `${describeEval(toWhite(top.score, stm))} · Tiefe ${top.depth}`;
  const arrows: BoardArrow[] = [];
  const buttons = lines.slice(0, 3).filter((l) => l.pv.length > 0).map((l, i) => {
    const uci = l.pv[0];
    arrows.push({ from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square, kind: i === 0 ? 'best' : 'alt' });
    const b = h('button', { class: 'pv-line', type: 'button', 'data-testid': `pv-${i + 1}`, 'data-close-sheet': '' },
      h('span', { class: 'pv-eval' }, formatEval(toWhite(l.score, stm))),
      h('span', { class: 'pv-moves' }, lineToDisplay(fen, l.pv, 8)));
    b.addEventListener('click', () => onPick(uci));
    return b;
  });
  v.lines.replaceChildren(...buttons);
  return arrows;
}

/** Roter Pfeil der Widerlegung obenauf; ein gleicher grüner oder blauer Pfeil fällt weg. */
export function withThreat(arrows: BoardArrow[], threat: { from: Square; to: Square } | null | undefined): BoardArrow[] {
  if (!threat) return arrows;
  return [
    ...arrows.filter((a) => a.from !== threat.from || a.to !== threat.to),
    { from: threat.from, to: threat.to, kind: 'threat' },
  ];
}

/** Zustand ohne Linien: Text in der Einschätzung, Balken neutral (bzw. beim Matt beim Sieger). */
export function renderEvalMessage(v: EvalView, text: string, share = 50, num = ''): void {
  v.bar.style.setProperty('--white', `${share}%`);
  v.num.textContent = num;
  v.status.textContent = text;
  v.lines.replaceChildren();
}

function moveLabel(node: MoveNode, first: boolean): string {
  const parentFen = node.parent!.fen;
  const num = parentFen.split(' ')[5] ?? '1';
  const san = toDisplaySan(node.san);
  if (sideToMove(parentFen) === 'w') return `${num}. ${san}`;
  return first ? `${num}… ${san}` : san;
}

/** Zugliste als Knöpfe; der aktuelle Zug ist hervorgehoben. */
export function renderMoveList(container: HTMLElement, tree: MoveTree, onGo: (n: MoveNode) => void): void {
  let current: HTMLElement | null = null;
  const buttons = tree.line().map((node, i) => {
    const isCur = node === tree.current;
    const b = h('button', { class: isCur ? 'mv current' : 'mv', type: 'button', 'aria-current': isCur ? 'true' : undefined },
      moveLabel(node, i === 0));
    b.addEventListener('click', () => onGo(node));
    if (isCur) current = b;
    return b;
  });
  container.replaceChildren(...buttons);
  if (current) (current as HTMLElement).scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  else container.scrollLeft = 0;
}

/** Kontextzeile über der Eingabe: Fehler, Auswahl oder „Auch möglich: …“. */
export function renderContext(
  container: HTMLElement,
  s: { error: boolean; options: { uci: string; display: string }[]; siblings: MoveNode[] },
  onOption: (uci: string) => void,
  onSibling: (n: MoveNode) => void,
): void {
  if (s.error) {
    container.replaceChildren(h('span', { class: 'input-error', 'data-testid': 'input-error', role: 'alert' }, 'Zug nicht möglich'));
    return;
  }
  if (s.options.length > 0) {
    const opts = s.options.map((o) => {
      const b = h('button', { class: 'chip', type: 'button', 'data-testid': 'input-option' }, o.display);
      b.addEventListener('click', () => onOption(o.uci));
      return b;
    });
    container.replaceChildren(h('span', { class: 'ctx-label' }, 'Welcher Zug?'), ...opts);
    return;
  }
  if (s.siblings.length > 0) {
    const sibs = s.siblings.map((n) => {
      const b = h('button', { class: 'chip', type: 'button', 'data-action': 'sibling' }, toDisplaySan(n.san));
      b.addEventListener('click', () => onSibling(n));
      return b;
    });
    container.replaceChildren(h('span', { class: 'ctx-label' }, 'Auch möglich:'), ...sibs);
    return;
  }
  container.replaceChildren();
}
