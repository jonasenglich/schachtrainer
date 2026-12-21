import { drillScreen } from '../../src/ui/drillScreen';

function setup(mode: 'find' | 'name') {
  vi.useFakeTimers();
  localStorage.clear();
  document.body.replaceChildren();
  const root = document.createElement('div');
  document.body.append(root);
  const s = drillScreen(() => {}, { mode });
  s.mount(root);
  return { root, s };
}
const q = (root: HTMLElement, sel: string) => root.querySelector<HTMLElement>(sel)!;
const tap = (root: HTMLElement, sq: string) =>
  q(root, `[data-square="${sq}"]`).dispatchEvent(new Event('pointerup', { bubbles: true }));

afterEach(() => vi.useRealTimers());

test('find drill: tapping the asked square increases score', () => {
  const { root } = setup('find');
  q(root, '[data-action="start-untimed"]').click();
  const asked = q(root, '[data-testid="target"]').textContent!;
  expect(asked).toMatch(/^[A-H][1-8]$/);
  tap(root, asked.toLowerCase());
  expect(q(root, '[data-testid="score"]').textContent).toContain('1');
  vi.advanceTimersByTime(400);
  expect(q(root, '[data-testid="target"]').textContent).not.toBe(asked);
});

test('find drill: wrong tap locks until Weiter', () => {
  const { root } = setup('find');
  q(root, '[data-action="start-untimed"]').click();
  const asked = q(root, '[data-testid="target"]').textContent!.toLowerCase();
  const other = asked === 'a1' ? 'a2' : 'a1';
  tap(root, other);
  expect(q(root, `[data-square="${other}"]`).classList.contains('hl-wrong')).toBe(true);
  expect(q(root, `[data-square="${asked}"]`).classList.contains('hl-correct')).toBe(true);
  tap(root, asked); // gesperrt
  expect(q(root, '[data-testid="score"]').textContent).toContain('0');
  q(root, '[data-action="continue"]').click();
  expect(q(root, '[data-testid="target"]').textContent!.toLowerCase()).not.toBe(asked);
});

test('name drill: two key taps answer', () => {
  const { root } = setup('name');
  q(root, '[data-action="start-untimed"]').click();
  const target = q(root, '[data-target]').dataset.target!.toUpperCase();
  expect(q(root, `[data-square="${target.toLowerCase()}"]`).classList.contains('hl-target')).toBe(true);
  q(root, `[data-key="${target[0]}"]`).click();
  q(root, `[data-key="${target[1]}"]`).click();
  expect(q(root, '[data-testid="score"]').textContent).toContain('1');
});

test('name drill: Löschen resets a half-entered answer', () => {
  const { root } = setup('name');
  q(root, '[data-action="start-untimed"]').click();
  q(root, '[data-key="A"]').click();
  q(root, '[data-action="clear"]').click();
  expect(q(root, '[data-testid="input"]').textContent).not.toContain('A');
});

test('timed drill ends after 30 s and shows result', () => {
  const { root } = setup('find');
  q(root, '[data-action="start-timed"]').click();
  const asked = q(root, '[data-testid="target"]').textContent!.toLowerCase();
  tap(root, asked);
  vi.advanceTimersByTime(30_000);
  const result = q(root, '[data-testid="result"]');
  expect(result).toBeTruthy();
  expect(result.textContent).toContain('Neuer Rekord!');
});
