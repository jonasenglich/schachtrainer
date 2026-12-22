import { Chess } from 'chess.js';
import { createBoard, type Board } from '../board/board';
import { createMoveInput, type MoveInput } from '../board/moveInput';
import { MoveTree, type MoveNode } from '../chess/moveTree';
import { parseMoveInput } from '../chess/notation';
import { placementFromFen, START_FEN } from '../core/fen';
import type { Square } from '../core/squares';
import { createBrowserEngine } from '../engine/browserEngine';
import type { EngineClient, EngineLine } from '../engine/engineClient';
import { loadSettings } from '../settings';
import {
  gameOverText, renderContext, renderEval, renderEvalMessage, renderMoveList, type EvalView,
} from './analysisParts';
import { h, topbar } from './dom';
import { openPromotionDialog } from './promotionDialog';
import type { Go, Screen } from './router';

/** Plant das Neuzeichnen der Engine-Anzeige (Standard: nächster Frame; Tests: sofort). */
export type Schedule = (cb: () => void) => void;
const nextFrame: Schedule = (cb) => {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => cb());
  else setTimeout(cb, 16);
};
const DEPTH = 18;

/**
 * Gültig für chess.js und das Brett, und die Seite, die NICHT am Zug ist, steht nicht im Schach
 * (chess.js erlaubt das, Stockfish bricht dabei ab).
 */
function isValidFen(fen: string): boolean {
  try {
    const f = new Chess(fen).fen().split(' ');
    placementFromFen(fen);
    f[1] = f[1] === 'w' ? 'b' : 'w';
    f[3] = '-';
    return !new Chess(f.join(' ')).isCheck();
  } catch {
    return false;
  }
}

function makeTree(fen?: string): MoveTree {
  return new MoveTree(fen && isValidFen(fen) ? fen : START_FEN);
}

