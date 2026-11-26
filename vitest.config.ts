import path from 'path';
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
    },
  },
  test: {
    environment: 'node',
    // Repo convention: colocated test files (e.g. src/core/storage/keys.test.ts).
    include: ['src/**/*.test.ts'],
    // Timing-sensitive benchmarks run serially in `npm run test:perf` so the
    // default suite stays deterministic under parallel worker load (Phase 6e item 7).
    exclude: [...configDefaults.exclude, '**/*.perf.test.ts'],
  },
});
