import { createBrowserEngine } from '../engine/browserEngine';
import type { EngineClient } from '../engine/engineClient';
import { displayName, loadBook, type OpeningBook } from '../openings/book';
import { textFor } from '../openings/texts';
import type { Opening, OpeningTrap } from '../openings/types';
import { h } from './dom';
import { baseLine, button, loadError, loading, onClick, sideOf, toTop } from './openingsCommon';
import { createLearnBoard, type LearnBoard } from './openingsLearnBoard';
import { renderOpeningText } from './openingsText';
import type { Go, Screen } from './router';
import './openings.css';

export function openingLearnScreen(
  go: Go, params: { id: string }, createEngine: () => EngineClient = createBrowserEngine,
): Screen {
  let el: HTMLElement | null = null;
  let learn: LearnBoard | null = null;

  return {
    mount(root) {
      const title = h('span', { class: 'topbar-title' }, 'Eröffnung lernen');
      const tools = h('span', { class: 'op-tools' });
      const header = h('header', { class: 'topbar' },
        onClick(button('to-list', '‹ Eröffnungen', 'back'), () => go('openings')), title, tools);
      const body = h('div', { class: 'op-body' });
      el = h('div', { class: 'screen learn' }, header, body);
      root.append(el);
      const screenEl = el;
      toTop();

      function show(book: OpeningBook, o: Opening): void {
        const text = textFor(o.name);
        const side = sideOf(o);
        const sideName = side === 'white' ? 'Weiß' : 'Schwarz';
        const board = createLearnBoard({
          go, book, opening: o, base: baseLine(book, o), side, sheetRoot: screenEl, createEngine,
        });
        learn = board;

        const showBoard = (trap?: OpeningTrap, line?: string[]) => {
          tools.replaceChildren(
            ...(text ? [onClick(button('to-text', 'Text'), showText)] : []),
            onClick(button('flip', 'Drehen'), () => board.flip()));
          title.hidden = true; // der Name steht über dem Brett
          body.replaceChildren(board.el);
          if (trap && line) board.showTrap(trap, line);
          else board.activate();
          toTop();
        };
        const showText = () => {
          if (!text) return;
          tools.replaceChildren();
          title.hidden = false;
          body.replaceChildren(
            h('h1', { class: 'op-title' }, displayName(o)),
            onClick(button('to-board', 'Zug für Zug ansehen', 'btn primary op-wide'), () => showBoard()),
            renderOpeningText(o, text, showBoard),
            h('div', { class: 'op-actions' },
              onClick(button('practice', `Üben mit ${sideName}`), () => go('opening-practice', { id: o.id, side })),
              onClick(button('play', 'Gegen die KI'), () => go('play', { moves: o.moves }))));
          toTop();
        };
        if (text) showText();
        else showBoard();
      }

      function load(): void {
        body.replaceChildren(loading());
        loadBook().then((book) => {
          if (!el) return;
          const o = params?.id ? book.byId(params.id) : null;
          if (o) { show(book, o); return; }
          body.replaceChildren(h('div', { class: 'op-status', role: 'alert' },
            h('p', {}, 'Diese Eröffnung wurde nicht gefunden. Wähle sie bitte neu aus der Liste.')));
        }).catch((err) => {
          console.error(err);
          if (el) body.replaceChildren(loadError(load));
        });
      }
      load();
    },
    unmount() {
      learn?.destroy();
      learn = null;
      el?.remove();
      el = null;
    },
  };
}
