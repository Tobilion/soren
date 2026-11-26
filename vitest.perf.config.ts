import path from 'path';
import { defineConfig } from 'vitest/config';

// Serial performance suite (Phase 6e, item 7).
// Timing-sensitive tests are isolated from the default suite: one worker, no
// file parallelism. Budgets and assertions are unchanged from their originals.
export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.perf.test.ts'],
    pool: 'forks',
    fileParallelism: false, // overrides maxWorkers to 1: one worker, no file parallelism
    maxWorkers: 1,
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
