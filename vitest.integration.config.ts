import { defineConfig } from 'vitest/config';
import base from './vitest.config';

export default defineConfig({
  ...base,
  test: {
    ...base.test,
    include: ['tests/integration/**/*.test.{ts,tsx}'],
    env: {
      VITE_TMDB_API_KEY: 'test-only',
      VITE_TMDB_BASE_URL: 'https://tmdb.test/3',
      VITE_OMDB_API_KEY: 'test-only',
      VITE_SUPABASE_URL: 'https://example.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_only',
    },
    coverage: { ...base.test.coverage, reportsDirectory: 'coverage/integration' },
  },
});
