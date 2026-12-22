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

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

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

const wrongSquare = (asked: string) => (asked === 'a1' ? 'a2' : 'a1');
const scoreOf = (root: HTMLElement) => q(root, '[data-testid="score"]').textContent;

test('correct answer locks input during feedback', () => {
  const { root } = setup('find');
  q(root, '[data-action="start-untimed"]').click();
  const asked = q(root, '[data-testid="target"]').textContent!.toLowerCase();
  tap(root, asked);
  tap(root, asked);
  tap(root, wrongSquare(asked));
  expect(scoreOf(root)).toContain('1');
  expect(scoreOf(root)).not.toContain('2');
});

test('name drill: double key tap during feedback counts once', () => {
  const { root } = setup('name');
  q(root, '[data-action="start-untimed"]').click();
  const t = q(root, '[data-target]').dataset.target!.toUpperCase();
  q(root, `[data-key="${t[0]}"]`).click();
  q(root, `[data-key="${t[1]}"]`).click();
  q(root, `[data-key="${t[0]}"]`).click();
  q(root, `[data-key="${t[1]}"]`).click();
  expect(scoreOf(root)).toContain('1');
  expect(scoreOf(root)).not.toContain('2');
});

test('unmount during feedback: advancing the clock does nothing', () => {
  const { root, s } = setup('find');
  q(root, '[data-action="start-untimed"]').click();
  tap(root, q(root, '[data-testid="target"]').textContent!.toLowerCase());
  s.unmount();
  expect(() => vi.advanceTimersByTime(2000)).not.toThrow();
  expect(root.children.length).toBe(0);
  expect(vi.getTimerCount()).toBe(0);
});

test('unmount during a timed run: no result appears', () => {
  const { root, s } = setup('find');
  q(root, '[data-action="start-timed"]').click();
  s.unmount();
  vi.advanceTimersByTime(30_000);
  expect(root.querySelector('[data-testid="result"]')).toBeNull();
  expect(vi.getTimerCount()).toBe(0);
});

test('after the timed result, more time changes nothing', () => {
  const { root } = setup('find');
  q(root, '[data-action="start-timed"]').click();
  tap(root, q(root, '[data-testid="target"]').textContent!.toLowerCase());
  vi.advanceTimersByTime(30_000);
  const before = q(root, '[data-testid="result"]').textContent;
  vi.advanceTimersByTime(60_000);
  expect(q(root, '[data-testid="result"]').textContent).toBe(before);
  expect(vi.getTimerCount()).toBe(0);
});

test('name mode: labels default to off', () => {
  const n = setup('name');
  expect(q(n.root, '[data-action="toggle-labels"]').getAttribute('aria-pressed')).toBe('false');
  q(n.root, '[data-action="start-untimed"]').click();
  expect(q(n.root, '.board').classList.contains('no-labels')).toBe(true);
});

test.each(['start-untimed', 'start-timed'])('find mode never shows labels, even if switched on in the settings (%s)', (start) => {
  const { root, s } = setup('find');
  s.unmount();
  localStorage.setItem('schach.settings', JSON.stringify({ showLabels: true }));
  drillScreen(() => {}, { mode: 'find' }).mount(root);
  expect(root.querySelector('[data-action="toggle-labels"]')).toBeNull();
  q(root, `[data-action="${start}"]`).click();
  expect(q(root, '.board').classList.contains('no-labels')).toBe(true);
});

test('"Übe noch" lists only this session’s misses', () => {
  const { root } = setup('find');
  localStorage.setItem('schach.drill.stats.find', JSON.stringify({ h8: { hits: 0, misses: 9 } }));
  const s2 = drillScreen(() => {}, { mode: 'find' });
  root.replaceChildren();
  s2.mount(root);
  vi.spyOn(Math, 'random').mockReturnValue(0);
  q(root, '[data-action="start-untimed"]').click();
  const asked = q(root, '[data-testid="target"]').textContent!;
  tap(root, wrongSquare(asked.toLowerCase()));
  q(root, '[data-action="end"]').click();
  const text = q(root, '[data-testid="result"]').textContent!;
  expect(text).toContain(`Übe noch: ${asked}`);
  expect(text).not.toContain('H8');
});

test('untimed result shows accuracy, no record/best', () => {
  const { root } = setup('find');
  q(root, '[data-action="start-untimed"]').click();
  const asked = q(root, '[data-testid="target"]').textContent!;
  tap(root, asked.toLowerCase());
  q(root, '[data-action="end"]').click();
  const text = q(root, '[data-testid="result"]').textContent!;
  expect(text).toContain('richtig');
  expect(text).not.toContain('Rekord');
  expect(text).not.toContain('Bestwert');
});
