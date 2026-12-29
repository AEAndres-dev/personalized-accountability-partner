import { defineConfig } from 'vitest/config';

// T-01 minimal suite runner. T-10 replaces the aggregate coverage gate with the
// staged two-job configs (vitest.config.logic.ts / vitest.config.components.ts);
// this file intentionally sets NO global coverage thresholds.
// T-03 widened the include to .tsx (first hook/component tests) and pinned the
// jsdom environment + globals so `npm run test` runs the same suite the staged
// coverage jobs run, instead of silently skipping React tests.
export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});
