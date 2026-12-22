import { Chess } from 'chess.js';
import { createBoard, type Board } from '../board/board';
import { createMoveInput, type MoveInput } from '../board/moveInput';
import { lineToDisplay, toDisplaySan, uciToSan } from '../chess/notation';
import { placementFromFen, START_FEN } from '../core/fen';
import type { Square } from '../core/squares';
import { createBrowserEngine } from '../engine/browserEngine';
import type { EngineClient } from '../engine/engineClient';
import { noun, sq, the } from '../explain/german';
import type { Explanation } from '../explain/types';
import { displayName, loadBook, type OpeningBook } from '../openings/book';
import { buildPracticeTree, startRun, type PracticeResult, type PracticeRun } from '../openings/practice';
import { loadProgress, recordAnswer } from '../openings/progress';
import type { Opening } from '../openings/types';
import { loadSettings } from '../settings';
import { h } from './dom';
import { createExplainPanel, type ExplainPanel } from './explainPanel';
import { baseLine } from './openingsCommon';
import './practice.css';
import { createMoveExplainer, type MoveExplainer } from './practiceExplain';
import { openPromotionDialog } from './promotionDialog';
import type { Go, Screen } from './router';

/** Pause vor dem Zug des Gegners. */
export const REPLY_DELAY = 700;

const display = (fen: string, uci: string): string => {
  const san = uciToSan(fen, uci);
  return san ? toDisplaySan(san) : sq(uci.slice(2, 4));
};
const fenAfter = (fen: string, uci: string): string => {
  const c = new Chess(fen);
  c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return c.fen();
};
const squares = (uci: string) => ({ from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square });

/** „Nach 3… LC5“ bzw. „Erster Zug“. */
function afterText(history: string[]): string {
  if (history.length === 0) return 'Erster Zug';
  const c = new Chess();
  for (const u of history.slice(0, -1)) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  return `Nach ${lineToDisplay(c.fen(), history.slice(-1))}`;
}

/** Ehrliche Einordnung eines Zuges, der nicht gelernt wird. */
function wrongText(move: string, e: Explanation | null): string {
  if (e?.verdict.special === 'checkmate') return `${move} ist sogar matt! Der gelernte Zug ist hier aber ein anderer.`;
  if (e?.verdict.category === 'best') return `${move} findet die KI sehr gut. Es ist nur nicht der gelernte Zug.`;
  if (e?.verdict.category === 'good') return `${move} ist spielbar, aber nicht der gelernte Zug.`;
  return `${move} ist hier nicht der Buchzug.`;
}

