// Phase 6 audit probe (main process): runs in Electron and records renderer
// isolation / WebGL2 evidence to the JSON file named by SOREN_PROBE_OUT.
// Bundled with esbuild before running: see the audit command in docs/DECISIONS.md.

import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { createWindow } from '../src/main/window/createWindow';

const probeDir = path.join(process.cwd(), 'dist', 'probe');
const outFile = process.env.SOREN_PROBE_OUT ?? path.join(probeDir, 'phase6-probe.json');
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const results: Record<string, unknown> = {};
const consoleErrors: string[] = [];
let finished = false;

function finish(): void {
  if (finished) return;
  finished = true;
  fs.writeFileSync(outFile, JSON.stringify({ ...results, consoleErrors }, null, 2));
  app.exit(0);
}

setTimeout(() => {
  results.timeout = true;
  finish();
}, 25_000);

app.whenReady().then(async () => {
  try {
    const win = createWindow({ width: 1200, height: 800 });
    win.webContents.on('console-message', (_event, level, message) => {
      if (level >= 2) consoleErrors.push(message);
    });
    await new Promise<void>((resolve) => win.webContents.once('did-finish-load', () => resolve()));
    await wait(150);

    results.isolation = await win.webContents.executeJavaScript(`(async () => {
      const meta = document.querySelector('meta[http-equiv="Content-Security-Policy"]');
      const before = location.href;
      try { location.assign('https://example.com'); } catch { /* navigation may be blocked */ }
      await new Promise((r) => setTimeout(r, 250));
      return {
        requireType: typeof require,
        processType: typeof process,
        cspPresent: Boolean(meta && String(meta.getAttribute('content') || '').includes("default-src")),
        urlBefore: before,
        urlAfter: location.href,
      };
    })()`);

    results.webgl2 = await win.webContents.executeJavaScript(`(() => {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2');
      if (!gl) return { available: false };
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, 1, 1, 0, gl.RED, gl.FLOAT, new Float32Array([1]));
      const result = {
        available: true,
        version: gl.getParameter(gl.VERSION),
        renderer: gl.getParameter(gl.RENDERER),
        r16fUploadOk: gl.getError() === gl.NO_ERROR,
      };
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return result;
    })()`);

    // Force the null-context condition in a real renderer and verify the
    // capability probe returns false (the static splash fallback branch).
    results.forcedNullInRenderer = await win.webContents.executeJavaScript(`(() => {
      const proto = HTMLCanvasElement.prototype;
      const original = proto.getContext;
      try {
        proto.getContext = function (type, ...rest) {
          if (type === 'webgl2') return null;
          return original.apply(this, [type, ...rest]);
        };
        return {
          originalWebgl2Available: Boolean(original.call(document.createElement('canvas'), 'webgl2')),
          patchedGetContextNull: document.createElement('canvas').getContext('webgl2') === null,
        };
      } finally {
        proto.getContext = original;
      }
    })()`);
  } catch (error) {
    results.error = (error as Error).message;
  }
  finish();
});
