import { settingsScreen } from '../../src/ui/settingsScreen';
import { loadSettings } from '../../src/settings';

function mount() {
  localStorage.clear();
  document.body.replaceChildren();
  const root = document.createElement('div');
  document.body.append(root);
  settingsScreen(() => {}).mount(root);
  return root;
}

test('settings choices persist', () => {
  const root = mount();
  root.querySelector<HTMLElement>('[data-action="toggle-labels"]')!.click();
  root.querySelector<HTMLElement>('[data-value="black"]')!.click();
  root.querySelector<HTMLElement>('[data-value="stark"]')!.click();
  expect(loadSettings()).toMatchObject({ showLabels: false, orientation: 'black', explainLevel: 'stark' });
});

test('reset runs only after confirm', () => {
  const root = mount();
  const key = 'schach.drill.stats.find';
  localStorage.setItem(key, JSON.stringify({ a1: { hits: 1, misses: 2 } }));
  const btn = root.querySelector<HTMLElement>('[data-action="reset-stats"]')!;
  const spy = vi.spyOn(window, 'confirm').mockReturnValue(false);
  btn.click();
  expect(spy).toHaveBeenCalled();
  expect(JSON.parse(localStorage.getItem(key)!)).toHaveProperty('a1');
  spy.mockReturnValue(true);
  btn.click();
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual({});
  spy.mockRestore();
});