export function openingPracticeScreen(
  go: Go,
  params: { id: string; side: 'white' | 'black' },
  createEngine: () => EngineClient = createBrowserEngine,
  rng: () => number = Math.random,
): Screen {
  const side = params?.side === 'black' ? 'black' : 'white';
  const opponentName = side === 'white' ? 'Schwarz' : 'Weiß';
  let el: HTMLElement | null = null;
  let board: Board | null = null;
  let panel: ExplainPanel | null = null;
  let explainer: MoveExplainer | null = null;
  let unmounted = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const btn = (action: string, label: string, onClick: () => void, cls = 'btn'): HTMLButtonElement => {
    const b = h('button', { class: cls, type: 'button', 'data-action': action }, label);
    b.addEventListener('click', onClick);
    return b;
  };
  const toList = () => btn('to-list', 'Zur Liste', () => go('openings'));

  const topbar = (title: string): HTMLElement => h('header', { class: 'topbar' },
    btn('to-list', '‹ Eröffnungen', () => go('openings'), 'back'), h('span', { class: 'topbar-title' }, title));

  function showProblem(root: HTMLElement, text: string): void {
    root.replaceChildren(topbar('Eröffnung üben'),
      h('p', { class: 'intro', role: 'alert', 'data-testid': 'practice-problem' }, text),
      h('div', { class: 'practice-actions' }, toList()));
  }

  function build(root: HTMLElement, book: OpeningBook, opening: Opening): void {
    const settings = loadSettings();
    const tree = buildPracticeTree(book, opening, baseLine(book, opening));
    const status = h('div', { class: 'practice-status', role: 'status', 'data-testid': 'practice-status' });
    const name = h('div', { class: 'practice-name', 'data-testid': 'practice-name' });
    const holder = h('div', { class: 'board-holder' });
    const actions = h('div', { class: 'practice-actions' });
    const below = h('div', { class: 'practice-below' });
    const note = h('p', { class: 'explain-note', 'data-testid': 'practice-reply' });
    root.replaceChildren(topbar(displayName(opening)), h('div', { class: 'practice-head' }, status, name),
      holder, actions, below);

    const b = createBoard(holder, {
      orientation: side, showLabels: settings.showLabels, placement: placementFromFen(START_FEN),
      onSquareTap: (s) => { if (myTurn) input.onTap(s); },
      onDragMove: (from, to) => { if (myTurn) input.onDrag(from, to); },
      canDrag: (s) => myTurn && input.canDrag(s),
    });
    board = b;
    const p = createExplainPanel({ sheetRoot: root, note });
    panel = p;
    const ex = createMoveExplainer(createEngine, settings.explainLevel);
    explainer = ex;

    let run: PracticeRun;
    let myTurn = false;
    let tips = 0;
    const input: MoveInput = createMoveInput({
      board: b,
      getFen: () => run.fen,
      onMove: (uci) => { if (myTurn && !unmounted) onUserMove(uci); },
      choosePromotion: (color) => (unmounted ? Promise.resolve(null) : openPromotionDialog(root, color)),
    });

    const nameAt = (history: string[]): string | null => {
      const o = book.nameOf(history);
      return o ? displayName(o) : null;
    };
    function showPosition(fen: string, last: string | undefined): void {
      input.clear();
      b.clearHighlights();
      b.setArrows([]);
      b.setPlacement(placementFromFen(fen));
      if (last) {
        b.highlight(squares(last).from, 'lastmove');
        b.highlight(squares(last).to, 'lastmove');
      }
    }
    /** Räumt Erklärung und Hinweise zur vorigen Stellung ab. */
    function clearExplanation(): void {
      ex.cancel();
      p.setMessage('');
      note.textContent = '';
    }
    const whatIf = (extra: string[] = []) =>
      btn('what-if', 'Was wenn …?', () => go('analysis', { moves: [...run.history, ...extra] }));
    const later = (fn: () => void) => {
      clearTimeout(timer);
      timer = setTimeout(() => { if (!unmounted) fn(); }, REPLY_DELAY);
    };
    /** `uci`: abgefragter Zug, bei einer richtigen Antwort der gespielte. */
    function record(uci: string, correct: boolean): void {
      if (run.attempt(correct)) recordAnswer(run.fen, uci, correct);
    }

    function startNew(): void {
      run = startRun({ book, tree, side, progress: loadProgress(), rng });
      below.replaceChildren(p.el);
      clearExplanation();
      showPosition(run.fen, undefined);
      status.textContent = side === 'white' ? 'Du spielst Weiß und fängst an.' : 'Du spielst Schwarz. Weiß fängt an.';
      name.textContent = '';
      next();
    }

    /** Wer ist dran? */
    function next(): void {
      myTurn = false;
      const turn = run.turn();
      if (turn === 'user') { userTurn(); return; }
      actions.replaceChildren(whatIf());
      later(turn === 'end' ? showResult : opponentMove);
    }
    function opponentMove(): void {
      const fen = run.fen;
      const r = run.reply();
      if (!r) { showResult(); return; }
      clearExplanation();
      showPosition(run.fen, r.uci);
      status.textContent = `${r.deviation ? 'Abweichung! ' : ''}${opponentName} spielt ${display(fen, r.uci)}.`;
      name.textContent = nameAt(run.history) ?? name.textContent;
      if (run.turn() === 'user') status.append(' Du bist dran.');
      next();
    }

    function userTurn(): void {
      myTurn = true;
      tips = 0;
      actions.replaceChildren(btn('tip', 'Tipp', showTip), whatIf());
    }
    function showTip(): void {
      const uci = run.expected();
      if (!uci) return;
      record(uci, false); // mit Tipp zählt nicht als gewusst
      tips++;
      const { from, to } = squares(uci);
      const piece = new Chess(run.fen).get(from)!.type;
      if (tips === 1) {
        status.textContent = `Tipp: Zieh mit ${the(piece, 'dat')}.`;
        return;
      }
      const castles = uciToSan(run.fen, uci)?.startsWith('O-O');
      status.textContent = `Tipp: ${noun(piece)} nach ${sq(to)}${castles ? ' (Rochade)' : ''}.`;
      b.highlight(to, 'target');
      actions.querySelector('[data-action="tip"]')?.setAttribute('disabled', '');
    }

    function onUserMove(uci: string): void {
      const move = display(run.fen, uci);
      const verdict = run.judge(uci);
      myTurn = false;
      if (verdict === 'expected' || verdict === 'theory') { accept(uci, move, verdict === 'theory'); return; }
      clearExplanation();
      showPosition(fenAfter(run.fen, uci), uci);
      const expected = run.expected();
      const retry = btn('retry', 'Nochmal versuchen', () => back('Du bist dran. Welcher Zug gehört hierher?'));
      if (verdict === 'other-line') {
        const reached = nameAt([...run.history, uci]);
        const other = reached && reached !== nameAt(run.history) ? reached : ''; // sonst hat der Zug keinen eigenen Namen
        status.textContent = `Hier ist ein anderer Zug gesucht. ${move} ist aber auch Theorie.`;
        note.textContent = other;
        actions.replaceChildren(retry, btn('continue-theory', 'Damit weiterspielen', () => accept(uci, move, true, false)));
        ex.explain(run.history, uci, { theory: other, hide: expected }, (u) => {
          if (u.kind === 'message') { p.setMessage(u.text); return; }
          p.setExplanation(move, u.explanation); // nennt den Namen selbst
          note.textContent = '';
        });
        return;
      }
      if (expected) record(expected, false);
      b.highlight(squares(uci).to, 'wrong');
      status.textContent = wrongText(move, null);
      actions.replaceChildren(retry, btn('show-move', 'Zug zeigen', showMove), whatIf([uci]));
      const fen = fenAfter(run.fen, uci);
      ex.explain(run.history, uci, { hide: expected }, (u) => {
        if (u.kind === 'message') { p.setMessage(u.text); return; }
        const e = u.explanation;
        status.textContent = wrongText(move, e);
        p.setExplanation(move, e);
        note.textContent = u.reply ? `Stärkste Antwort von ${opponentName}: ${display(fen, u.reply)}.` : '';
        const arrow = e.threat ?? (u.reply ? squares(u.reply) : null);
        b.setArrows(arrow ? [{ from: arrow.from, to: arrow.to, kind: e.threat ? 'threat' : 'alt' }] : []);
      });
    }

    function accept(uci: string, move: string, theory: boolean, count = true): void {
      if (count) record(uci, true);
      clearExplanation();
      run.play(uci);
      showPosition(run.fen, uci);
      b.highlight(squares(uci).to, 'correct');
      status.textContent = theory ? `Richtig: ${move} ist auch Theorie.` : `Richtig: ${move}.`;
      name.textContent = nameAt(run.history) ?? name.textContent;
      next();
    }
    function back(text: string): void {
      clearExplanation();
      showPosition(run.fen, run.history.at(-1));
      status.textContent = text;
      userTurn();
    }
    function showMove(): void {
      const uci = run.expected();
      if (!uci) return;
      const move = display(run.fen, uci);
      back(`Gelernt wird ${move}. Spiel den Zug jetzt selbst.`);
      actions.replaceChildren(whatIf());
      b.setArrows([{ ...squares(uci), kind: 'best' }]);
      ex.explain(run.history, uci, { theory: nameAt([...run.history, uci]) ?? displayName(opening) }, (u) => {
        if (u.kind === 'message') p.setMessage(u.text);
        else p.setExplanation(move, u.explanation);
      });
    }

    function resultRow(r: PracticeResult): HTMLElement {
      const row = btn('show-position', `${afterText(r.history)}: ${display(r.fen, r.expected)}`, () => {
        showPosition(r.fen, r.history.at(-1));
        b.setArrows([{ ...squares(r.expected), kind: 'best' }]);
        below.querySelectorAll('[aria-pressed]').forEach((x) => x.setAttribute('aria-pressed', String(x === row)));
        b.el.scrollIntoView?.({ block: 'nearest' });
      }, 'practice-row');
      row.setAttribute('aria-pressed', 'false');
      return row;
    }
    function showResult(): void {
      myTurn = false;
      clearExplanation();
      const all = run.results;
      const missed = all.filter((r) => !r.correct);
      const right = all.length - missed.length;
      status.textContent = 'Geschafft! Hier endet die Übung.';
      actions.replaceChildren(btn('again', 'Nochmal', startNew), toList());
      below.replaceChildren(h('div', { class: 'practice-result', 'data-testid': 'practice-result' },
        h('h2', {}, all.length === 0
          ? 'In dieser Zugfolge gab es für dich nichts abzufragen.'
          : `${right} von ${all.length} auf Anhieb richtig`),
        ...(missed.length > 0
          ? [h('p', {}, 'Diese Stellungen kommen wieder dran. Tippe eine an, um sie zu sehen:'), ...missed.map(resultRow)]
          : all.length > 0 ? [h('p', {}, 'Alles gewusst!')] : [])));
    }

    startNew();
  }

  return {
    mount(root) {
      const screenEl = h('div', { class: 'screen practice' }, topbar('Eröffnung üben'),
        h('p', { class: 'intro', role: 'status' }, 'Eröffnung wird geladen …'));
      el = screenEl;
      root.append(screenEl);
      loadBook().then((book) => {
        if (unmounted) return;
        const opening = params?.id ? book.byId(params.id) : null;
        if (opening) build(screenEl, book, opening);
        else showProblem(screenEl, 'Diese Eröffnung wurde nicht gefunden. Such dir in der Liste eine andere aus.');
      }).catch((err) => {
        if (unmounted) return;
        console.error(err);
        showProblem(screenEl, 'Die Eröffnungen konnten nicht geladen werden. Bitte versuche es noch einmal.');
      });
    },
    unmount() {
      unmounted = true;
      clearTimeout(timer);
      explainer?.destroy();
      panel?.destroy();
      board?.destroy();
      explainer = null;
      panel = null;
      board = null;
      el?.querySelectorAll('.promotion-overlay').forEach((o) => o.remove());
      el?.remove();
      el = null;
    },
  };
}
