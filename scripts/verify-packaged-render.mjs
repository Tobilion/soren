// Fails when the packaged Soren window has no rendered React root, when the
// renderer reports missing resources, or when the real Console project path
// (picker -> persisted registry -> dev server -> Stop -> quit) fails.
//
// Usage:
//   npm run verify:packaged
//   SOREN_PACKAGED_EXE="C:\path\Soren.exe" npm run verify:packaged
// Close other Soren instances first (single-instance lock).

import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const exe = process.env.SOREN_PACKAGED_EXE ?? path.join(root, 'release', 'win-unpacked', 'Soren.exe');
const port = Number(process.env.SOREN_CDP_PORT ?? 9333);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

if (!fs.existsSync(exe)) {
  console.error(`Packaged executable not found: ${exe} (run npm run dist first).`);
  process.exit(1);
}

// Throwaway project used by the packaged Console path. It never lives in the repo.
const e2eRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-console-e2e-'));
const projectDir = path.join(e2eRoot, 'soren-e2e-app');
fs.mkdirSync(projectDir, { recursive: true });
fs.writeFileSync(
  path.join(projectDir, 'package.json'),
  JSON.stringify(
    {
      name: 'soren-e2e-app',
      private: true,
      scripts: { dev: 'node dev-server.js' },
    },
    null,
    2,
  ),
);
fs.writeFileSync(
  path.join(projectDir, 'dev-server.js'),
  [
    "const fs = require('node:fs');",
    "const http = require('node:http');",
    "fs.writeFileSync('soren-e2e.pid', String(process.pid));",
    "const server = http.createServer((_req, res) => res.end('ok'));",
    "server.listen(0, '127.0.0.1', () => {",
    "  fs.writeFileSync('soren-e2e.port', String(server.address().port));",
    "  console.log('soren-e2e-ready');",
    '});',
    'setInterval(() => undefined, 60_000);',
    '',
  ].join('\n'),
);
const pidFile = path.join(projectDir, 'soren-e2e.pid');
const portFile = path.join(projectDir, 'soren-e2e.port');

const child = spawn(exe, [`--remote-debugging-port=${port}`], {
  cwd: root,
  stdio: 'ignore',
  env: { ...process.env, SOREN_E2E_PICK_FOLDER: projectDir },
});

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

function psJson(script) {
  try {
    const output = execFileSync(
      'powershell',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { encoding: 'utf8', windowsHide: true, timeout: 20_000 },
    ).trim();
    if (!output) return [];
    const parsed = JSON.parse(output);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return [];
  }
}

function processSnapshot() {
  return psJson(
    'Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name | ConvertTo-Json -Compress',
  );
}

function processTree(rootPid, snapshot) {
  const ids = new Set([rootPid]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const entry of snapshot) {
      const pid = Number(entry.ProcessId);
      const parent = Number(entry.ParentProcessId);
      if (ids.has(parent) && !ids.has(pid)) {
        ids.add(pid);
        changed = true;
      }
    }
  }
  return [...ids];
}

function listeningFor(pids) {
  const listeners = psJson(
    'Get-NetTCPConnection -State Listen | Select-Object OwningProcess,LocalAddress,LocalPort | ConvertTo-Json -Compress',
  );
  return listeners
    .filter((entry) => pids.includes(Number(entry.OwningProcess)))
    .map((entry) => ({
      pid: Number(entry.OwningProcess),
      address: entry.LocalAddress,
      port: Number(entry.LocalPort),
    }));
}

function isAlive(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === 'EPERM';
  }
}

async function waitForFile(file, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8').trim();
    await sleep(100);
  }
  return null;
}

async function waitForListener(pid, expectedPort, expected, timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const found = listeningFor([pid]).some((entry) => entry.port === expectedPort);
    if (found === expected) return true;
    await sleep(200);
  }
  return false;
}

