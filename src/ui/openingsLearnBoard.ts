import { isTheoryMove } from '../openings/theory';
import { createBoard } from '../board/board';
import { toDisplaySan, uciToSan } from '../chess/notation';
import { placementFromFen, START_FEN } from '../core/fen';
import type { Square } from '../core/squares';
import type { Orientation } from '../core/types';
import { createAnalyst, type Analyst } from '../engine/analyst';
import type { EngineClient } from '../engine/engineClient';
import { explainMove } from '../explain/explain';
import type { Explanation } from '../explain/types';
import { displayName, type OpeningBook } from '../openings/book';
import type { Opening, OpeningTrap } from '../openings/types';
import { loadSettings } from '../settings';
import { h } from './dom';
import { createExplainPanel } from './explainPanel';
import { button, moveLabel, onClick, playLine, startsWith, type Ply } from './openingsCommon';
import type { Go } from './router';

export interface LearnBoardOptions {
  go: Go;
  book: OpeningBook;
  opening: Opening;
  /** Zugfolge zum Durchgehen (UCI ab Grundstellung). */
  base: string[];
  side: Orientation;
  sheetRoot: HTMLElement;
  createEngine: () => EngineClient;
}

export interface LearnBoard {
  el: HTMLElement;
  /** Brett ist sichtbar: ab jetzt rechnen. */
  activate(): void;
  showTrap(trap: OpeningTrap, line: string[]): void;
  flip(): void;
  destroy(): void;
}

