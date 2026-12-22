import type { Explanation, Suggestion } from '../explain/types';
import { h } from './dom';

/** Erklärfeld unter dem Brett (kurz) mit „Mehr“-Blatt (ausführlich). Wird in Analyse, KI-Partie und Eröffnungen benutzt. */
export interface ExplainPanel {
  el: HTMLElement;
  /** Neutraler Text, z. B. „KI rechnet …“. */
  setMessage(text: string): void;
  /** Bewertung und Begründung des letzten Zuges; `move` ist die Anzeige, z. B. „SF3“. */
  setExplanation(move: string, e: Explanation): void;
  /** Begründete beste Antwort; null blendet sie aus. */
  setSuggestion(s: Suggestion | null): void;
  destroy(): void;
}

export interface ExplainPanelOptions {
  /** Hier wird das ausführliche Blatt eingehängt (Bildschirm-Wurzel). */
  sheetRoot: HTMLElement;
  /** Tipp auf „Besser: …“ bzw. „Beste Antwort: …“; fehlt er, sind sie nur Text. */
  onPlay?: (uci: string, kind: 'better' | 'suggestion') => void;
}

/** STUB */
export function createExplainPanel(_opts: ExplainPanelOptions): ExplainPanel {
  const el = h('div', { class: 'explain' });
  return {
    el,
    setMessage: (t) => { el.textContent = t; },
    setExplanation: (m, e) => { el.textContent = `${m}: ${e.title}`; },
    setSuggestion: () => {},
    destroy: () => el.remove(),
  };
}
