import type { EvalView } from './analysisParts';
import { h, topbar } from './dom';
import type { Go } from './router';

const btn = (action: string, label: string, extra: Record<string, string> = {}) =>
  h('button', { class: 'btn', type: 'button', 'data-action': action, ...extra }, label);

/** Baut die Bedienelemente des Analysebildschirms; das Verhalten steht in analysisScreen.ts. */
export function createAnalysisView(go: Go) {
  // Kopfzeile mit Drehen und Menü
  const header = topbar(go, 'Analyse');
  const flip = btn('flip', 'Drehen');
  const more = btn('more', '⋯', { 'aria-label': 'Weitere Aktionen', 'aria-haspopup': 'menu', 'aria-expanded': 'false' });
  const newStart = btn('new-start', 'Neue Stellung (Grundstellung)', { role: 'menuitem' });
  const enterFen = btn('enter-fen', 'Stellung eingeben (FEN)', { role: 'menuitem' });
  const menu = h('div', { class: 'menu', role: 'menu', hidden: '' }, newStart, enterFen);
  header.append(h('span', { class: 'spacer' }), flip, more, menu);

  const evalView: EvalView = {
    bar: h('div', { class: 'evalbar', 'aria-hidden': 'true' }),
    num: h('span', { class: 'evalnum', 'data-testid': 'eval' }),
    status: h('div', { class: 'status', 'data-testid': 'status' }),
    lines: h('div', { class: 'lines' }),
  };
  /** Steht im „Mehr“-Blatt; unter dem Brett ist dafür kein Platz. */
  const engineSection = h('section', { class: 'engine-lines' }, h('h3', {}, 'KI-Linien'), evalView.status, evalView.lines);
  /** Zusatz im Erklärfeld: Spielende oder ausgefallene KI. */
  const noteText = h('p', { class: 'explain-note', role: 'status' });
  const restart = btn('restart-engine', 'KI neu starten', { hidden: '' });
  const note = h('div', {}, noteText, restart);

  const holder = h('div', { class: 'board-holder' });
  // Zugliste mit Nebenvarianten-Hinweis
  const moves = h('div', { class: 'moves' });
  const variation = h('div', { class: 'variation' });
  const toMain = btn('to-mainline', 'Zur Hauptlinie');
  const varHint = h('span', { class: 'var-hint' }, 'Nebenvariante');
  // Navigation
  const navStart = btn('start', '⏮', { 'aria-label': 'Zum Anfang' });
  const navBack = btn('back', '◀', { 'aria-label': 'Zurück' });
  const navFwd = btn('forward', '▶', { 'aria-label': 'Vor' });
  const navEnd = btn('end', '⏭', { 'aria-label': 'Zum Ende' });
  const engineMove = btn('engine-move', 'KI-Zug');
  // Eingabe und Kontextzeile (Fehler, Auswahl, „Auch möglich“)
  const input = h('input', {
    class: 'move-input', type: 'text', 'data-testid': 'move-input', placeholder: 'Zug eingeben (z. B. SG5)',
    enterkeyhint: 'go', autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false',
    'aria-label': 'Zug eingeben',
  });
  const playInput = btn('play-input', 'Ziehen');
  const context = h('div', { class: 'context', 'aria-live': 'polite' });

  const el = h('div', { class: 'screen analysis' });
  /** Setzt die Zeilen zusammen; `explainEl` ist das Erklärfeld (164 px, siehe explain.css). */
  const assemble = (explainEl: HTMLElement): void => el.append(
    header,
    h('div', { class: 'evalrow' }, evalView.bar, evalView.num),
    holder,
    explainEl,
    h('div', { class: 'moves-row' }, moves, variation),
    h('div', { class: 'nav' }, navStart, navBack, navFwd, navEnd, engineMove),
    context, // über der Eingabe, damit die iOS-Tastatur Fehler und Auswahl nicht verdeckt
    h('div', { class: 'input-row' }, input, playInput));

  // Menü auf und zu, auch durch Tipp daneben
  const closeMenu = (): void => { menu.hidden = true; more.setAttribute('aria-expanded', 'false'); };
  more.addEventListener('click', () => {
    menu.hidden = !menu.hidden;
    more.setAttribute('aria-expanded', String(!menu.hidden));
  });
  el.addEventListener('click', (e) => {
    const t = e.target as Node;
    if (!menu.hidden && !menu.contains(t) && !more.contains(t)) closeMenu();
  });

  return {
    el, assemble, closeMenu, evalView, engineSection, note, noteText, restart, holder, moves, variation, toMain, varHint, context,
    input, playInput, flip, newStart, enterFen, navStart, navBack, navFwd, navEnd, engineMove,
  };
}
