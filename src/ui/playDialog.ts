import { h } from './dom';

/** Fragt vor dem Aufgeben nach. Liefert eine Funktion zum Schließen; null, wenn schon ein Dialog offen ist. */
export function confirmResign(root: HTMLElement, opener: HTMLElement, onYes: () => void): (() => void) | null {
  if (root.querySelector('.promotion-overlay')) return null;
  const no = h('button', { class: 'btn', type: 'button', 'data-action': 'resign-no' }, 'Weiterspielen');
  const yes = h('button', { class: 'btn danger', type: 'button', 'data-action': 'resign-yes' }, 'Ja, aufgeben');
  const overlay = h('div', { class: 'promotion-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Aufgeben' },
    h('div', { class: 'promotion-box' }, h('p', {}, 'Willst du wirklich aufgeben?'), h('div', { class: 'controls' }, no, yes)));

  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'Tab') { // Fokus bleibt im Dialog
      e.preventDefault();
      (document.activeElement === no ? yes : no).focus();
    }
  };
  function close(): void {
    document.removeEventListener('keydown', onKey);
    if (!overlay.isConnected) return;
    overlay.remove();
    opener.focus({ preventScroll: true });
  }
  no.addEventListener('click', close);
  yes.addEventListener('click', () => { close(); onYes(); });
  document.addEventListener('keydown', onKey);
  root.append(overlay);
  no.focus({ preventScroll: true });
  return close;
}
