import { Chess } from 'chess.js';
import { analysisScreen } from '../../src/ui/analysisScreen';
import type { EngineClient, EngineLine } from '../../src/engine/engineClient';
import { START_FEN } from '../../src/core/fen';

interface Call {
  fen: string;
  onUpdate: (lines: EngineLine[]) => void;
  resolve: (lines: EngineLine[] | null) => void;
}

function fakeEngine(init: 'ok' | 'fail' | 'pending' = 'ok') {
  const calls: Call[] = [];
  let resolveInit: () => void = () => {};
  let rejectInit: (e: Error) => void = () => {};
  const initPromise =
    init === 'ok' ? Promise.resolve()
      : init === 'fail' ? Promise.reject(new Error('KI nicht verfügbar'))
        : new Promise<void>((res, rej) => { resolveInit = res; rejectInit = rej; });
  initPromise.catch(() => {}); // keine „unhandled rejection“ im Test
  const engine = {
    init: vi.fn(() => initPromise),
    analyze: vi.fn((fen: string, _depth: number, onUpdate: (l: EngineLine[]) => void) =>
      new Promise<EngineLine[] | null>((resolve) => { calls.push({ fen, onUpdate, resolve }); })),
    stop: vi.fn(() => Promise.resolve()),
    dispose: vi.fn(),
  };
  return {
    engine, calls,
    resolveInit: () => resolveInit(),
    rejectInit: (e: Error) => rejectInit(e),
    create: () => engine as unknown as EngineClient,
  };
}

const sync = (cb: () => void) => cb();
const flush = () => new Promise((r) => setTimeout(r, 0));

function setup(fake = fakeEngine(), params?: { fen?: string }) {
  localStorage.clear();
  document.body.replaceChildren();
  const root = document.createElement('div');
  document.body.append(root);
  const s = analysisScreen(() => {}, params, fake.create, sync);
  s.mount(root);
  return { root, s, fake };
}

const q = (root: HTMLElement, sel: string) => root.querySelector<HTMLElement>(sel)!;
function type(root: HTMLElement, text: string) {
  const input = root.querySelector<HTMLInputElement>('input[data-testid="move-input"]')!;
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  q(root, '[data-action="play-input"]').click();
}
const tap = (root: HTMLElement, sq: string) =>
  q(root, `[data-square="${sq}"]`).dispatchEvent(new Event('pointerup', { bubbles: true }));
