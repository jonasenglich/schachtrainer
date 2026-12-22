import { openPromotionDialog } from '../../src/ui/promotionDialog';

test('dialog offers four pieces with German names and returns the choice', async () => {
  const root = document.createElement('div');
  const p = openPromotionDialog(root, 'w');
  const text = root.textContent!;
  for (const n of ['Dame', 'Turm', 'Läufer', 'Springer', 'Abbrechen']) expect(text).toContain(n);
  expect(root.querySelectorAll('button[data-piece]')).toHaveLength(4);
  root.querySelector<HTMLElement>('[data-piece="n"]')!.click();
  expect(await p).toBe('n');
  expect(root.querySelector('.promotion-overlay')).toBeNull();
});

test('cancel resolves null and removes the dialog', async () => {
  const root = document.createElement('div');
  const p = openPromotionDialog(root, 'b');
  expect(root.querySelector<HTMLImageElement>('[data-piece="q"] img')!.src).toContain('bQ.svg');
  root.querySelector<HTMLElement>('[data-action="cancel"]')!.click();
  expect(await p).toBeNull();
  expect(root.querySelector('.promotion-overlay')).toBeNull();
});
