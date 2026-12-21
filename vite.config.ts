import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: '/schachtrainer/',
  test: { environment: 'jsdom', globals: true },
});
