import { createBoard } from '../board/board';
import { createMoveInput } from '../board/moveInput';
import { toDisplaySan } from '../chess/notation';
import { placementFromFen } from '../core/fen';
import type { Square } from '../core/squares';
import type { Suggestion } from '../explain/types';
import type { OpeningBook } from '../openings/book';
import { resultText, type Game } from '../play/game';
import { chooseEngineMove, STRENGTHS } from '../play/strength';
import { loadSettings } from '../settings';
import { h, topbar } from './dom';
import { createExplainPanel } from './explainPanel';
import type { EngineHost } from './playEngine';
import { hintFor, lastIndex, neededFens, viewMove, type Who } from './playExplain';
import { openPromotionDialog } from './promotionDialog';
import type { Go } from './router';

/** Antwortet die KI so lange nicht, gilt sie als ausgefallen (Neustart per Knopf). */
export const THINK_LIMIT_MS = 20_000;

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

function confirmResign(root: HTMLElement, onYes: () => void): void {
  const overlay = h('div', { class: 'promotion-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Aufgeben' });
  const yes = h('button', { class: 'btn danger', type: 'button', 'data-action': 'resign-yes' }, 'Ja, aufgeben');
  const no = h('button', { class: 'btn', type: 'button', 'data-action': 'resign-no' }, 'Weiterspielen');
  yes.addEventListener('click', () => { overlay.remove(); onYes(); });
  no.addEventListener('click', () => overlay.remove());
  overlay.append(h('div', { class: 'promotion-box' }, h('p', {}, 'Willst du wirklich aufgeben?'), h('div', { class: 'controls' }, no, yes)));
  root.append(overlay);
}

export function createGameView(o: GameViewOptions): GameView {
  const { root, game, host } = o;
  const live = game.explain === 'live';
  let destroyed = false;
  /** Wächst mit jeder Stellungsänderung; ältere Rückmeldungen der KI sind damit ungültig. */
  let turn = 0;
  let watchdog: ReturnType<typeof setTimeout> | null = null;
  let shown: Who = 'own';
  let shownKey = '';
  let hintOn = false;
  let hint: Suggestion | null = null;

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
  const tipBox = h('div', { class: 'play-tip', 'data-testid': 'play-tip', 'aria-live': 'polite' });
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
    if (hintOn && !hint) hint = hintFor(game, host);
    tip.setAttribute('aria-pressed', String(hintOn));
    tipBox.hidden = !hintOn;
    if (!hintOn) {
      tipBox.replaceChildren();
      board.setArrows([]);
    } else if (hint) {
      tipBox.replaceChildren(h('strong', {}, `Tipp: ${hint.display}`),
        h('p', {}, hint.why.length > 0 ? hint.why.join(' ') : 'Diesen Zug hält die KI für den besten.'));
      board.setArrows([{ from: hint.uci.slice(0, 2) as Square, to: hint.uci.slice(2, 4) as Square, kind: 'best' }]);
    } else {
      board.setArrows([]);
      tipBox.replaceChildren(h('p', {}, host.state === 'failed' ? 'Ohne KI gibt es keinen Tipp.' : 'Die KI sucht einen guten Zug …'));
    }
  }

  function message(text: string): void {
    if (shownKey === `m:${text}`) return;
    shownKey = `m:${text}`;
    panel.setMessage(text);
  }

  function renderExplain(): void {
    const idx = { own: lastIndex(game, 'own'), ki: lastIndex(game, 'ki') };
    const thinking = !game.result && !game.playerToMove;
    tabs.hidden = !live;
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
      if (shownKey === v.key) return;
      shownKey = v.key;
      panel.setExplanation(san, v.explanation);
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
    renderHint();
    renderExplain();
  }

  /** Nach jeder Änderung an der Partie: speichern, zeichnen, KI neu beauftragen. */
  function changed(): void {
    hintOn = false;
    hint = null;
    shown = 'own';
    o.onChange();
    renderPosition();
    work();
  }

  function clearWatchdog(): void {
    if (watchdog !== null) clearTimeout(watchdog);
    watchdog = null;
  }

  /** Gibt der Engine die Aufgabe zur aktuellen Stellung; Früheres wird damit ungültig. */
  function work(): void {
    turn++;
    clearWatchdog();
    if (destroyed || host.state !== 'ready') return;
    if (!game.result && !game.playerToMove) void think();
    else analyse();
  }

  async function think(): Promise<void> {
    const mine = turn;
    const { engine, analyst } = host;
    if (!engine) return;
    const stale = () => destroyed || mine !== turn;
    watchdog = setTimeout(() => host.fail(engine), THINK_LIMIT_MS);
    try {
      // Erst das Erklären abbrechen, damit es der Antwort der KI nicht in die Quere kommt.
      await analyst?.stop().catch(() => {});
      if (stale()) return;
      const uci = await chooseEngineMove(engine, game.fen, game.strength);
      if (stale()) return;
      clearWatchdog();
      if (uci && game.play(uci)) changed();
      else host.fail(engine);
    } catch {
      host.fail(engine);
    }
  }

  function analyse(): void {
    const { engine, analyst } = host;
    if (!engine || !analyst) return;
    const mine = turn;
    const fens = neededFens(game, live, hintOn);
    if (fens.length === 0) return;
    analyst.focus(fens, (_a, done) => {
      if (destroyed || mine !== turn || !done) return;
      renderHint();
      renderExplain();
    }).then((all) => {
      if (!all || destroyed || mine !== turn) return;
      renderHint();
      renderExplain();
    }, () => host.fail(engine));
  }

  /** Bricht alles Laufende ab (Zurücknehmen, Aufgeben, Verlassen). */
  function halt(): void {
    turn++;
    clearWatchdog();
    void host.analyst?.stop().catch(() => {});
    void host.engine?.stop().catch(() => {});
  }

  undo.addEventListener('click', () => {
    if (!game.takeBack()) return;
    halt();
    changed();
  });
  tip.addEventListener('click', () => {
    if (!game.playerToMove) return;
    hintOn = !hintOn;
    if (!hintOn) hint = null;
    renderHint();
    if (hintOn && !hint) work();
  });
  resign.addEventListener('click', () => confirmResign(root, () => {
    if (destroyed || game.result) return;
    halt();
    game.resign();
    changed();
  }));
  retry.addEventListener('click', () => { host.start(); renderInfo(); });
  review.addEventListener('click', () => o.go('analysis', { moves: game.moves }));
  again.addEventListener('click', () => o.onAgain());
  tabOwn.addEventListener('click', () => { shown = 'own'; renderExplain(); });
  tabKi.addEventListener('click', () => { shown = 'ki'; renderExplain(); });

  renderPosition();
  work();

  return {
    engineChanged() { if (!destroyed) { renderInfo(); work(); } },
    bookLoaded() { if (!destroyed) renderExplain(); },
    destroy() {
      if (destroyed) return;
      halt();
      destroyed = true;
      panel.destroy();
      board.destroy();
      root.querySelectorAll('.promotion-overlay').forEach((x) => x.remove());
    },
  };
}
