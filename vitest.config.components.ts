import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['tests/**/*.test.{ts,tsx}', 'src/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      include: ['src/components/**/*.tsx', 'src/App.tsx'],
      exclude: ['src/main.tsx', 'src/**/*.d.ts'],
      // RATCHET: report-only at 0 now. Before READY-FOR-AUDIT, set branches to 50
      // and keep the other metrics at 0 until component coverage grows.
      thresholds: { branches: 0, lines: 0, functions: 0, statements: 0 },
      reportsDirectory: 'coverage/ui'
    }
  }
})