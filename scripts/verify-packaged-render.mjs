// Fails when the packaged Soren window has no rendered React root or when the
// renderer reports missing resources. Usage:
//   npm run verify:packaged
//   SOREN_PACKAGED_EXE="C:\path\Soren.exe" npm run verify:packaged
// Close other Soren instances first (single-instance lock).

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const exe = process.env.SOREN_PACKAGED_EXE ?? path.join(root, 'release', 'win-unpacked', 'Soren.exe');
const port = Number(process.env.SOREN_CDP_PORT ?? 9333);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

if (!fs.existsSync(exe)) {
  console.error(`Packaged executable not found: ${exe} (run npm run dist first).`);
  process.exit(1);
}

const child = spawn(exe, [`--remote-debugging-port=${port}`], { cwd: root, stdio: 'ignore' });
function stopApp() {
  try {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      process.kill(-child.pid, 'SIGTERM');
    }
  } catch {
    // Already gone.
  }
}

let socket;
try {
  let target = null;
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline && !target) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (response.ok) {
        target = (await response.json()).find((entry) => entry.type === 'page');
      }
    } catch {
      // DevTools endpoint not ready yet.
    }
    if (!target) await sleep(300);
  }
  if (!target) throw new Error(`DevTools endpoint did not expose a page on port ${port}`);

  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });

  let nextId = 0;
  const pending = new Map();
  const events = [];
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id) {
      const resolve = pending.get(message.id);
      if (resolve) {
        pending.delete(message.id);
        resolve(message.result);
      }
    } else {
      events.push(message);
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const id = ++nextId;
      pending.set(id, resolve);
      socket.send(JSON.stringify({ id, method, params }));
    });

  await send('Runtime.enable');
  await send('Log.enable');
  await send('Network.enable');
  await send('Page.enable');
  await send('Page.reload', { ignoreCache: true });
  await sleep(4_000);

  const evaluated = await send('Runtime.evaluate', {
    expression: `JSON.stringify({
      rootChildren: document.getElementById('root')?.children.length ?? -1,
      url: location.href,
      title: document.title,
      scripts: [...document.scripts].map((s) => s.src),
      bodyText: (document.body?.innerText || '').slice(0, 120)
    })`,
    returnByValue: true,
  });
  const dom = JSON.parse(evaluated.result.value);

  // Phase 7: open the Network App and exercise every tab; errors are collected below.
  await send('Runtime.evaluate', {
    expression: `(() => {
      const dock = document.querySelector('button[data-dock-btn="true"][data-dock-key="app:network"]');
      if (dock) dock.click();
      return Boolean(dock);
    })()`,
    returnByValue: true,
  });
  await sleep(1_500);
  const networkWindow = await send('Runtime.evaluate', {
    expression: `JSON.stringify({
      open: Boolean(document.querySelector('[data-testid="network-window"]')),
      meteredNote: Boolean(document.querySelector('[data-testid="metered-connection-note"]'))
    })`,
    returnByValue: true,
  });
  const network = JSON.parse(networkWindow.result.value);
  for (const tab of ['trends', 'outages', 'log', 'settings', 'measure']) {
    await send('Runtime.evaluate', {
      expression: `(() => { const b = document.querySelector('[data-testid="network-tab-${tab}"]'); if (b) b.click(); return Boolean(b); })()`,
      returnByValue: true,
    });
    await sleep(300);
  }
  await send('Runtime.evaluate', {
    expression: `(() => { const dock = document.querySelector('button[data-dock-btn="true"][data-dock-key="app:console"]'); if (dock) dock.click(); return Boolean(dock); })()`,
    returnByValue: true,
  });
  await sleep(1_200);
  const consoleScreen = await send('Runtime.evaluate', {
    expression: `JSON.stringify({ open: Boolean(document.querySelector('[data-testid="console-window"]')) })`,
    returnByValue: true,
  });
  const consoleUi = JSON.parse(consoleScreen.result.value);
  const failedResources = events
    .filter((entry) => entry.method === 'Network.loadingFailed')
    .map((entry) => ({ type: entry.params?.type, error: entry.params?.errorText }));
  const exceptions = events
    .filter((entry) => entry.method === 'Runtime.exceptionThrown')
    .map((entry) => entry.params?.exceptionDetails?.text);
  const consoleErrors = events
    .filter((entry) => entry.method === 'Log.entryAdded' && entry.params?.entry?.level === 'error')
    .map((entry) => entry.params.entry.text);

  console.log(JSON.stringify({ exe, dom, network, consoleUi, failedResources, exceptions, consoleErrors }, null, 2));

  const problems = [];
  if (dom.rootChildren < 1) problems.push(`React root has ${dom.rootChildren} children`);
  if (!network.open) problems.push('Network window did not open');
  if (!network.meteredNote) problems.push('Metered-connection note missing');
  if (!consoleUi.open) problems.push('Console window did not open');
  if (failedResources.length) problems.push(`${failedResources.length} failed resource request(s)`);
  if (exceptions.length) problems.push(`${exceptions.length} renderer exception(s)`);
  if (consoleErrors.length) problems.push(`${consoleErrors.length} console error(s)`);
  if (problems.length) {
    console.error(`PACKAGED RENDER FAILED: ${problems.join('; ')}`);
    process.exitCode = 1;
  } else {
    console.log('PACKAGED RENDER OK');
  }
} catch (error) {
  console.error(`PACKAGED RENDER FAILED: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  if (socket && socket.readyState === WebSocket.OPEN) socket.close();
  stopApp();
}
