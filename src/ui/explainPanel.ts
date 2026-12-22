import type { Category, Explanation, Suggestion } from '../explain/types';
import { h } from './dom';
import './explain.css';

/** Erklärfeld unter dem Brett (kurz) mit „Mehr“-Blatt (ausführlich). Wird in Analyse, KI-Partie und Eröffnungen benutzt. */
export interface ExplainPanel {
  el: HTMLElement;
  /** Neutraler Text, z. B. „KI rechnet …“. Ersetzt die Erklärung, lässt den Vorschlag stehen. */
  setMessage(text: string): void;
  /**
   * Bewertung und Begründung des letzten Zuges; `move` ist die Anzeige, z. B. „SF3“. Lässt den Vorschlag stehen.
   * `replyTitle`: Überschrift der Widerlegung (Standard: „Was der Gegner jetzt spielen kann“).
   */
  setExplanation(move: string, e: Explanation, opts?: { replyTitle?: string }): void;
  /** Begründete beste Antwort; null blendet sie aus. */
  setSuggestion(s: Suggestion | null): void;
  destroy(): void;
}

export interface ExplainPanelOptions {
  /** Hier wird das ausführliche Blatt eingehängt (Bildschirm-Wurzel). */
  sheetRoot: HTMLElement;
  /** Tipp auf „Besser: …“ bzw. „Beste Antwort: …“; fehlt er, sind sie nur Text. */
  onPlay?: (uci: string, kind: 'better' | 'suggestion') => void;
  /** Zusatzzeile im Feld unter dem Text (z. B. Spielende); leer = unsichtbar. */
  note?: HTMLElement;
  /** Zusätzlicher Abschnitt am Ende des Blatts (z. B. KI-Linien); `[data-close-sheet]` darin schließt das Blatt. */
  extra?: HTMLElement;
}

/** Zeichen zur Farbe: Die Farbe ist nie das einzige Signal. */
const MARK: Record<Category, string> = { best: '★', good: '✓', inaccuracy: '?!', mistake: '?', blunder: '??' };
/** So viel Höhe bekommt das Blatt mindestens, auch wenn es dann das Brett teilweise verdeckt. */
const MIN_SHEET = 0.55;
const REPLY_TITLE = 'Was der Gegner jetzt spielen kann';
let nextId = 1;

function badge(e: Explanation): HTMLElement {
  return h('span', { class: `explain-badge ${e.verdict.category}` },
    h('span', { class: 'explain-mark', 'aria-hidden': 'true' }, MARK[e.verdict.category]),
    h('span', { class: 'explain-title' }, e.title));
}

const paragraphs = (texts: string[]) => texts.map((t) => h('p', {}, t));

