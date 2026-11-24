import { build } from 'esbuild';

// Soren Stage B: bundle the preload script to dist/preload/preload.cjs.
await build({
  entryPoints: ['src/preload/preload.ts'],
  outdir: 'dist/preload',
  outExtension: { '.js': '.cjs' },
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  external: ['electron'],
  sourcemap: true,
});

console.log('preload built: dist/preload/preload.cjs');
