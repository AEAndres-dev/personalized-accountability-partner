import { defineConfig } from 'vitest/config';

// T-01 minimal suite runner. T-10 replaces the aggregate coverage gate with the
// staged two-job configs (vitest.config.logic.ts / vitest.config.components.ts);
// this file intentionally sets NO global coverage thresholds.
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