export function createExplainPanel(opts: ExplainPanelOptions): ExplainPanel {
  const { sheetRoot, onPlay, note, extra } = opts;
  let shown: { move: string; e: Explanation; replyTitle: string } | null = null;
  let message = '';
  let suggestion: Suggestion | null = null;
  let headKey = '';
  let suggestionKey = '';
  let sheetKey = '';
  let closeSheet: (() => void) | null = null;

  const head = h('div', { class: 'explain-head' });
  const text = h('p', { class: 'explain-text', 'data-testid': 'explain-text' });
  const status = h('div', { role: 'status' }, head, text);
  const reply = h('div', { class: 'explain-reply' });
  const body = h('div', { class: 'explain-body' }, status, ...(note ? [note] : []), reply);
  const more = h('button', {
    class: 'btn explain-more', type: 'button', 'data-action': 'explain-more',
    'aria-haspopup': 'dialog', 'aria-expanded': 'false',
  }, 'Mehr');
  const el = h('section', { class: 'explain', 'aria-label': 'Erklärung', tabindex: '-1' }, body, more);

  const titleId = `explain-sheet-title-${nextId++}`;
  const sheetTitle = h('h2', { id: titleId });
  const closeBtn = h('button', { class: 'btn', type: 'button', 'data-action': 'explain-close' }, 'Schließen');
  const content = h('div');
  const sheetBody = h('div', { class: 'explain-sheet-body' }, content, ...(extra ? [extra] : []));
  const sheet = h('div', { class: 'explain-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId },
    h('div', { class: 'explain-sheet-head' }, sheetTitle, closeBtn), sheetBody);
  const overlay = h('div', { class: 'explain-overlay' }, sheet);

  function playButton(uci: string, label: string, kind: 'better' | 'suggestion'): HTMLButtonElement {
    const b = h('button', { class: 'explain-play', type: 'button', 'data-action': `play-${kind}` }, label);
    b.addEventListener('click', () => { closeSheet?.(); onPlay?.(uci, kind); });
    return b;
  }
  /** Zug mit Begründung; mit `onPlay` zusätzlich als Knopf zum Ausprobieren. */
  function moveSection(title: string, m: Suggestion, kind: 'better' | 'suggestion'): HTMLElement {
    const move = onPlay
      ? playButton(m.uci, `${m.display} ausprobieren`, kind)
      : h('p', { class: 'explain-move' }, m.display);
    return h('section', {}, h('h3', {}, title), move, ...paragraphs(m.why));
  }

  function renderSheet(): void {
    const key = JSON.stringify([shown, message, suggestion]);
    if (key === sheetKey) return;
    sheetKey = key;
    const hadFocus = content.contains(document.activeElement);
    const scroll = sheetBody.scrollTop;
    const parts: HTMLElement[] = [];
    if (shown) {
      const { e, move, replyTitle } = shown;
      sheetTitle.replaceChildren(h('span', {}, move), ' ', badge(e));
      parts.push(h('section', {}, h('h3', {}, 'Warum'), ...paragraphs(e.why.length > 0 ? e.why : [e.short])));
      if (e.refutation?.length) {
        parts.push(h('section', {}, h('h3', {}, replyTitle),
          h('ol', {}, ...e.refutation.map((t) => h('li', {}, t)))));
      }
      if (e.better) parts.push(moveSection('Besser wäre', e.better, 'better'));
    } else {
      sheetTitle.replaceChildren('Mehr zur Stellung');
      if (message) parts.push(...paragraphs([message]));
    }
    if (suggestion) parts.push(moveSection('Beste Antwort', suggestion, 'suggestion'));
    if (shown?.e.glossary.length) {
      parts.push(h('section', {}, h('h3', {}, 'Begriffe'),
        h('dl', {}, ...shown.e.glossary.flatMap((g) => [h('dt', {}, g.title), h('dd', {}, g.text)]))));
    }
    content.replaceChildren(...parts);
    sheetBody.scrollTop = scroll;
    if (hadFocus) closeBtn.focus({ preventScroll: true });
  }

  function openSheet(): void {
    if (closeSheet) return;
    renderSheet();
    // Das Blatt reicht möglichst nur bis zur Oberkante des Feldes, damit das Brett sichtbar bleibt.
    const free = window.innerHeight - el.getBoundingClientRect().top;
    sheet.style.maxHeight = `${Math.round(Math.max(free, window.innerHeight * MIN_SHEET))}px`;
    const onKey = (ev: KeyboardEvent): void => {
      if (ev.key === 'Escape') { ev.preventDefault(); closeSheet?.(); return; }
      if (ev.key !== 'Tab') return;
      const items = [...sheet.querySelectorAll<HTMLElement>('button:not(:disabled)')];
      const at = items.indexOf(document.activeElement as HTMLElement);
      const edge = ev.shiftKey ? 0 : items.length - 1;
      if (at !== -1 && at !== edge) return;
      ev.preventDefault();
      items[ev.shiftKey ? items.length - 1 : 0].focus();
    };
    closeSheet = () => {
      closeSheet = null;
      document.removeEventListener('keydown', onKey);
      overlay.remove();
      more.setAttribute('aria-expanded', 'false');
      (more.disabled ? el : more).focus({ preventScroll: true });
    };
    document.addEventListener('keydown', onKey);
    sheetRoot.append(overlay);
    sheetBody.scrollTop = 0;
    more.setAttribute('aria-expanded', 'true');
    closeBtn.focus({ preventScroll: true });
  }

  function render(): void {
    // Nur bei echter Änderung neu zeichnen: Vorleser und Scrollstand bleiben ruhig.
    const key = JSON.stringify([shown, message]);
    if (key !== headKey) {
      headKey = key;
      head.replaceChildren(...(shown ? [badge(shown.e), h('strong', { class: 'explain-move' }, shown.move)] : []));
      text.textContent = shown ? shown.e.short : message;
      body.scrollTop = 0;
    }
    const sKey = JSON.stringify(suggestion);
    if (sKey !== suggestionKey) {
      suggestionKey = sKey;
      if (!suggestion) reply.replaceChildren();
      else {
        const label = `Beste Antwort: ${suggestion.display}${suggestion.why[0] ? ` – ${suggestion.why[0]}` : ''}`;
        const line = onPlay ? playButton(suggestion.uci, label, 'suggestion') : h('p', {}, label);
        line.setAttribute('data-testid', 'best-reply');
        reply.replaceChildren(line);
      }
    }
    more.disabled = !shown && !suggestion && !extra;
    if (closeSheet) renderSheet();
  }

  more.addEventListener('click', openSheet);
  closeBtn.addEventListener('click', () => closeSheet?.());
  overlay.addEventListener('click', (ev) => {
    const t = ev.target as Element;
    if (t === overlay || t.closest('[data-close-sheet]')) closeSheet?.();
  });
  render();

  return {
    el,
    setMessage(t) { message = t; shown = null; render(); },
    setExplanation(move, e, o = {}) {
      message = '';
      shown = { move, e, replyTitle: o.replyTitle ?? REPLY_TITLE };
      render();
    },
    setSuggestion(s) { suggestion = s; render(); },
    destroy() { closeSheet?.(); el.remove(); },
  };
}