/** Zug für Zug durch eine Eröffnung: Brett, Erklärung, Buchzüge zum Verzweigen. */
export function createLearnBoard(opts: LearnBoardOptions): LearnBoard {
  const { go, book, opening } = opts;
  const settings = loadSettings();
  const sideName = opts.side === 'white' ? 'Weiß' : 'Schwarz';
  let orientation = opts.side;
  let base = opts.base;
  let trap: OpeningTrap | null = null;
  let plies: Ply[] = playLine(base);
  let at = 0; // Anzahl gespielter Halbzüge
  let engine: EngineClient | null = null;
  let analyst: Analyst | null = null;
  let failed = false;
  let active = false;
  let destroyed = false;
  let explained = false;

  const current = h('div', { class: 'op-current', 'aria-live': 'polite' });
  const holder = h('div', { class: 'board-holder' });
  const panel = createExplainPanel({
    sheetRoot: opts.sheetRoot,
    onPlay: (uci, kind) => playFrom(kind === 'better' ? Math.max(0, at - 1) : at, uci),
  });
  const moves = h('div', { class: 'moves' });
  const toBase = onClick(button('to-base', 'Zur Hauptlinie'), backToBase);
  const nav = (action: string, sign: string, label: string, target: () => number) =>
    onClick(button(action, sign, 'btn', { 'aria-label': label }), () => goTo(target()));
  const start = nav('start', '⏮', 'Zum Anfang', () => 0);
  const back = nav('back', '◀', 'Zurück', () => at - 1);
  const forward = nav('forward', '▶', 'Vor', () => at + 1);
  const end = nav('end', '⏭', 'Zum Ende', () => plies.length);
  const chips = h('div', { class: 'op-chips' });
  const note = h('div', { class: 'op-note' });
  const play = onClick(button('play', 'Gegen die KI'), () => go('play', { moves: at > 0 ? history() : opening.moves }));
  const el = h('div', { class: 'op-learn' },
    current, holder, panel.el,
    h('div', { class: 'moves-row' }, moves, toBase),
    h('div', { class: 'nav' }, start, back, forward, end,
      onClick(button('what-if', 'Was wenn …?'), () => go('analysis', { moves: history() }))),
    chips, note,
    h('div', { class: 'op-actions' },
      onClick(button('practice', `Üben mit ${sideName}`), () => go('opening-practice', { id: opening.id, side: opts.side })),
      play));
  const board = createBoard(holder, {
    orientation, showLabels: settings.showLabels, placement: placementFromFen(START_FEN),
  });

  const history = (n = at): string[] => plies.slice(0, n).map((p) => p.uci);
  const fen = (): string => (at > 0 ? plies[at - 1].after : START_FEN);

  function goTo(n: number): void {
    const next = Math.min(plies.length, Math.max(0, n));
    if (next === at) return;
    at = next;
    update();
  }

  /** Spielt `uci` nach `n` Halbzügen; weicht der Zug ab, ersetzt er den Rest der Linie. */
  function playFrom(n: number, uci: string): void {
    if (destroyed) return;
    if (plies[n]?.uci !== uci) {
      const next = playLine([...history(n), uci]);
      if (next.length !== n + 1) return; // Zug hier nicht möglich
      plies = next;
    }
    at = n + 1;
    update();
  }

  function backToBase(): void {
    const line = history();
    let n = 0;
    while (n < line.length && line[n] === base[n]) n += 1;
    plies = playLine(base);
    at = n;
    update();
  }

  /** Name für Theoriezüge: Buchzug oder Zug der Hauptzugfolge; null in Fallen und Abweichungen. */
  function theoryName(line: string[]): string | null {
    if (!isTheoryMove(book, line) && !startsWith(opts.base, line)) return null;
    return displayName(book.nameOf(line) ?? opening);
  }

  function setPending(): void {
    const p = plies[at - 1];
    if (!p) {
      panel.setMessage('Grundstellung. Tippe auf ▶ für den ersten Zug oder wähle unten einen Buchzug.');
      return;
    }
    const kind = theoryName(history()) ? 'Theoriezug. ' : '';
    panel.setMessage(`${toDisplaySan(p.san)}: ${kind}${failed
      ? 'KI nicht verfügbar, darum gibt es hier keine Begründung.' : 'Erklärung wird berechnet …'}`);
  }

  function engineFailed(): void {
    if (destroyed || failed) return;
    failed = true;
    analyst = null;
    try { engine?.dispose(); } catch { /* schon weg */ }
    engine = null;
    if (active && !explained) setPending();
  }

  function analyse(): void {
    const a = analyst;
    const p = plies[at - 1];
    if (!a || !active || destroyed) return;
    if (!p) { prefetch(a, null); return; }
    const line = history();
    const prevPly = plies[at - 2];
    const stale = () => destroyed || plies[at - 1] !== p;
    a.focus(p.over ? [p.before] : [p.after, p.before], (res, done) => {
      if (!done || stale()) return;
      const before = a.cached(p.before, res.depth);
      const after = p.over ? null : a.cached(p.after, res.depth);
      if (!before || (!after && !p.over)) return; // erst wenn beide gleich tief sind
      let e: Explanation | null = null;
      try {
        e = explainMove({
          fen: p.before, uci: p.uci, before, after,
          prev: prevPly ? { uci: prevPly.uci, captured: prevPly.captured } : null,
          history: line.slice(0, -1), level: settings.explainLevel, theory: theoryName(line),
        });
      } catch (err) { console.error(err); } // kein Grund, die Engine zu beenden
      if (!e) return;
      explained = true;
      panel.setExplanation(toDisplaySan(p.san), e);
      board.setArrows(e.threat ? [{ ...e.threat, kind: 'threat' }] : []);
    }).then((finished) => {
      if (!finished || stale()) return;
      if (!explained) {
        panel.setMessage(`${toDisplaySan(p.san)}: ${theoryName(line) ? 'Theoriezug. ' : ''}Dazu gibt es keine Erklärung.`);
      }
      prefetch(a, p);
    }).catch((err) => { console.error(err); engineFailed(); });
  }

  /** Den nächsten Zug der Linie schon vorausrechnen, damit ▶ sofort eine Erklärung zeigt. */
  function prefetch(a: Analyst, from: Ply | null): void {
    const next = plies[at];
    if (!next || next.over || plies[at - 1] !== (from ?? undefined)) return;
    a.focus(from ? [next.after] : [next.after, next.before], () => {}).catch((err) => { console.error(err); engineFailed(); });
  }

  function renderMoves(): void {
    let cur: HTMLElement | null = null;
    moves.replaceChildren(...plies.map((p, i) => {
      const isCur = i === at - 1;
      const b = h('button', { class: isCur ? 'mv current' : 'mv', type: 'button', 'aria-current': isCur ? 'true' : undefined }, moveLabel(p));
      if (isCur) cur = b;
      return onClick(b, () => goTo(i + 1));
    }));
    if (cur) (cur as HTMLElement).scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    else moves.scrollLeft = 0;
  }

  function renderChips(): void {
    const line = history();
    const here = book.nameOf(line);
    const items = plies[at - 1]?.over ? [] : book.continuations(line).flatMap(({ uci, count }) => {
      const san = uciToSan(fen(), uci);
      if (!san) return [];
      const next = book.nameOf([...line, uci]);
      const sub = next && next.name !== here?.name
        ? displayName(next)
        : `${count} ${count === 1 ? 'Variante' : 'Varianten'}`;
      return [onClick(h('button', { class: 'op-chip', type: 'button' }, h('strong', {}, toDisplaySan(san)), h('span', {}, sub)),
        () => playFrom(at, uci))];
    });
    chips.replaceChildren(...(items.length > 0
      ? [h('span', { class: 'ctx-label' }, 'Im Buch:'), ...items]
      : [h('span', { class: 'ctx-label' }, plies[at - 1]?.over
        ? 'Die Partie ist hier zu Ende.' : 'Hier endet das Buch. Weiter geht es mit „Was wenn …?“.')]));
    chips.scrollLeft = 0;
  }

  function update(): void {
    if (destroyed) return;
    const p = plies[at - 1];
    const named = (at > 0 ? book.nameOf(history()) : null) ?? opening;
    current.textContent = trap ? `Falle: ${trap.title}` : `${named.eco} · ${displayName(named)}`;
    note.textContent = trap?.text ?? '';
    board.setPlacement(placementFromFen(fen()));
    board.setArrows([]);
    board.clearHighlights();
    if (p) {
      board.highlight(p.uci.slice(0, 2) as Square, 'lastmove');
      board.highlight(p.uci.slice(2, 4) as Square, 'lastmove');
    }
    renderMoves();
    renderChips();
    toBase.textContent = trap ? 'Zur Falle' : 'Zur Hauptlinie';
    toBase.hidden = startsWith(base, plies.map((x) => x.uci));
    start.disabled = back.disabled = at === 0;
    forward.disabled = end.disabled = at === plies.length;
    play.disabled = p?.over ?? false;
    explained = false;
    panel.setSuggestion(null);
    setPending();
    analyse();
  }

  // Engine schon starten, während der Text gelesen wird; ohne sie bleibt alles andere bedienbar.
  try {
    engine = opts.createEngine();
    const e = engine;
    e.init().then(() => {
      if (destroyed || failed) return;
      analyst = createAnalyst(e);
      analyse();
    }).catch((err) => { console.error(err); engineFailed(); });
  } catch (err) {
    console.error(err);
    engineFailed();
  }

  function setLine(nextBase: string[], nextTrap: OpeningTrap | null): void {
    base = nextBase;
    trap = nextTrap;
    plies = playLine(base);
    at = 0;
  }

  return {
    el,
    activate() {
      active = true;
      if (trap) setLine(opts.base, null); // „Zug für Zug ansehen“ meint die Eröffnung, nicht die letzte Falle
      update();
    },
    showTrap(t, line) {
      active = true;
      setLine(line, t);
      update();
    },
    flip() {
      orientation = orientation === 'white' ? 'black' : 'white';
      board.setOrientation(orientation);
    },
    destroy() {
      destroyed = true;
      try { engine?.dispose(); } catch { /* schon weg */ }
      engine = null;
      analyst = null;
      panel.destroy();
      board.destroy();
      el.remove();
    },
  };
}