const fenAfter = (...moves: string[]) => {
  const c = new Chess();
  for (const m of moves) c.move(m);
  return c.fen();
};
const line = (multipv: number, cp: number, pv: string[]): EngineLine =>
  ({ multipv, depth: 12, score: { kind: 'cp', value: cp }, pv });

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('analysisScreen', () => {
  test('shows engine lines in German notation', async () => {
    const { root, fake } = setup();
    await flush();
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0].fen).toBe(START_FEN);
    fake.calls[0].onUpdate([line(1, 30, ['e2e4', 'e7e5'])]);
    expect(q(root, '[data-testid="pv-1"]').textContent).toContain('1. E4 E5');
    expect(q(root, '[data-testid="pv-1"]').textContent).toContain('+0,3');
    expect(q(root, '[data-testid="best-reply"]').textContent).toContain('E4');
    expect(root.textContent).toContain('Tiefe 12');
    expect(root.querySelector('svg.arrows .arrow.best')).not.toBeNull();
  });

  test('typed move plays and shows best reply', async () => {
    const { root, fake } = setup();
    await flush();
    type(root, 'e4');
    expect(q(root, '.moves').textContent).toContain('E4');
    expect(fake.calls.at(-1)!.fen).toBe(fenAfter('e4'));
    expect(root.querySelector<HTMLInputElement>('[data-testid="move-input"]')!.value).toBe('');
    expect(q(root, '[data-square="e4"]').classList.contains('hl-lastmove')).toBe(true);
    // Schwarz am Zug: Bewertung wird auf Sicht Weiß gedreht
    fake.calls.at(-1)!.onUpdate([line(1, -25, ['c7c5'])]);
    expect(q(root, '[data-testid="pv-1"]').textContent).toContain('+0,3');
    expect(q(root, '[data-testid="best-reply"]').textContent).toContain('C5');
  });

  test('invalid input shows error and keeps position', async () => {
    const { root, fake } = setup();
    await flush();
    type(root, 'Xyz');
    expect(q(root, '[data-testid="input-error"]').textContent).toContain('Zug nicht möglich');
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0].fen).toBe(START_FEN);
    expect(q(root, '.moves').textContent).toBe('');
  });

  test('side line and back to mainline', async () => {
    const { root } = setup();
    await flush();
    type(root, 'e4');
    type(root, 'e5');
    q(root, '[data-action="back"]').click();
    type(root, 'c5');
    expect(root.textContent).toContain('Nebenvariante');
    expect(root.textContent).toContain('Auch möglich');
    q(root, '[data-action="to-mainline"]').click();
    expect(q(root, '.moves .current').textContent).toContain('E4');
    expect(root.textContent).not.toContain('Nebenvariante');
  });

  test('stale engine lines are ignored', async () => {
    const { root, fake } = setup();
    await flush();
    type(root, 'e4');
    fake.calls[0].onUpdate([line(1, 30, ['e2e4', 'e7e5'])]);
    expect(root.querySelectorAll('.pv-line')).toHaveLength(0);
    fake.calls[0].resolve([line(1, 30, ['e2e4', 'e7e5'])]);
    await flush();
    expect(root.querySelectorAll('.pv-line')).toHaveLength(0);
    expect(root.querySelector('svg.arrows')).toBeNull();
  });

  test('shows checkmate text', async () => {
    const mate = fenAfter('f3', 'e5', 'g4', 'Qh4#');
    const { root, fake } = setup(fakeEngine(), { fen: mate });
    await flush();
    expect(root.textContent).toContain('Schachmatt – Schwarz gewinnt');
    expect(root.querySelectorAll('.pv-line')).toHaveLength(0);
    expect(fake.engine.analyze).not.toHaveBeenCalled();
  });

  test('engine failure keeps board usable', async () => {
    const { root, fake } = setup(fakeEngine('fail'));
    await flush();
    expect(root.textContent).toContain('KI nicht verfügbar');
    expect(fake.engine.dispose).toHaveBeenCalled();
    type(root, 'e4');
    expect(q(root, '.moves').textContent).toContain('E4');
    expect(fake.engine.analyze).not.toHaveBeenCalled();
  });

  test('unmount disposes engine', async () => {
    const { s, fake } = setup();
    await flush();
    s.unmount();
    expect(fake.engine.dispose).toHaveBeenCalled();
  });

  test('move before init resolves is analyzed once after init', async () => {
    const fake = fakeEngine('pending');
    const { root } = setup(fake);
    expect(root.textContent).toContain('KI startet');
    type(root, 'e4');
    await flush();
    expect(fake.engine.analyze).not.toHaveBeenCalled();
    fake.resolveInit();
    await flush();
    expect(fake.engine.analyze).toHaveBeenCalledTimes(1);
    expect(fake.calls[0].fen).toBe(fenAfter('e4'));
  });

  test('unmount removes an open promotion dialog', async () => {
    const { root, s } = setup(fakeEngine(), { fen: '8/4P3/8/8/8/p7/k7/4K3 w - - 0 1' });
    await flush();
    tap(root, 'e7');
    tap(root, 'e8');
    expect(document.querySelector('.promotion-overlay')).not.toBeNull();
    s.unmount();
    expect(document.querySelector('.promotion-overlay')).toBeNull();
  });

  test('ambiguous input offers options, tapping one plays it', async () => {
    const { root, fake } = setup(fakeEngine(), { fen: '8/4P3/8/8/8/p7/k7/4K3 w - - 0 1' });
    await flush();
    type(root, 'e8');
    const options = root.querySelectorAll<HTMLElement>('[data-testid="input-option"]');
    expect(options.length).toBe(4);
    [...options].find((o) => o.textContent === 'E8=S')!.click();
    expect(q(root, '.moves').textContent).toContain('E8=S');
    expect(root.querySelector('[data-testid="input-option"]')).toBeNull();
    expect(fake.calls.at(-1)!.fen.startsWith('4N3/')).toBe(true);
  });

  test('tapping a line and KI-Zug play the first move', async () => {
    const { root, fake } = setup();
    await flush();
    fake.calls[0].onUpdate([line(1, 30, ['e2e4', 'e7e5']), line(2, 20, ['d2d4'])]);
    q(root, '[data-testid="pv-2"]').click();
    expect(fake.calls.at(-1)!.fen).toBe(fenAfter('d4'));
    fake.calls.at(-1)!.onUpdate([line(1, -10, ['d7d5'])]);
    q(root, '[data-action="engine-move"]').click();
    expect(fake.calls.at(-1)!.fen).toBe(fenAfter('d4', 'd5'));
  });

  test('FEN entry via menu, invalid FEN alerts', async () => {
    const { root, fake } = setup();
    await flush();
    type(root, 'e4');
    const fen = '4k3/8/8/8/8/8/8/4K2R w K - 0 1';
    vi.spyOn(window, 'prompt').mockReturnValueOnce(fen).mockReturnValueOnce('quatsch');
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    q(root, '[data-action="more"]').click();
    q(root, '[data-action="enter-fen"]').click();
    expect(fake.calls.at(-1)!.fen).toBe(fen);
    expect(q(root, '.moves').textContent).toBe('');
    q(root, '[data-action="more"]').click();
    q(root, '[data-action="enter-fen"]').click();
    expect(alert).toHaveBeenCalledWith('Diese Stellung ist ungültig.');
    expect(fake.calls.at(-1)!.fen).toBe(fen);
    q(root, '[data-action="more"]').click();
    q(root, '[data-action="new-start"]').click();
    expect(fake.calls.at(-1)!.fen).toBe(START_FEN);
  });
  test('context row sits above the input row', () => {
    const { root } = setup();
    const ctx = q(root, '.context');
    const inputRow = q(root, '.input-row');
    expect(ctx.compareDocumentPosition(inputRow) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  test('keyboard closes after a typed move, stays open after invalid or ambiguous input', async () => {
    const { root } = setup(fakeEngine(), { fen: '8/4P3/8/8/8/p7/k7/4K3 w - - 0 1' });
    await flush();
    const input = root.querySelector<HTMLInputElement>('[data-testid="move-input"]')!;
    input.focus();
    type(root, 'Xyz');
    expect(document.activeElement).toBe(input);
    type(root, 'e8');
    expect(document.activeElement).toBe(input);
    q(root, '[data-testid="input-option"]').click();
    expect(document.activeElement).not.toBe(input);
    input.focus();
    type(root, 'Kb2');
    expect(q(root, '.moves').textContent).toContain('KB2');
    expect(document.activeElement).not.toBe(input);
  });

  test('a board move clears leftover input text', async () => {
    const { root } = setup();
    await flush();
    const input = root.querySelector<HTMLInputElement>('[data-testid="move-input"]')!;
    input.value = 'sf3';
    tap(root, 'e2');
    tap(root, 'e4');
    expect(q(root, '.moves').textContent).toContain('E4');
    expect(input.value).toBe('');
  });

  test('FEN with the side not to move in check is rejected', async () => {
    const { root, fake } = setup();
    await flush();
    vi.spyOn(window, 'prompt').mockReturnValueOnce('4k3/8/8/8/8/8/8/4R1K1 w - - 0 1');
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    q(root, '[data-action="more"]').click();
    q(root, '[data-action="enter-fen"]').click();
    expect(alert).toHaveBeenCalledWith('Diese Stellung ist ungültig.');
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0].fen).toBe(START_FEN);
  });

  test('an illegal params.fen falls back to the start position', async () => {
    const { fake } = setup(fakeEngine(), { fen: '4k3/8/8/8/8/8/8/4R1K1 w - - 0 1' });
    await flush();
    expect(fake.calls[0].fen).toBe(START_FEN);
  });
});
