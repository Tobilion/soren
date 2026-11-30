import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

// Soren Stage B: bundle the Electron main process to dist/main/main.cjs.
// `electron` stays external — it is provided by the app runtime.
await build({
  entryPoints: ['src/main/main.ts'],
  outdir: 'dist/main',
  outExtension: { '.js': '.cjs' },
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  external: ['electron'],
  sourcemap: true,
});

console.log('main built: dist/main/main.cjs');

// Utility-process entry point must sit next to the bundled main script (dist/main).
fs.copyFileSync(
  path.join(import.meta.dirname, 'service-worker.mjs'),
  path.join(import.meta.dirname, '..', 'dist', 'main', 'service-worker.mjs'),
);
console.log('service worker copied: dist/main/service-worker.mjs');

// Real NetPulse engine utility process (Phase 7b).
await build({
  entryPoints: ['src/engines/netpulse/worker.ts'],
  outfile: 'dist/main/netpulse-worker.cjs',
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  sourcemap: true,
});
console.log('netpulse worker built: dist/main/netpulse-worker.cjs');
