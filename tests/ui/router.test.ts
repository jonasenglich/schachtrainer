import { afterEach, vi } from 'vitest';
import { homeScreen } from '../../src/ui/homeScreen';
import { createRouter, type Screen, type ScreenName } from '../../src/ui/router';

function fake(name: string, log: string[]): Screen {
  return {
    mount(root) { log.push(`mount ${name}`); root.append(Object.assign(document.createElement('p'), { textContent: name })); },
    unmount() { log.push(`unmount ${name}`); },
  };
}

test('router mounts and unmounts screens', () => {
  const log: string[] = [];
  const root = document.createElement('div');
  const mk = (n: string) => () => fake(n, log);
  const screens = { home: mk('home'), board: mk('board'), drill: mk('drill'), settings: mk('settings'), analysis: mk('analysis') } as Record<ScreenName, () => Screen>;
  const router = createRouter(root, screens);
  router.go('home');
  expect(router.current()).toBe('home');
  router.go('board');
  expect(log).toEqual(['mount home', 'unmount home', 'mount board']);
  expect(router.current()).toBe('board');
  expect(root.textContent).toBe('board');
});

test('router passes go and params to the factory', () => {
  const root = document.createElement('div');
  let seen: unknown;
  const noop = () => ({ mount() {}, unmount() {} });
  const router = createRouter(root, {
    home: noop, board: noop, settings: noop, analysis: noop,
    play: noop, openings: noop, 'opening-learn': noop, 'opening-practice': noop,
    drill: (go, params) => { seen = params; expect(typeof go).toBe('function'); return noop(); },
  });
  router.go('drill', { mode: 'name' });
  expect(seen).toEqual({ mode: 'name' });
});

afterEach(() => { vi.restoreAllMocks(); });

const NOTICE = 'Das hat nicht geklappt. Bitte nochmal versuchen.';
const okScreen = (): Screen => ({ mount(r) { r.append(Object.assign(document.createElement('p'), { textContent: 'ok' })); }, unmount() {} });
const allOk = () => ({ home: okScreen, board: okScreen, drill: okScreen, settings: okScreen, analysis: okScreen,
  play: okScreen, openings: okScreen, 'opening-learn': okScreen, 'opening-practice': okScreen });

test('router > falls back to home when a screen throws', () => {
  const err = vi.spyOn(console, 'error').mockImplementation(() => {});
  const root = document.createElement('div');
  const router = createRouter(root, { ...allOk(), board: () => { throw new Error('boom'); } });
  router.go('board');
  expect(router.current()).toBe('home');
  expect(root.querySelector('.notice')?.textContent).toBe(NOTICE);
  expect(err).toHaveBeenCalled();
});

test('router > falls back to home when mount throws', () => {
  const err = vi.spyOn(console, 'error').mockImplementation(() => {});
  const root = document.createElement('div');
  const bad = (): Screen => ({ mount() { throw new Error('boom'); }, unmount() {} });
  const router = createRouter(root, { ...allOk(), drill: bad });
  router.go('drill');
  expect(router.current()).toBe('home');
  expect(root.querySelector('.notice')?.textContent).toBe(NOTICE);
  expect(err).toHaveBeenCalled();
});

test('router > rethrows when home itself throws', () => {
  const root = document.createElement('div');
  const router = createRouter(root, { ...allOk(), home: () => { throw new Error('boom'); } });
  expect(() => router.go('home')).toThrow('boom');
});

test('router > unmounts a screen whose mount failed', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const root = document.createElement('div');
  const log: string[] = [];
  const bad = (): Screen => ({ mount() { log.push('mount'); throw new Error('boom'); }, unmount() { log.push('unmount'); } });
  const router = createRouter(root, { ...allOk(), drill: bad });
  router.go('drill');
  expect(log).toEqual(['mount', 'unmount']);
  expect(router.current()).toBe('home');
});

test('router > a throwing unmount does not wedge the router', () => {
  const err = vi.spyOn(console, 'error').mockImplementation(() => {});
  const root = document.createElement('div');
  const bad = (): Screen => ({ mount() {}, unmount() { throw new Error('boom'); } });
  const router = createRouter(root, { ...allOk(), board: bad });
  router.go('board');
  router.go('home');
  expect(router.current()).toBe('home');
  expect(root.textContent).toBe('ok');
  expect(err).toHaveBeenCalled();
});

test('home screen opens play and openings', () => {
  const root = document.createElement('div');
  const seen: ScreenName[] = [];
  homeScreen((n) => seen.push(n)).mount(root);
  const tile = (label: string) => [...root.querySelectorAll('button')].find((b) => b.textContent?.startsWith(label))!;
  tile('Gegen die KI').click();
  tile('Eröffnungen').click();
  expect(seen).toEqual(['play', 'openings']);
});
