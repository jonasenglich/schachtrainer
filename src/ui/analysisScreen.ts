import { createBoard, type Board } from '../board/board';
import { createMoveInput, type MoveInput } from '../board/moveInput';
import { MoveTree, type MoveNode } from '../chess/moveTree';
import { parseMoveInput, toDisplaySan } from '../chess/notation';
import { placementFromFen, START_FEN } from '../core/fen';
import type { Square } from '../core/squares';
import { createAnalyst, type Analyst } from '../engine/analyst';
import { createBrowserEngine } from '../engine/browserEngine';
import type { EngineClient } from '../engine/engineClient';
import { describeEval, toWhite } from '../engine/evalText';
import type { PositionAnalysis } from '../explain/types';
import { loadBook, type OpeningBook } from '../openings/book';
import { loadSettings } from '../settings';
import { inspectNode, plainSuggestion, type NodeInsight } from './analysisExplain';
import {
  renderContext, renderEval, renderEvalMessage, renderMoveList, sideToMove, withThreat,
} from './analysisParts';
import { buildTree, gameOver, isValidFen, type AnalysisParams, type GameOver } from './analysisPosition';
import { createAnalysisView } from './analysisView';
import { createExplainPanel, type ExplainPanel } from './explainPanel';
import { openPromotionDialog } from './promotionDialog';
import type { Go, Screen } from './router';

/** Plant das Neuzeichnen der Engine-Anzeige (Standard: nächster Frame; Tests: sofort). */
export type Schedule = (cb: () => void) => void;
const nextFrame: Schedule = (cb) => {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => cb());
  else setTimeout(cb, 16);
};
const NOTHING: NodeInsight = { analysis: null, explanation: null, suggestion: null };

