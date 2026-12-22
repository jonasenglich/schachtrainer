import { createBoard } from '../board/board';
import { createMoveInput } from '../board/moveInput';
import { toDisplaySan } from '../chess/notation';
import { placementFromFen } from '../core/fen';
import type { Square } from '../core/squares';
import type { Explanation } from '../explain/types';
import type { OpeningBook } from '../openings/book';
import { resultText, type Game } from '../play/game';
import { STRENGTHS } from '../play/strength';
import { loadSettings } from '../settings';
import { h, topbar } from './dom';
import { createExplainPanel } from './explainPanel';
import { confirmResign } from './playDialog';
import { DEPTHS, type EngineHost } from './playEngine';
import { hintFor, lastIndex, neededFens, viewMove, type Hint, type Who } from './playExplain';
import { createThinker } from './playThink';
import { openPromotionDialog } from './promotionDialog';
import type { Go } from './router';

const FULL_DEPTH = Math.max(...DEPTHS);
/** So lange wartet der Tipp auf das genaue Ergebnis, dann reicht das schnelle. */
const HINT_PATIENCE_MS = 2_000;

export interface GameViewOptions {
  root: HTMLElement;
  go: Go;
  game: Game;
  host: EngineHost;
  getBook: () => OpeningBook | null;
  /** Nach jeder Änderung an der Partie (zum Speichern). */
  onChange: () => void;
  onAgain: () => void;
}

export interface GameView {
  engineChanged(): void;
  bookLoaded(): void;
  destroy(): void;
}

