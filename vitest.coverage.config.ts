import { defineConfig } from 'vitest/config';
import unit from './vitest.config';
import integration from './vitest.integration.config';

// One report includes both focused unit checks and functional integration scenarios.
export default defineConfig({
  ...integration,
  test: {
    ...integration.test,
    include: [...unit.test.include, ...integration.test.include],
    coverage: { ...unit.test.coverage, reporter: ['text', 'lcov', 'html', 'json-summary'] },
  },
});
