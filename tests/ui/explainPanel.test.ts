import { createExplainPanel, type ExplainPanelOptions } from '../../src/ui/explainPanel';
import type { Explanation, Suggestion } from '../../src/explain/types';

const explanation = (over: Partial<Explanation> = {}): Explanation => ({
  verdict: { category: 'blunder', special: null, loss: 40, winBefore: 52, winAfter: 12 },
  title: 'Patzer',
  short: 'Die Dame auf F4 ist ungedeckt.',
  why: ['Die Dame auf F4 ist ungedeckt.', 'Schwarz kann sie sofort schlagen.'],
  refutation: ['Schwarz schlägt mit dem Läufer die Dame auf F4.'],
  better: { uci: 'g1f3', display: 'SF3', why: ['Der Springer greift E5 an.'] },
  glossary: [{ term: 'ungedeckt', title: 'Ungedeckt', text: 'Keine eigene Figur schützt sie.' }],
  threat: { from: 'd6', to: 'f4' },
  squares: ['f4'],
  ...over,
});
const suggestion: Suggestion = { uci: 'd6f4', display: 'LxF4', why: ['Der Läufer gewinnt die Dame.', 'Zweiter Grund.'] };

function setup(opts: Partial<ExplainPanelOptions> = {}) {
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  const panel = createExplainPanel({ sheetRoot: root, ...opts });
  root.append(panel.el);
  const more = panel.el.querySelector<HTMLButtonElement>('[data-action="explain-more"]')!;
  const sheet = () => root.querySelector<HTMLElement>('[role="dialog"]');
  return { root, panel, more, sheet };
}

