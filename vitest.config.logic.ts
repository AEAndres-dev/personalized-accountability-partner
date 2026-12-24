import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['tests/**/*.test.{ts,tsx}', 'src/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      include: [
        'src/services/**/*.ts',
        'src/stores/**/*.ts',
        'src/adapters/**/*.ts',
        'src/utils/**/*.ts'
      ],
      exclude: ['src/main.tsx', 'src/**/*.d.ts'],
      thresholds: { branches: 80, lines: 80, functions: 80, statements: 80 },
      reportsDirectory: 'coverage/logic'
    }
  }
})