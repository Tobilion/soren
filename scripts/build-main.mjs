import { build } from 'esbuild';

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
