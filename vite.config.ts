import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths, so the built site works from any folder (GitHub Pages, Netlify, a phone's file server).
  base: './',
  build: { target: 'es2022' },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      // The search and data logic must stay fully tested. The UI is covered by the Playwright tests.
      include: ['src/core/**/*.ts'],
      thresholds: { lines: 100, functions: 100, branches: 100, statements: 100 },
      reporter: ['text', 'html'],
    },
  },
});
