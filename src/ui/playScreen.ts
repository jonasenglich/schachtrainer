import './play.css';
import { createBrowserEngine } from '../engine/browserEngine';
import type { EngineClient } from '../engine/engineClient';
import { loadBook, type OpeningBook } from '../openings/book';
import { Game, legalPrefix } from '../play/game';
import { h, topbar } from './dom';
import { createEngineHost } from './playEngine';
import { createGameView, type GameView } from './playGame';
import { renderSetup } from './playSetup';
import { loadGame, loadPrefs, saveGame, savePrefs } from './playStore';
import type { Go, Screen } from './router';

/** Gegen die KI spielen: erst die Auswahl, dann die Partie. */
export function playScreen(
  go: Go, params?: { moves?: string[] }, createEngine: () => EngineClient = createBrowserEngine,
): Screen {
  let el: HTMLElement | null = null;
  let view: GameView | null = null;
  let book: OpeningBook | null = null;
  let unmounted = false;
  const opening = legalPrefix(params?.moves);
  const host = createEngineHost(createEngine, () => view?.engineChanged());

  function closeView(): void {
    view?.destroy();
    view = null;
  }

  function showSetup(): void {
    if (!el) return;
    closeView();
    el.dataset.phase = 'setup';
    el.replaceChildren(topbar(go, 'Gegen die KI'), renderSetup({
      prefs: loadPrefs(),
      saved: loadGame(),
      opening,
      onResume: showGame,
      onStart: (p) => {
        savePrefs(p);
        const color = p.color === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : p.color;
        const game = new Game({ color, strength: p.strength, explain: p.explain, opening });
        saveGame(game);
        showGame(game);
      },
    }));
    el.scrollIntoView?.({ block: 'start' });
  }

  function showGame(game: Game): void {
    if (!el) return;
    closeView();
    el.dataset.phase = 'game';
    el.replaceChildren();
    view = createGameView({
      root: el, go, game, host, getBook: () => book, onChange: () => saveGame(game), onAgain: showSetup,
    });
    el.scrollIntoView?.({ block: 'start' });
  }

  return {
    mount(root) {
      el = h('div', { class: 'screen play' });
      root.append(el);
      showSetup();
      host.start();
      // Ohne Eröffnungsbuch geht alles weiter, nur ohne Theorie-Hinweis.
      loadBook().then((b) => {
        if (unmounted) return;
        book = b;
        view?.bookLoaded();
      }, () => {});
    },
    unmount() {
      unmounted = true;
      closeView();
      host.dispose();
      el?.remove();
      el = null;
    },
  };
}
