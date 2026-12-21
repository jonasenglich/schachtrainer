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
  const screens = { home: mk('home'), board: mk('board'), drill: mk('drill'), settings: mk('settings') } as Record<ScreenName, () => Screen>;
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
    home: noop, board: noop, settings: noop,
    drill: (go, params) => { seen = params; expect(typeof go).toBe('function'); return noop(); },
  });
  router.go('drill', { mode: 'name' });
  expect(seen).toEqual({ mode: 'name' });
});