export function analysisScreen(
  go: Go,
  params?: AnalysisParams,
  createEngine: () => EngineClient = createBrowserEngine,
  schedule: Schedule = nextFrame,
): Screen {
  let el: HTMLElement | null = null;
  let board: Board | null = null;
  let panel: ExplainPanel | null = null;
  let engine: EngineClient | null = null;
  let analyst: Analyst | null = null;
  let engineState: 'starting' | 'ready' | 'failed' = 'starting';
  let unmounted = false;
  let book: OpeningBook | null = null;
  let tree = buildTree(params);
  let over: GameOver | null = null;
  /** Fertige Ergebnisse zur aktuellen Stellung. */
  let insight = NOTHING;
  /** Zwischenstand; zählt nur, bis das erste fertige Ergebnis da ist. */
  let interim: PositionAnalysis | null = null;
  let finished = false;
  let focusId = 0;
  let renderQueued = false;
  let inputError = false;
  let options: { uci: string; display: string }[] = [];

  return {
    mount(root) {
      const settings = loadSettings();
      let orientation = params?.orientation ?? settings.orientation;
      const v = createAnalysisView(go);
      const { input } = v;
      el = v.el;
      const p = createExplainPanel({
        sheetRoot: v.el, note: v.note, extra: v.engineSection,
        onPlay: (uci, kind) => {
          const node = tree.current;
          if (kind === 'better' && node.parent) tree.goTo(node.parent); // an die Stelle des gespielten Zuges
          if (tree.play(uci)) update();
          else tree.goTo(node);
        },
      });
      panel = p;
      v.assemble(p.el);
      root.append(v.el);

      const b = createBoard(v.holder, {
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
        choosePromotion: (color) => (unmounted ? Promise.resolve(null) : openPromotionDialog(v.el, color)),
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

      /** Text ohne Erklärung: Spielende, Zustand der KI oder die nüchterne Einschätzung. */
      function neutralText(): string {
        if (over) return over.text;
        if (engineState === 'failed') return 'KI nicht verfügbar';
        if (engineState === 'starting') return 'KI startet …';
        const top = insight.analysis?.lines[0];
        const waiting = !!tree.current.parent && !finished; // die Erklärung kommt noch
        return top && !waiting ? describeEval(toWhite(top.score, sideToMove(tree.current.fen))) : 'KI rechnet …';
      }
      function render(): void {
        if (unmounted || !board) return;
        const node = tree.current;
        const lines = over ? [] : (insight.analysis ?? interim)?.lines ?? [];
        let arrows: ReturnType<typeof renderEval> = [];
        if (over) {
          const mate = over.text.startsWith('Schachmatt');
          const whiteWins = over.text.endsWith('Weiß gewinnt');
          renderEvalMessage(v.evalView, over.text, mate ? (whiteWins ? 100 : 0) : 50, mate ? (whiteWins ? '1–0' : '0–1') : '½–½');
        } else if (lines.length > 0) {
          arrows = renderEval(v.evalView, node.fen, lines, play);
        } else {
          renderEvalMessage(v.evalView, neutralText());
        }
        const e = insight.explanation;
        board.setArrows(withThreat(arrows, e?.threat));
        if (e) p.setExplanation(toDisplaySan(node.san), e);
        else p.setMessage(neutralText());
        v.noteText.textContent = e ? over?.text ?? (engineState === 'failed' ? 'KI nicht verfügbar' : '') : '';
        v.restart.hidden = engineState !== 'failed';
        p.setSuggestion(insight.suggestion ?? plainSuggestion(node.fen, lines));
        v.engineMove.disabled = !lines[0]?.pv.length;
      }
      /** Fertige Ergebnisse neu auswerten und zeichnen. */
      function refresh(): void {
        if (unmounted) return;
        insight = analyst && !over?.byHistory
          ? inspectNode(tree.current, over !== null, analyst, book, settings.explainLevel)
          : NOTHING;
        render();
      }
      function queueRender(): void {
        if (renderQueued) return;
        renderQueued = true;
        schedule(() => { renderQueued = false; render(); });
      }
      function engineFailed(failed: EngineClient | null): void {
        if (unmounted || failed !== engine) return; // späte Meldung einer schon ersetzten KI
        engineState = 'failed';
        try { engine?.dispose(); } catch { /* schon weg */ }
        engine = null;
        interim = null;
        refresh();
      }
      function requestAnalysis(): void {
        const id = ++focusId;
        if (!analyst || engineState !== 'ready') return;
        const node = tree.current;
        const fens = over ? [] : [node.fen];
        if (node.parent && !over?.byHistory) fens.push(node.parent.fen); // für den Vergleich vorher/nachher
        if (fens.length === 0) { void analyst.stop().catch(() => {}); return; }
        const source = engine;
        const stale = () => unmounted || id !== focusId || source !== engine;
        analyst.focus(fens, (a, done) => {
          if (stale()) return;
          if (done) refresh();
          else if (a.fen === node.fen && !insight.analysis) { interim = a; queueRender(); }
        }).then(() => {
          if (stale()) return;
          finished = true;
          refresh();
        }, () => engineFailed(source));
      }
      /** Startet die KI (auch neu nach einem Ausfall); schlägt das fehl, bleibt alles andere bedienbar. */
      function startEngine(): void {
        engineState = 'starting';
        analyst = null;
        try {
          engine = createEngine();
          analyst = createAnalyst(engine);
        } catch {
          engineFailed(engine);
          return;
        }
        refresh();
        const started = engine;
        started.init().then(() => {
          if (unmounted || started !== engine) return;
          engineState = 'ready';
          refresh();
          requestAnalysis(); // die dann aktuelle Stellung
        }, () => engineFailed(started));
      }

      function renderCtx(): void {
        renderContext(v.context, { error: inputError, options, siblings: tree.siblings(tree.current) },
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
        over = gameOver(node);
        interim = null;
        finished = false;
        input.value = ''; // kein alter Text gegen die neue Stellung
        inputError = false;
        options = [];
        renderMoveList(v.moves, tree, goTo);
        v.variation.replaceChildren(...(tree.isMainline(node) ? [] : [v.varHint, v.toMain]));
        renderCtx();
        v.navStart.disabled = v.navBack.disabled = !node.parent;
        v.navFwd.disabled = v.navEnd.disabled = node.children.length === 0;
        refresh();
        requestAnalysis();
      }

      // Bedienung
      v.newStart.addEventListener('click', () => { v.closeMenu(); rebuild(START_FEN); });
      v.enterFen.addEventListener('click', () => {
        v.closeMenu();
        const raw = window.prompt('Stellung als FEN eingeben:', tree.current.fen);
        if (raw === null || raw.trim() === '') return;
        const fen = raw.trim().replace(/\s+/g, ' ');
        if (!isValidFen(fen)) { window.alert('Diese Stellung ist ungültig.'); return; }
        rebuild(fen);
      });
      v.flip.addEventListener('click', () => {
        orientation = orientation === 'white' ? 'black' : 'white';
        board?.setOrientation(orientation);
      });
      v.toMain.addEventListener('click', () => goTo(tree.mainlineNodeAt(tree.current)));
      v.navStart.addEventListener('click', () => navigate(() => tree.toStart()));
      v.navBack.addEventListener('click', () => navigate(() => tree.back()));
      v.navFwd.addEventListener('click', () => navigate(() => tree.forward()));
      v.navEnd.addEventListener('click', () => navigate(() => tree.toEnd()));
      v.engineMove.addEventListener('click', () => {
        const uci = (insight.analysis ?? interim)?.lines[0]?.pv[0];
        if (uci) play(uci);
      });
      input.addEventListener('input', clearInputState);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); submitInput(); }
      });
      v.playInput.addEventListener('click', submitInput);
      v.restart.addEventListener('click', () => {
        finished = false;
        startEngine();
        p.el.focus({ preventScroll: true }); // der Knopf verschwindet
      });

      update();

      // Theorie kommt nach, sobald das Buch geladen ist; ohne Buch geht alles andere weiter.
      Promise.resolve().then(loadBook).then((loaded) => { book = loaded; refresh(); }).catch(() => {});

      startEngine();
    },
    unmount() {
      unmounted = true;
      panel?.destroy();
      panel = null;
      try { engine?.dispose(); } catch { /* schon weg */ }
      engine = null;
      analyst = null;
      board?.destroy();
      board = null;
      el?.querySelectorAll('.promotion-overlay').forEach((o) => o.remove());
      el?.remove();
      el = null;
    },
  };
}
