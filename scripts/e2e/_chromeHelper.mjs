import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

export const BASE_URL = process.env.SOREN_E2E_URL || 'http://localhost:3000';

export function pw(args, timeoutMs = 25_000) {
  return execFileSync('playwright-cli', args, {
    encoding: 'utf8',
    timeout: timeoutMs,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

export function runCode(fnSource, timeoutMs = 40_000) {
  const out = pw(['run-code', fnSource], timeoutMs);
  const marker = 'SOREN_P35_JSON:';
  const idx = out.indexOf(marker);
  if (idx === -1) {
    throw new Error(`Missing SOREN_P35_JSON marker:\n${out}`);
  }
  const tail = out.slice(idx + marker.length).trim();
  const line = tail.split('\n')[0] ?? '';
  const unescaped = line.endsWith('"')
    ? line.slice(0, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\')
    : line;
  return JSON.parse(unescaped);
}

export function openSoren(width = 1440, height = 900) {
  pw(['open', '--browser=chromium', `${BASE_URL}/?autostart=1`]);
  pw(['resize', String(width), String(height)]);
}

export function assertNoFatalConsoleErrors() {
  const conOut = pw(['console']);
  const bad = conOut
    .split('\n')
    .filter((l) => /\berror\b/i.test(l))
    .filter((l) => !/favicon\.ico|WebGL|swiftshader|ws:|WebSocket/i.test(l));
  assert.equal(bad.length, 0, `Unexpected console errors:\n${bad.join('\n')}`);
}

export function cleanupBrowser() {
  for (const cmd of [['close'], ['kill-all']]) {
    try {
      pw(cmd, 8000);
    } catch {
      // already closed
    }
  }
}
