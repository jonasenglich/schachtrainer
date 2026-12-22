import { displayName, loadBook, type OpeningBook } from '../openings/book';
import { OPENING_TEXTS, textFor } from '../openings/texts';
import type { Opening } from '../openings/types';
import { h, topbar } from './dom';
import {
  baseLine, button, DUBIOUS, lineShare, loadError, loading, movesLabel, onClick, openingForText,
} from './openingsCommon';
import { openOpeningSheet } from './openingsSheet';
import type { Go, Screen } from './router';
import './openings.css';

const PAGE = 30;
const DEBOUNCE_MS = 180;

/** Bleibt bis zum Neuladen der App erhalten, damit man nach einer Eröffnung an derselben Stelle weitermacht. */
export const openingsSession = { query: '', limit: PAGE, scroll: 0 };

export function openingsScreen(go: Go): Screen {
  let el: HTMLElement | null = null;
  let book: OpeningBook | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let closeSheet: (() => void) | null = null;

  return {
    mount(root) {
      const input = h('input', {
        class: 'op-search', type: 'search', placeholder: 'Name, Code (B20) oder Züge (E4 C5)', 'aria-label': 'Eröffnung suchen',
        enterkeyhint: 'search', autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false',
      });
      input.value = openingsSession.query;
      const list = h('div', { class: 'op-list' });
      const screenEl = h('div', { class: 'screen openings' },
        topbar(go, 'Eröffnungen'), h('div', { class: 'op-search-row' }, input), list);
      el = screenEl;
      root.append(screenEl);

      function row(o: Opening, share?: number): HTMLElement {
        const name = h('span', { class: 'op-name' }, displayName(o));
        if (textFor(o.name)?.dubious) name.append(' ', h('span', { class: 'op-dubious' }, DUBIOUS));
        const b = h('button', { class: 'op-row', type: 'button' },
          h('span', { class: 'op-main' }, name, h('span', { class: 'op-moves' }, `${o.eco} · ${movesLabel(o)}`)));
        if (share !== undefined) {
          const pct = Math.round(share * 100);
          const bar = h('span', { class: 'op-bar', 'aria-hidden': 'true' });
          bar.style.setProperty('--share', `${pct}%`);
          b.append(h('span', { class: 'op-progress' }, `${pct} %`, h('span', { class: 'sr-only' }, ' gelernt'), bar));
        }
        b.addEventListener('click', () => {
          input.blur();
          closeSheet?.();
          closeSheet = openOpeningSheet(screenEl, go, o);
        });
        return b;
      }

      /** Haupteröffnungen einmal je Besuch berechnen, nicht bei jedem Leeren der Suche. */
      let groups: HTMLElement[] | null = null;
      function mainGroups(b: OpeningBook): HTMLElement[] {
        return ([['white', 'Mit Weiß'], ['black', 'Mit Schwarz']] as const).flatMap(([side, title]) => {
          const rows = OPENING_TEXTS.filter((t) => t.side === side).flatMap((t) => {
            const o = openingForText(b, t);
            return o ? [row(o, lineShare(baseLine(b, o), side))] : [];
          });
          return rows.length > 0 ? [h('section', { class: 'op-group' }, h('h2', {}, title), ...rows)] : [];
        });
      }

      function results(b: OpeningBook, query: string): HTMLElement[] {
        const limit = Math.max(PAGE, openingsSession.limit);
        const hits = b.search(query, limit + 1); // einer mehr verrät, ob noch etwas kommt
        if (hits.length === 0) {
          return [h('p', { class: 'op-status', role: 'status' },
            'Nichts gefunden. Suche nach einem Namen, einem Code wie B20 oder Zügen wie E4 C5.')];
        }
        const out: HTMLElement[] = hits.slice(0, limit).map((o) => row(o));
        if (hits.length > limit) {
          out.push(onClick(button('more', 'Mehr anzeigen', 'btn op-more'), () => {
            openingsSession.limit = limit + PAGE;
            render();
          }));
        }
        return out;
      }

      function render(): void {
        if (!el || !book) return;
        const query = input.value.trim();
        list.replaceChildren(...(query ? results(book, query) : (groups ??= mainGroups(book))));
      }

      function load(): void {
        list.replaceChildren(loading());
        const failed = () => { if (el) list.replaceChildren(loadError(load)); };
        loadBook().then((b) => {
          if (!el) return;
          book = b;
          render();
          if (openingsSession.scroll > 0) window.scrollTo(0, openingsSession.scroll);
        }).catch((err) => { console.error(err); failed(); });
      }

      input.addEventListener('input', () => {
        openingsSession.query = input.value;
        openingsSession.limit = PAGE;
        clearTimeout(timer);
        timer = setTimeout(render, DEBOUNCE_MS);
      });
      input.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        clearTimeout(timer);
        render();
        input.blur(); // Tastatur zu, Treffer sichtbar
      });
      load();
    },
    unmount() {
      clearTimeout(timer);
      if (book) openingsSession.scroll = window.scrollY;
      closeSheet?.();
      closeSheet = null;
      el?.remove();
      el = null;
      book = null;
    },
  };
}
