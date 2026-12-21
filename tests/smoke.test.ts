test('app root exists after main runs', async () => {
  document.body.innerHTML = '<div id="app"></div>';
  await import('../src/main');
  expect(document.querySelector('#app')!.children.length).toBeGreaterThan(0);
});