describe('explainPanel', () => {
  test('message only: text is shown, no sheet to open', () => {
    const { panel, more, sheet } = setup();
    panel.setMessage('KI rechnet …');
    expect(panel.el.textContent).toContain('KI rechnet …');
    expect(more.disabled).toBe(true);
    expect(sheet()).toBeNull();
  });

  test('explanation shows badge, move and the whole short text', () => {
    const { panel, more } = setup();
    panel.setMessage('KI rechnet …');
    panel.setExplanation('DF4', explanation());
    const badge = panel.el.querySelector('.explain-badge')!;
    expect(badge.classList.contains('blunder')).toBe(true);
    expect(badge.textContent).toContain('??'); // nicht nur Farbe
    expect(badge.textContent).toContain('Patzer');
    expect(panel.el.textContent).toContain('DF4');
    expect(panel.el.querySelector('[data-testid="explain-text"]')!.textContent).toBe('Die Dame auf F4 ist ungedeckt.');
    expect(panel.el.textContent).not.toContain('KI rechnet');
    expect(more.disabled).toBe(false);
  });

  test('a new message replaces the explanation but keeps the suggestion', () => {
    const { panel } = setup();
    panel.setExplanation('DF4', explanation());
    panel.setSuggestion(suggestion);
    panel.setMessage('KI rechnet …');
    expect(panel.el.querySelector('.explain-badge')).toBeNull();
    expect(panel.el.textContent).toContain('Beste Antwort: LxF4 – Der Läufer gewinnt die Dame.');
    panel.setSuggestion(null);
    expect(panel.el.textContent).not.toContain('Beste Antwort');
  });

  test('without onPlay nothing is tappable, with onPlay the suggestion is', () => {
    const plain = setup();
    plain.panel.setSuggestion(suggestion);
    expect(plain.panel.el.querySelector('[data-action="play-suggestion"]')).toBeNull();
    const onPlay = vi.fn();
    const { panel } = setup({ onPlay });
    panel.setSuggestion(suggestion);
    panel.el.querySelector<HTMLElement>('[data-action="play-suggestion"]')!.click();
    expect(onPlay).toHaveBeenCalledWith('d6f4', 'suggestion');
  });

  test('sheet lists all sections; empty ones are left out', () => {
    const { panel, more, sheet } = setup();
    panel.setExplanation('DF4', explanation());
    panel.setSuggestion(suggestion);
    more.click();
    const heads = () => [...sheet()!.querySelectorAll('h3')].map((x) => x.textContent);
    expect(heads()).toEqual(['Warum', 'Was der Gegner jetzt spielen kann', 'Besser wäre', 'Beste Antwort', 'Begriffe']);
    expect(sheet()!.textContent).toContain('Schwarz kann sie sofort schlagen.');
    expect(sheet()!.textContent).toContain('Keine eigene Figur schützt sie.');
    expect(sheet()!.querySelector('[data-action="play-better"]')).toBeNull();
    // Verfeinerung bei offenem Blatt
    panel.setSuggestion(null);
    panel.setExplanation('DF4', explanation({ refutation: null, better: null, glossary: [], why: [] }));
    expect(heads()).toEqual(['Warum']);
    expect(sheet()!.textContent).toContain('Die Dame auf F4 ist ungedeckt.');
  });

  test('heading of the refutation can be replaced, for one explanation only', () => {
    const { panel, more, sheet } = setup();
    panel.setExplanation('DF4', explanation(), { replyTitle: 'Was du jetzt spielen kannst' });
    more.click();
    expect(sheet()!.textContent).toContain('Was du jetzt spielen kannst');
    expect(sheet()!.textContent).not.toContain('Was der Gegner jetzt spielen kann');
    panel.setExplanation('DF4', explanation());
    expect(sheet()!.textContent).toContain('Was der Gegner jetzt spielen kann');
  });

  test('dialog semantics, focus goes in and back, closes by button', () => {
    const { panel, more, sheet } = setup();
    panel.setExplanation('DF4', explanation());
    more.click();
    const d = sheet()!;
    expect(d.getAttribute('aria-modal')).toBe('true');
    expect(document.getElementById(d.getAttribute('aria-labelledby')!)!.textContent).toContain('DF4');
    expect(more.getAttribute('aria-expanded')).toBe('true');
    expect(d.contains(document.activeElement)).toBe(true);
    d.querySelector<HTMLElement>('[data-action="explain-close"]')!.click();
    expect(sheet()).toBeNull();
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(more);
  });

  test('closes by Escape and by a tap outside, not by a tap inside', () => {
    const { root, panel, more, sheet } = setup();
    panel.setExplanation('DF4', explanation());
    more.click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(sheet()).toBeNull();
    more.click();
    sheet()!.querySelector('h3')!.click();
    expect(sheet()).not.toBeNull();
    root.querySelector<HTMLElement>('.explain-overlay')!.click();
    expect(sheet()).toBeNull();
  });

  test('Tab stays inside the sheet', () => {
    const { panel, more, sheet } = setup({ onPlay: () => {} });
    panel.setExplanation('DF4', explanation());
    more.click();
    const close = sheet()!.querySelector<HTMLElement>('[data-action="explain-close"]')!;
    const better = sheet()!.querySelector<HTMLElement>('[data-action="play-better"]')!;
    close.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(better);
    better.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(close);
  });

  test('better move in the sheet closes it and plays', () => {
    const onPlay = vi.fn();
    const { panel, more, sheet } = setup({ onPlay });
    panel.setExplanation('DF4', explanation());
    more.click();
    sheet()!.querySelector<HTMLElement>('[data-action="play-better"]')!.click();
    expect(onPlay).toHaveBeenCalledWith('g1f3', 'better');
    expect(sheet()).toBeNull();
  });

  test('focus is not lost when the sheet content is refined', () => {
    const { panel, more, sheet } = setup({ onPlay: () => {} });
    panel.setExplanation('DF4', explanation());
    more.click();
    sheet()!.querySelector<HTMLElement>('[data-action="play-better"]')!.focus();
    panel.setExplanation('DF4', explanation({ why: ['Neu.'] }));
    expect(sheet()!.contains(document.activeElement)).toBe(true);
  });

  test('extra section makes "Mehr" available and can close the sheet', () => {
    const extra = document.createElement('section');
    extra.innerHTML = '<button data-close-sheet type="button">1. E4</button>';
    const { panel, more, sheet } = setup({ extra });
    panel.setMessage('Ausgeglichen');
    expect(more.disabled).toBe(false);
    more.click();
    expect(sheet()!.contains(extra)).toBe(true);
    extra.querySelector('button')!.click();
    expect(sheet()).toBeNull();
  });

  test('destroy removes field, sheet and key listener', () => {
    const { root, panel, more } = setup();
    panel.setExplanation('DF4', explanation());
    more.click();
    panel.destroy();
    expect(root.children).toHaveLength(0);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  });
});