export function createGameView(o: GameViewOptions): GameView {
  const { root, game, host } = o;
  const live = game.explain === 'live';
  let destroyed = false;
  /** Wächst mit jedem neuen Auftrag an den Analyst; ältere Rückmeldungen sind damit ungültig. */
  let turn = 0;
  let shown: Who = 'own';
  let shownKey = '';
  let hintOn = false;
  let hint: Hint | null = null;
  let hintTimer: ReturnType<typeof setTimeout> | null = null;
  let threat: Explanation['threat'] = null;
  let closeDialog: (() => void) | null = null;

  const btn = (action: string, label: string, cls = 'btn') =>
    h('button', { class: cls, type: 'button', 'data-action': action }, label);
  const level = STRENGTHS.find((s) => s.id === game.strength)?.name ?? '';
  const header = topbar(o.go, 'Gegen die KI');
  header.append(h('span', { class: 'play-level' }, level));
  const statusText = h('div', { class: 'play-status-text', role: 'status', 'data-testid': 'play-status' });
  const retry = btn('retry-engine', 'KI neu starten');
  const holder = h('div', { class: 'board-holder' });
  const undo = btn('undo', 'Zurücknehmen');
  const tip = btn('hint', 'Tipp');
  const resign = btn('resign', 'Aufgeben');
  const review = btn('review', 'Partie durchgehen', 'btn primary');
  const again = btn('again', 'Nochmal');
  const tabOwn = btn('show-own', '');
  const tabKi = btn('show-ki', '');
  const tabs = h('div', { class: 'play-tabs' }, tabOwn, tabKi);
  const tipText = h('div', { class: 'play-tip-text', 'aria-live': 'polite' });
  const tipClose = btn('hint-close', 'Schließen');
  const tipBox = h('div', { class: live ? 'play-tip with-tabs' : 'play-tip', 'data-testid': 'play-tip' }, tipText, tipClose);
  const moves = h('div', { class: 'moves play-moves', 'data-testid': 'play-moves' });
  const panel = createExplainPanel({ sheetRoot: root });
  root.append(header, h('div', { class: 'play-status' }, statusText, retry), holder,
    h('div', { class: 'play-actions' }, undo, tip, resign, review, again),
    tipBox, tabs, panel.el, h('div', { class: 'moves-row' }, moves));

  const board = createBoard(holder, {
    orientation: game.color === 'w' ? 'white' : 'black',
    showLabels: loadSettings().showLabels,
    placement: placementFromFen(game.fen),
    onSquareTap: (sq) => { if (game.playerToMove) input.onTap(sq); },
    onDragMove: (from, to) => { if (game.playerToMove) input.onDrag(from, to); },
    canDrag: (sq) => game.playerToMove && input.canDrag(sq),
  });
  const input = createMoveInput({
    board,
    getFen: () => game.fen,
    onMove: (uci) => { if (!destroyed && game.playerToMove && game.play(uci)) changed(); },
    choosePromotion: (color) => openPromotionDialog(root, color),
  });

  function renderStatus(): void {
    const r = game.result;
    const failed = host.state === 'failed';
    retry.hidden = !failed || r !== null;
    if (r) {
      const t = resultText(r, game.color);
      statusText.replaceChildren(h('strong', {}, t.title), h('span', {}, t.detail));
      return;
    }
    const check = game.inCheck ? 'Schach! ' : '';
    const text = failed ? 'Die KI ist ausgefallen. Deine Partie ist gespeichert.'
      : game.playerToMove ? `${check}Du bist am Zug (${game.color === 'w' ? 'Weiß' : 'Schwarz'}).`
        : host.state === 'starting' ? 'Die KI startet …' : `${check}Die KI denkt nach …`;
    statusText.replaceChildren(h('strong', {}, text));
  }

  function renderHint(): void {
    if (hintOn && hint?.depth !== FULL_DEPTH) {
      hint = hintFor(game, host, hintTimer === null ? DEPTHS[0] : FULL_DEPTH) ?? hint;
    }
    tip.setAttribute('aria-pressed', String(hintOn));
    // Der Tipp nimmt den Platz der Erklärung ein, damit darunter nichts wegrutscht.
    tipBox.hidden = !hintOn;
    tabs.hidden = hintOn || !live;
    panel.el.hidden = hintOn;
    if (!hintOn) tipText.replaceChildren();
    else if (hint) {
      const { display, why } = hint.suggestion;
      tipText.replaceChildren(h('strong', {}, `Tipp: ${display}`),
        h('p', {}, why.length > 0 ? why.join(' ') : 'Diesen Zug hält die KI für den besten.'));
    } else {
      tipText.replaceChildren(h('p', {}, host.state === 'failed' ? 'Ohne KI gibt es keinen Tipp.' : 'Die KI sucht einen guten Zug …'));
    }
  }

  function setHint(on: boolean): void {
    hintOn = on;
    hint = null;
    if (hintTimer !== null) clearTimeout(hintTimer);
    hintTimer = on ? setTimeout(() => { hintTimer = null; refresh(); }, HINT_PATIENCE_MS) : null;
  }

  function renderArrows(): void {
    if (hintOn) {
      const uci = hint?.suggestion.uci;
      board.setArrows(uci ? [{ from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square, kind: 'best' }] : []);
    } else {
      board.setArrows(threat ? [{ ...threat, kind: 'threat' }] : []);
    }
  }

  /** Alles, was von Ergebnissen des Analysts abhängt. */
  function refresh(): void {
    renderHint();
    renderExplain();
    renderArrows();
  }

  function message(text: string): void {
    if (shownKey === `m:${text}`) return;
    shownKey = `m:${text}`;
    panel.setMessage(text);
  }

  function renderExplain(): void {
    const idx = { own: lastIndex(game, 'own'), ki: lastIndex(game, 'ki') };
    const thinking = !game.result && !game.playerToMove;
    threat = null;
    for (const [who, tab, label] of [['own', tabOwn, 'Dein Zug'], ['ki', tabKi, 'KI']] as const) {
      const i = idx[who];
      tab.textContent = i === null ? label : `${label}: ${toDisplaySan(game.plies[i].san)}`;
      tab.disabled = i === null || thinking;
    }
    const who: Who = idx[shown] === null ? (shown === 'own' ? 'ki' : 'own') : shown;
    const index = idx[who];
    tabOwn.setAttribute('aria-pressed', String(!thinking && index !== null && who === 'own'));
    tabKi.setAttribute('aria-pressed', String(!thinking && index !== null && who === 'ki'));

    if (!live) {
      message(game.result ? 'Geh die Partie jetzt Zug für Zug mit Erklärungen durch.' : 'Erklärungen gibt es nach der Partie.');
      return;
    }
    if (index === null) { message('Nach deinem Zug steht hier, warum er gut oder schlecht war.'); return; }
    if (thinking) { message('Die Erklärung kommt, sobald die KI gezogen hat.'); return; }
    const san = toDisplaySan(game.plies[index].san);
    const v = viewMove(game, index, host, o.getBook());
    if (v.kind === 'done') {
      // Der Pfeil gilt der Stellung direkt nach dem Zug; steht die nicht mehr auf dem Brett, passt er nicht.
      if (index === game.plies.length - 1 && !game.result) threat = v.explanation.threat ?? null;
      if (shownKey === v.key) return;
      shownKey = v.key;
      panel.setExplanation(san, v.explanation, { replyTitle: who === 'ki' ? 'Was du jetzt spielen kannst' : 'Was die KI darauf spielen kann' });
    } else if (v.kind === 'text') {
      message(v.text);
    } else {
      message(host.state === 'failed' ? 'Ohne KI gibt es keine Erklärung.' : `${san} wird geprüft …`);
    }
  }

  function renderMoves(): void {
    moves.replaceChildren(...game.plies.map((p, i) =>
      h('span', { class: i === game.plies.length - 1 ? 'play-mv current' : 'play-mv' },
        i % 2 === 0 ? `${i / 2 + 1}. ${toDisplaySan(p.san)}` : toDisplaySan(p.san))));
    moves.scrollLeft = moves.scrollWidth;
  }

  function renderPosition(): void {
    input.clear();
    board.setPlacement(placementFromFen(game.fen));
    board.clearHighlights('lastmove');
    for (const p of game.plies.slice(-2)) {
      board.highlight(p.uci.slice(0, 2) as Square, 'lastmove');
      board.highlight(p.uci.slice(2, 4) as Square, 'lastmove');
    }
    renderMoves();
    renderInfo();
  }

  function renderInfo(): void {
    const over = game.result !== null;
    undo.disabled = !game.canTakeBack;
    tip.disabled = !game.playerToMove || host.state === 'failed';
    tip.hidden = resign.hidden = over;
    review.hidden = again.hidden = !over;
    review.disabled = game.plies.length === 0;
    renderStatus();
    refresh();
  }

  /** Nach jeder Änderung an der Partie: speichern, zeichnen, KI neu beauftragen. */
  function changed(): void {
    setHint(false);
    shown = 'own';
    o.onChange();
    renderPosition();
    work();
  }

  const thinker = createThinker(game, host, (uci) => {
    if (uci && game.play(uci)) changed();
    else if (host.engine) host.fail(host.engine);
  });

  /** Gibt der Engine die Aufgabe zur aktuellen Stellung; Früheres wird damit ungültig. */
  function work(): void {
    turn++;
    thinker.cancel();
    if (destroyed || host.state !== 'ready') return;
    if (!game.result && !game.playerToMove) thinker.start();
    else analyse();
  }

  function analyse(): void {
    const { engine, analyst } = host;
    if (!engine || !analyst) return;
    const mine = turn;
    const forHint = hintOn && hint?.depth !== FULL_DEPTH;
    const fens = neededFens(game, live, forHint);
    if (fens.length === 0) return;
    analyst.focus(fens, (_a, done) => {
      if (!destroyed && mine === turn && done) refresh();
    }).then((all) => {
      if (!all || destroyed || mine !== turn) return;
      refresh();
      // Der Tipp steht: jetzt die zurückgestellten Erklärungen.
      if (forHint && hint?.depth === FULL_DEPTH) work();
    }, () => host.fail(engine));
  }

  /** Bricht alles Laufende ab (Zurücknehmen, Aufgeben, Verlassen). */
  function halt(): void {
    turn++;
    thinker.cancel();
    void host.analyst?.stop().catch(() => {});
    void host.engine?.stop().catch(() => {});
  }

  undo.addEventListener('click', () => {
    if (!game.takeBack()) return;
    halt();
    changed();
  });
  const switchHint = (on: boolean): void => {
    if (!game.playerToMove) return;
    setHint(on);
    refresh();
    work();
  };
  tip.addEventListener('click', () => switchHint(!hintOn));
  tipClose.addEventListener('click', () => { switchHint(false); tip.focus({ preventScroll: true }); });
  resign.addEventListener('click', () => {
    closeDialog = confirmResign(root, resign, () => {
      if (destroyed || game.result) return;
      halt();
      game.resign();
      changed();
      review.focus({ preventScroll: true });
    }) ?? closeDialog;
  });
  retry.addEventListener('click', () => { host.start(); renderInfo(); });
  review.addEventListener('click', () => o.go('analysis', {
    moves: game.moves, orientation: game.color === 'w' ? 'white' : 'black', startAt: 'start',
  }));
  again.addEventListener('click', () => o.onAgain());
  tabOwn.addEventListener('click', () => { shown = 'own'; refresh(); });
  tabKi.addEventListener('click', () => { shown = 'ki'; refresh(); });

  renderPosition();
  work();

  return {
    engineChanged() { if (!destroyed) { renderInfo(); work(); } },
    bookLoaded() { if (!destroyed) refresh(); },
    destroy() {
      if (destroyed) return;
      halt();
      setHint(false);
      destroyed = true;
      closeDialog?.();
      panel.destroy();
      board.destroy();
      root.querySelectorAll('.promotion-overlay').forEach((x) => x.remove());
    },
  };
}
