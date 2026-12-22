import { defineConfig } from 'vitest/config';

/**
 * Юнит-тесты живут рядом с кодом (src/**\/*.test.ts). e2e-спеки Playwright
 * лежат в e2e/ и запускаются отдельной командой `pnpm e2e`.
 */
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