let socket;
let gracefulClose = false;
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
  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (result?.exceptionDetails) {
      throw new Error(result.exceptionDetails.text ?? 'renderer evaluation failed');
    }
    return result?.result?.value;
  };
  const click = (selector) =>
    evaluate(
      `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`,
    );
  const waitFor = async (expression, timeoutMs = 15_000) => {
    const until = Date.now() + timeoutMs;
    while (Date.now() < until) {
      if (await evaluate(expression)) return true;
      await sleep(200);
    }
    return false;
  };

  await send('Runtime.enable');
  await send('Log.enable');
  await send('Network.enable');
  await send('Page.enable');
  await send('Page.reload', { ignoreCache: true });
  await sleep(4_000);

  const dom = JSON.parse(
    await evaluate(`JSON.stringify({
      rootChildren: document.getElementById('root')?.children.length ?? -1,
      url: location.href,
      title: document.title,
      scripts: [...document.scripts].map((s) => s.src),
      bodyText: (document.body?.innerText || '').slice(0, 120)
    })`),
  );

  // Phase 7: open the Network App and exercise every tab; errors are collected below.
  await evaluate(
    `(() => {
      const dock = document.querySelector('button[data-dock-btn="true"][data-dock-key="app:network"]');
      if (dock) dock.click();
      return Boolean(dock);
    })()`,
  );
  await sleep(1_500);
  const network = JSON.parse(
    await evaluate(`JSON.stringify({
      open: Boolean(document.querySelector('[data-testid="network-window"]')),
      meteredNote: Boolean(document.querySelector('[data-testid="metered-connection-note"]'))
    })`),
  );
  for (const tab of ['trends', 'outages', 'log', 'settings', 'measure']) {
    await click(`[data-testid="network-tab-${tab}"]`);
    await sleep(300);
  }

  // Phase 8: real Console project registry + run + stop + quit.
  await evaluate(
    `(() => {
      const dock = document.querySelector('button[data-dock-btn="true"][data-dock-key="app:console"]');
      if (dock) dock.click();
      return Boolean(dock);
    })()`,
  );
  await sleep(1_200);
  const consoleUi = {
    open: await waitFor(
      `Boolean(document.querySelector('[data-testid="console-window"]'))`,
      15_000,
    ),
  };

  const added = await click('[data-testid="console-project-add"]');
  const projectVisible = await waitFor(
    `Boolean(document.querySelector('[data-testid="console-project-item-soren-e2e-app"]'))`,
    15_000,
  );
  // A previous run can leave a same-named entry behind (different temp path);
  // the newest entry is the last matching span and its id is the run target.
  const projectId = await evaluate(
    `(() => {
      const items = [...document.querySelectorAll('[data-testid^="console-project-item-"]')]
        .filter((el) => (el.textContent || '').trim() === 'soren-e2e-app');
      const last = items.at(-1);
      return last ? last.getAttribute('data-testid').replace('console-project-item-', '') : null;
    })()`,
  );
  const phrase = `start the dev server for ${projectId ?? 'soren-e2e-app'}`;
  const typed = await evaluate(
    `(() => {
      const input = document.querySelector('[data-testid="console-command-input"]');
      if (!input) return false;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, ${JSON.stringify(phrase)});
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`,
  );
  await click('[data-testid="console-interpret-btn"]');
  const planVisible = await waitFor(
    `Boolean(document.querySelector('[data-testid="console-low-run-btn"]'))`,
    15_000,
  );

  if (fs.existsSync(pidFile)) fs.rmSync(pidFile);
  if (fs.existsSync(portFile)) fs.rmSync(portFile);
  await click('[data-testid="console-low-run-btn"]');
  const running = await waitFor(
    `Boolean(document.querySelector('[data-testid="console-running-badge"]'))`,
    10_000,
  );
  const firstPid = Number((await waitForFile(pidFile, 15_000)) ?? 0);
  const firstPort = Number((await waitForFile(portFile, 15_000)) ?? 0);
  const firstListener = firstPid && firstPort
    ? await waitForListener(firstPid, firstPort, true)
    : false;
  const outputReady = await waitFor(
    `(document.querySelector('[data-testid="console-output-panel"]')?.innerText || '').includes('soren-e2e-ready')`,
    10_000,
  );
  await click('[data-testid="console-stop-btn"]');
  const stopped = await waitFor(
    `!document.querySelector('[data-testid="console-stop-btn"]')`,
    15_000,
  );
  await sleep(800);
  const firstPidGone = !isAlive(firstPid);
  const firstListenerGone = firstPid && firstPort
    ? await waitForListener(firstPid, firstPort, false)
    : false;

  // Start again, then quit Soren gracefully and prove the child tree is gone.
  if (fs.existsSync(pidFile)) fs.rmSync(pidFile);
  if (fs.existsSync(portFile)) fs.rmSync(portFile);
  await click('[data-testid="console-low-run-btn"]');
  const runningAgain = await waitFor(
    `Boolean(document.querySelector('[data-testid="console-running-badge"]'))`,
    10_000,
  );
  const secondPid = Number((await waitForFile(pidFile, 15_000)) ?? 0);
  const secondPort = Number((await waitForFile(portFile, 15_000)) ?? 0);
  const secondListener = secondPid && secondPort
    ? await waitForListener(secondPid, secondPort, true)
    : false;
  const snapshot = processSnapshot();
  const tree = processTree(child.pid, snapshot);
  const listenersWhileRunning = listeningFor(tree);

  gracefulClose = true;
  socket.send(JSON.stringify({ id: ++nextId, method: 'Browser.close' }));
  const exitDeadline = Date.now() + 20_000;
  while (Date.now() < exitDeadline && isAlive(child.pid)) await sleep(300);
  const appExited = !isAlive(child.pid);
  await sleep(2_000);
  const secondPidGone = !isAlive(secondPid);
  const secondListenerGone = secondPid && secondPort
    ? await waitForListener(secondPid, secondPort, false)
    : false;
  const listenersAfterQuit = listeningFor(tree);

  const failedResources = events
    .filter((entry) => entry.method === 'Network.loadingFailed')
    .map((entry) => ({ type: entry.params?.type, error: entry.params?.errorText }));
  const exceptions = events
    .filter((entry) => entry.method === 'Runtime.exceptionThrown')
    .map((entry) => entry.params?.exceptionDetails?.text);
  const consoleErrors = events
    .filter((entry) => entry.method === 'Log.entryAdded' && entry.params?.entry?.level === 'error')
    .map((entry) => entry.params.entry.text);

  const consoleRun = {
    added,
    projectVisible,
    projectId,
    typed,
    planVisible,
    running,
    firstPid,
    firstPort,
    firstListener,
    outputReady,
    stopped,
    firstPidGone,
    firstListenerGone,
    runningAgain,
    secondPid,
    secondPort,
    secondListener,
    appExited,
    secondPidGone,
    secondListenerGone,
    listenersWhileRunning,
    listenersAfterQuit,
  };
  console.log(
    JSON.stringify(
      { exe, dom, network, consoleUi, consoleRun, failedResources, exceptions, consoleErrors },
      null,
      2,
    ),
  );

  const unexpectedListeners = listenersWhileRunning.filter(
    (listener) =>
      !(listener.address === '127.0.0.1' && listener.port === port) &&
      !(listener.pid === secondPid && listener.port === secondPort),
  );
  const problems = [];
  if (dom.rootChildren < 1) problems.push(`React root has ${dom.rootChildren} children`);
  if (!network.open) problems.push('Network window did not open');
  if (!network.meteredNote) problems.push('Metered-connection note missing');
  if (!consoleUi.open) problems.push('Console window did not open');
  if (!added) problems.push('Console add-project button missing');
  if (!projectVisible || !projectId) problems.push('Registered project did not appear in Console');
  if (!typed || !planVisible) problems.push('Console plan card did not appear');
  if (!running || !firstPid) problems.push('Dev server did not start from the Console UI');
  if (!firstListener) problems.push(`Dev server ${firstPid} did not listen on port ${firstPort}`);
  if (!outputReady) problems.push('Dev server output did not stream into the Console');
  if (!stopped) problems.push('Console Stop did not finish the run');
  if (!firstPidGone) problems.push(`Dev server process ${firstPid} survived Stop`);
  if (!firstListenerGone) problems.push(`Dev server port ${firstPort} stayed open after Stop`);
  if (!runningAgain || !secondPid) problems.push('Second dev-server run did not start');
  if (!secondListener) problems.push(`Second dev server ${secondPid} did not listen`);
  if (!appExited) problems.push('Soren did not exit after Browser.close');
  if (!secondPidGone) problems.push(`Dev server process ${secondPid} survived app quit`);
  if (!secondListenerGone) problems.push(`Dev server port ${secondPort} stayed open after app quit`);
  if (unexpectedListeners.length) {
    problems.push(`Unexpected listening sockets: ${JSON.stringify(unexpectedListeners)}`);
  }
  if (listenersAfterQuit.length) {
    problems.push(`Listening sockets survived quit: ${JSON.stringify(listenersAfterQuit)}`);
  }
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
  if (!gracefulClose || isAlive(child.pid)) stopApp();
  fs.rmSync(e2eRoot, { recursive: true, force: true });
}