export function analysisScreen(
  go: Go,
  params?: { fen?: string },
  createEngine: () => EngineClient = createBrowserEngine,
  schedule: Schedule = nextFrame,
): Screen {
  let el: HTMLElement | null = null;
  let board: Board | null = null;
  let engine: EngineClient | null = null;
  let engineState: 'starting' | 'ready' | 'failed' = 'starting';
  let unmounted = false;
  let tree = makeTree(params?.fen);
  let over: string | null = null;
  let lines: EngineLine[] = [];
  let renderQueued = false;
  let inputError = false;
  let options: { uci: string; display: string }[] = [];

  return {
    mount(root) {
      const settings = loadSettings();
      let orientation = settings.orientation;
      const btn = (action: string, label: string, extra: Record<string, string> = {}) =>
        h('button', { class: 'btn', type: 'button', 'data-action': action, ...extra }, label);

      // 1. Kopfzeile mit Drehen und Menü
      const header = topbar(go, 'Analyse');
      const flip = btn('flip', 'Drehen');
      const more = btn('more', '⋯', { 'aria-label': 'Weitere Aktionen', 'aria-haspopup': 'menu', 'aria-expanded': 'false' });
      const newStart = btn('new-start', 'Neue Stellung (Grundstellung)', { role: 'menuitem' });
      const enterFen = btn('enter-fen', 'Stellung eingeben (FEN)', { role: 'menuitem' });
      const menu = h('div', { class: 'menu', role: 'menu', hidden: '' }, newStart, enterFen);
      header.append(h('span', { class: 'spacer' }), flip, more, menu);

      // 2. Balken mit Zahl
      const view: EvalView = {
        bar: h('div', { class: 'evalbar', 'aria-hidden': 'true' }),
        num: h('span', { class: 'evalnum', 'data-testid': 'eval' }),
        status: h('div', { class: 'status', 'data-testid': 'status' }),
        best: h('div', { class: 'best-reply', 'data-testid': 'best-reply' }),
        lines: h('div', { class: 'lines' }),
      };
      // 3. Brett
      const holder = h('div', { class: 'board-holder' });
      // 6. Zugliste mit Nebenvarianten-Hinweis
      const movesEl = h('div', { class: 'moves' });
      const variation = h('div', { class: 'variation' });
      const toMain = btn('to-mainline', 'Zur Hauptlinie');
      const varHint = h('span', { class: 'var-hint' }, 'Nebenvariante');
      // 7. Navigation
      const navStart = btn('start', '⏮', { 'aria-label': 'Zum Anfang' });
      const navBack = btn('back', '◀', { 'aria-label': 'Zurück' });
      const navFwd = btn('forward', '▶', { 'aria-label': 'Vor' });
      const navEnd = btn('end', '⏭', { 'aria-label': 'Zum Ende' });
      const engineMove = btn('engine-move', 'KI-Zug');
      // 8. Eingabe und Kontextzeile (Fehler, Auswahl, „Auch möglich“)
      const input = h('input', {
        class: 'move-input', type: 'text', 'data-testid': 'move-input', placeholder: 'Zug eingeben (z. B. SG5)',
        enterkeyhint: 'go', autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false',
        'aria-label': 'Zug eingeben',
      });
      const playInput = btn('play-input', 'Ziehen');
      const context = h('div', { class: 'context', 'aria-live': 'polite' });

      const screenEl = h('div', { class: 'screen analysis' },
        header,
        h('div', { class: 'evalrow' }, view.bar, view.num),
        holder,
        h('div', { class: 'info' }, view.status, view.best),
        view.lines,
        h('div', { class: 'moves-row' }, movesEl, variation),
        h('div', { class: 'nav' }, navStart, navBack, navFwd, navEnd, engineMove),
        context, // über der Eingabe, damit die iOS-Tastatur Fehler und Auswahl nicht verdeckt
        h('div', { class: 'input-row' }, input, playInput));
      el = screenEl;
      root.append(screenEl);

      const b = createBoard(holder, {
        orientation, showLabels: settings.showLabels, placement: placementFromFen(tree.current.fen),
        onSquareTap: (sq) => moveInput.onTap(sq),
        onDragMove: (from, to) => moveInput.onDrag(from, to),
        canDrag: (sq) => moveInput.canDrag(sq),
      });
      board = b;
      const moveInput: MoveInput = createMoveInput({
        board: b,
        getFen: () => tree.current.fen,
        onMove: (uci) => play(uci),
        choosePromotion: (color) => (unmounted ? Promise.resolve(null) : openPromotionDialog(screenEl, color)),
      });

      function play(uci: string): void {
        if (unmounted) return;
        if (tree.play(uci)) update();
      }
      function goTo(node: MoveNode): void {
        if (unmounted || node === tree.current) return;
        tree.goTo(node);
        update();
      }
      function navigate(step: () => void): void {
        const before = tree.current;
        step();
        if (tree.current !== before) update();
      }
      function rebuild(fen: string): void {
        tree = new MoveTree(fen); // alte Knoten fallen weg, nie mehr goTo auf sie
        update();
      }

      function renderEngine(): void {
        if (unmounted || !board) return;
        let arrows: ReturnType<typeof renderEval> = [];
        if (over) {
          const mate = over.startsWith('Schachmatt');
          const whiteWins = over.endsWith('Weiß gewinnt');
          renderEvalMessage(view, over, mate ? (whiteWins ? 100 : 0) : 50, mate ? (whiteWins ? '1–0' : '0–1') : '½–½');
        } else if (engineState === 'failed') {
          renderEvalMessage(view, 'KI nicht verfügbar');
        } else if (engineState === 'starting') {
          renderEvalMessage(view, 'KI startet …');
        } else if (lines.length === 0) {
          renderEvalMessage(view, 'KI rechnet …');
        } else {
          arrows = renderEval(view, tree.current.fen, lines, play);
        }
        board.setArrows(arrows);
        engineMove.disabled = !(lines[0]?.pv.length);
      }
      function queueRender(): void {
        if (renderQueued) return;
        renderQueued = true;
        schedule(() => { renderQueued = false; renderEngine(); });
      }
      function engineFailed(): void {
        if (unmounted) return;
        engineState = 'failed';
        try { engine?.dispose(); } catch { /* schon weg */ }
        engine = null;
        lines = [];
        renderEngine();
      }
      function requestAnalysis(): void {
        if (!engine || engineState !== 'ready') return;
        if (over) { void engine.stop().catch(() => {}); return; }
        const fen = tree.current.fen;
        engine.analyze(fen, DEPTH, (ls) => {
          if (unmounted || fen !== tree.current.fen) return; // veraltet
          lines = ls;
          queueRender();
        }).then((res) => {
          if (unmounted || res === null || fen !== tree.current.fen) return;
          lines = res;
          renderEngine();
        }, () => engineFailed());
      }

      function renderCtx(): void {
        renderContext(context, { error: inputError, options, siblings: tree.siblings(tree.current) },
          (uci) => { input.blur(); play(uci); }, goTo);
      }
      function clearInputState(): void {
        if (!inputError && options.length === 0) return;
        inputError = false;
        options = [];
        renderCtx();
      }
      function submitInput(): void {
        const text = input.value;
        if (!text.trim()) return;
        const r = parseMoveInput(text, tree.current.fen);
        if (r.kind === 'move') { input.blur(); play(r.uci); return; } // Tastatur zu, Stellung sichtbar
        // Bei Fehler oder Auswahl bleibt der Fokus, damit man korrigieren kann.
        inputError = r.kind === 'invalid';
        options = r.kind === 'ambiguous' ? r.options : [];
        renderCtx();
      }

      /** Nach jeder Stellungsänderung: Brett, Listen, Eingabe-Auswahl, Engine. */
      function update(): void {
        if (unmounted || !board) return;
        const node = tree.current;
        moveInput.clear();
        board.setPlacement(placementFromFen(node.fen));
        board.clearHighlights('lastmove');
        if (node.uci) {
          board.highlight(node.uci.slice(0, 2) as Square, 'lastmove');
          board.highlight(node.uci.slice(2, 4) as Square, 'lastmove');
        }
        over = gameOverText(node.fen);
        lines = [];
        input.value = ''; // kein alter Text gegen die neue Stellung
        inputError = false;
        options = [];
        renderMoveList(movesEl, tree, goTo);
        variation.replaceChildren(...(tree.isMainline(node) ? [] : [varHint, toMain]));
        renderCtx();
        navStart.disabled = navBack.disabled = !node.parent;
        navFwd.disabled = navEnd.disabled = node.children.length === 0;
        renderEngine();
        requestAnalysis();
      }

      // Bedienung
      const closeMenu = () => { menu.hidden = true; more.setAttribute('aria-expanded', 'false'); };
      more.addEventListener('click', () => {
        menu.hidden = !menu.hidden;
        more.setAttribute('aria-expanded', String(!menu.hidden));
      });
      screenEl.addEventListener('click', (e) => {
        const t = e.target as Node;
        if (!menu.hidden && !menu.contains(t) && !more.contains(t)) closeMenu();
      });
      newStart.addEventListener('click', () => { closeMenu(); rebuild(START_FEN); });
      enterFen.addEventListener('click', () => {
        closeMenu();
        const raw = window.prompt('Stellung als FEN eingeben:', tree.current.fen);
        if (raw === null || raw.trim() === '') return;
        const fen = raw.trim().replace(/\s+/g, ' ');
        if (!isValidFen(fen)) { window.alert('Diese Stellung ist ungültig.'); return; }
        rebuild(fen);
      });
      flip.addEventListener('click', () => {
        orientation = orientation === 'white' ? 'black' : 'white';
        board?.setOrientation(orientation);
      });
      toMain.addEventListener('click', () => goTo(tree.mainlineNodeAt(tree.current)));
      navStart.addEventListener('click', () => navigate(() => tree.toStart()));
      navBack.addEventListener('click', () => navigate(() => tree.back()));
      navFwd.addEventListener('click', () => navigate(() => tree.forward()));
      navEnd.addEventListener('click', () => navigate(() => tree.toEnd()));
      engineMove.addEventListener('click', () => { const uci = lines[0]?.pv[0]; if (uci) play(uci); });
      input.addEventListener('input', clearInputState);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); submitInput(); }
      });
      playInput.addEventListener('click', submitInput);

      update();

      // Engine starten; schlägt das fehl, bleibt alles andere bedienbar.
      try {
        engine = createEngine();
      } catch {
        engineFailed();
        return;
      }
      engine.init().then(() => {
        if (unmounted) return;
        engineState = 'ready';
        renderEngine();
        requestAnalysis(); // die dann aktuelle Stellung
      }, () => engineFailed());
    },
    unmount() {
      unmounted = true;
      try { engine?.dispose(); } catch { /* schon weg */ }
      engine = null;
      board?.destroy();
      board = null;
      el?.querySelectorAll('.promotion-overlay').forEach((o) => o.remove());
      el?.remove();
      el = null;
    },
  };
}
