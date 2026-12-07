// Fails when the packaged Soren window has no rendered React root, when the
// renderer reports missing resources, or when the real Console project path
// (picker -> persisted registry -> dev server -> Stop -> quit) fails.
//
// Usage:
//   npm run verify:packaged
//   SOREN_PACKAGED_EXE="C:\path\Soren.exe" npm run verify:packaged
// Close other Soren instances first (single-instance lock).

import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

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
const userDataDir = path.join(e2eRoot, 'user-data');
fs.mkdirSync(projectDir, { recursive: true });
fs.mkdirSync(userDataDir, { recursive: true });

// Phase 9: a throwaway StudyFlash-shaped database with deterministic rows. The
// packaged app imports it through the same read-only copy path a real user gets.
const studyFlashDb = path.join(e2eRoot, 'studyflash-e2e.db');
writeStudyFlashFixture(studyFlashDb);
const studyFlashHashBefore = sha256File(studyFlashDb);

function sha256File(file) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function findInTree(dir, needle) {
  if (!fs.existsSync(dir)) return [];
  const hits = [];
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (entry.isFile()) {
        try {
          if (fs.readFileSync(full, 'utf8').includes(needle)) hits.push(full);
        } catch {
          // Binary or unreadable files cannot contain a plain-text key.
        }
      }
    }
  }
  return hits;
}

function writeStudyFlashFixture(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    CREATE TABLE years (id INTEGER PRIMARY KEY, label TEXT NOT NULL);
    CREATE TABLE semesters (id INTEGER PRIMARY KEY, year_id INTEGER NOT NULL, label TEXT NOT NULL);
    CREATE TABLE courses (id INTEGER PRIMARY KEY, semester_id INTEGER NOT NULL, name TEXT NOT NULL, code TEXT DEFAULT '');
    CREATE TABLE topics (id INTEGER PRIMARY KEY, course_id INTEGER NOT NULL, name TEXT NOT NULL, notes_link TEXT);
    CREATE TABLE flashcards (
      id INTEGER PRIMARY KEY, topic_id INTEGER NOT NULL, question TEXT NOT NULL, answer TEXT NOT NULL,
      ease_factor REAL NOT NULL, interval REAL NOT NULL, repetitions INTEGER NOT NULL,
      due_date TEXT NOT NULL, created_at TEXT NOT NULL
    );
    CREATE TABLE review_logs (
      id INTEGER PRIMARY KEY, flashcard_id INTEGER NOT NULL, reviewed_at TEXT NOT NULL,
      quality_rating INTEGER NOT NULL
    );
    CREATE TABLE study_sessions (
      id INTEGER PRIMARY KEY, course_id INTEGER, started_at TEXT NOT NULL,
      duration_min REAL NOT NULL, kind TEXT NOT NULL
    );
    INSERT INTO years (id, label) VALUES (1, '200 Level');
    INSERT INTO semesters (id, year_id, label) VALUES (1, 1, 'Alpha');
    INSERT INTO courses (id, semester_id, name, code) VALUES (1, 1, 'CSC 301', 'CSC301');
    INSERT INTO topics (id, course_id, name, notes_link) VALUES (1, 1, 'Data Structures', 'notes://data-structures');
    INSERT INTO flashcards (id, topic_id, question, answer, ease_factor, interval, repetitions, due_date, created_at)
      VALUES (1, 1, 'What is a stack?', 'LIFO structure', 2.5, 6, 2, '2026-01-01 09:00:00', '2025-12-01 09:00:00');
    INSERT INTO flashcards (id, topic_id, question, answer, ease_factor, interval, repetitions, due_date, created_at)
      VALUES (2, 1, 'What is a queue?', 'FIFO structure', 2.3, 3, 1, '2026-01-01 09:00:00', '2025-12-01 09:00:00');
    INSERT INTO flashcards (id, topic_id, question, answer, ease_factor, interval, repetitions, due_date, created_at)
      VALUES (3, 1, 'What is a hash table?', 'Key-value map with hashing', 2.1, 1, 1, '2026-01-01 09:00:00', '2025-12-01 09:00:00');
    INSERT INTO review_logs (id, flashcard_id, reviewed_at, quality_rating)
      VALUES (1, 1, '2025-12-20 10:00:00', 2);
    INSERT INTO review_logs (id, flashcard_id, reviewed_at, quality_rating)
      VALUES (2, 2, '2025-12-21 10:00:00', 2);
    INSERT INTO review_logs (id, flashcard_id, reviewed_at, quality_rating)
      VALUES (3, 3, '2025-12-22 10:00:00', 0);
    INSERT INTO study_sessions (id, course_id, started_at, duration_min, kind)
      VALUES (1, 1, '2025-12-20 09:00:00', 25, 'work');
  `);
  db.close();
}

function readFlashcardsCounts(file) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const count = (table) => db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count;
    return {
      nodes: count('flashcards_nodes'),
      cards: count('flashcards_cards'),
      reviews: count('flashcards_reviews'),
      sessions: count('flashcards_legacy_sessions'),
    };
  } finally {
    db.close();
  }
}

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

// Phase 10: the throwaway project becomes a git repo with one commit, one
// runtime-generated fake AWS key in a tracked source file, and a log that the
// committed .gitignore excludes. No real secret is ever written.
const fakeAwsKey = `AKIA${randomBytes(8).toString('hex').toUpperCase()}`;
const logFile = path.join(projectDir, 'app.log');
fs.mkdirSync(path.join(projectDir, 'src'), { recursive: true });
fs.writeFileSync(path.join(projectDir, '.gitignore'), '*.log\n');
fs.writeFileSync(
  path.join(projectDir, 'src', 'config.ts'),
  `export const AWS_ACCESS_KEY_ID = '${fakeAwsKey}';\n`,
);
fs.writeFileSync(
  logFile,
  [
    'Error: listen EADDRINUSE: address already in use :::3000',
    'something odd happened',
    '',
  ].join('\n'),
);
const gitEnv = {
  ...process.env,
  GIT_AUTHOR_NAME: 'Soren E2E',
  GIT_AUTHOR_EMAIL: 'e2e@soren.invalid',
  GIT_COMMITTER_NAME: 'Soren E2E',
  GIT_COMMITTER_EMAIL: 'e2e@soren.invalid',
};
execFileSync('git', ['init'], { cwd: projectDir, env: gitEnv, stdio: 'ignore' });
execFileSync('git', ['checkout', '-b', 'main'], { cwd: projectDir, env: gitEnv, stdio: 'ignore' });
execFileSync(
  'git',
  ['add', '.gitignore', 'package.json', 'dev-server.js', 'src/config.ts'],
  { cwd: projectDir, env: gitEnv, stdio: 'ignore' },
);
execFileSync('git', ['commit', '-m', 'e2e initial commit'], {
  cwd: projectDir,
  env: gitEnv,
  stdio: 'ignore',
});

// Phase 10: a dummy listener owned by this verification script. The Port
// Manager is only ever asked to stop this process, never a real service.
const dummyScript = path.join(e2eRoot, 'dummy-server.js');
const dummyPortFile = path.join(e2eRoot, 'dummy-port.txt');
fs.writeFileSync(
  dummyScript,
  [
    "const fs = require('node:fs');",
    "const http = require('node:http');",
    'const server = http.createServer((_req, res) => res.end("dummy"));',
    "server.listen(0, '127.0.0.1', () => {",
    '  fs.writeFileSync(process.argv[2], String(server.address().port));',
    '});',
    '',
  ].join('\n'),
);
let dummyChild = spawn(process.execPath, [dummyScript, dummyPortFile], {
  stdio: 'ignore',
  windowsHide: true,
});

const child = spawn(exe, [`--remote-debugging-port=${port}`], {
  cwd: root,
  stdio: 'ignore',
  env: {
    ...process.env,
    SOREN_E2E_PICK_FOLDER: projectDir,
    SOREN_E2E_PICK_LOG_FILE: logFile,
    SOREN_E2E_USER_DATA: userDataDir,
    SOREN_E2E_STUDYFLASH: studyFlashDb,
  },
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

function stopDummy() {
  try {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/PID', String(dummyChild.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      dummyChild.kill('SIGTERM');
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

  const openApp = async (appId, label) => {
    const direct = await evaluate(`(() => {
      const button = document.querySelector('button[data-dock-btn="true"][data-dock-key="app:${appId}"]');
      if (!button) return false;
      button.click();
      return true;
    })()`);
    if (direct) return true;
    await click('[data-testid="dock-overflow-btn"]');
    await sleep(200);
    return evaluate(`(() => {
      const item = [...document.querySelectorAll('[data-testid="dock-overflow-popover"] button')]
        .find((button) => (button.textContent || '').trim() === ${JSON.stringify(label)});
      if (!item) return false;
      item.click();
      return true;
    })()`);
  };

  const clickInApp = (appId, text) =>
    evaluate(`(() => {
      const root = document.querySelector('section[data-app-id="${appId}"]');
      const button = root
        ? [...root.querySelectorAll('button')].find((item) => (item.textContent || '').trim() === ${JSON.stringify(text)})
        : null;
      if (!button) return false;
      button.click();
      return true;
    })()`);

  const appText = (appId) =>
    evaluate(
      `document.querySelector('section[data-app-id="${appId}"]')?.innerText || ''`,
    );

  await send('Runtime.enable');
  await send('Log.enable');
  await send('Network.enable');
  await send('Page.enable');
  await send('Page.reload', { ignoreCache: true });
  // Wait for React to mount instead of assuming a fixed startup time; a cold
  // packaged launch can exceed the old 4 s sleep on a busy machine.
  const rootMounted = await waitFor(
    `(document.getElementById('root')?.children.length ?? 0) > 0`,
    20_000,
  );
  if (!rootMounted) throw new Error('React root did not mount within 20 s');
  await sleep(1_000);

  const dom = JSON.parse(
    await evaluate(`JSON.stringify({
      rootChildren: document.getElementById('root')?.children.length ?? -1,
      url: location.href,
      title: document.title,
      scripts: [...document.scripts].map((s) => s.src),
      bodyText: (document.body?.innerText || '').slice(0, 120)
    })`),
  );

  // Phase 8h: the Soren TopBar is the native title bar. Prove it is present,
  // reserves room for the OS window controls, and that the outer-window
  // maximize IPC works (native double-click is provided by the drag region).
  const chrome = JSON.parse(
    await evaluate(`JSON.stringify((() => {
      const bar = document.querySelector('[data-testid="soren-topbar"]');
      const right = document.querySelector('[data-topbar-right="true"]');
      const dock = document.querySelector('[data-testid="soren-dock"]');
      if (!bar) return { topbar: false };
      const style = getComputedStyle(bar);
      return {
        topbar: true,
        height: bar.getBoundingClientRect().height,
        paddingLeft: parseFloat(style.paddingLeft) || 0,
        paddingRight: parseFloat(style.paddingRight) || 0,
        drag: style.getPropertyValue('-webkit-app-region') || (style.webkitAppRegion || ''),
        rightEdge: right ? right.getBoundingClientRect().right : 0,
        viewport: window.innerWidth,
        dock: Boolean(dock),
        dockVisibility: dock ? dock.getAttribute('data-dock-visibility') : null,
      };
    })())`),
  );
  const outerBefore = await evaluate(`window.soren.invoke('window:state', {})`);
  const outerToggled = await evaluate(`window.soren.invoke('window:toggleMaximize', {})`);
  await sleep(500);
  const outerRestored = await evaluate(`window.soren.invoke('window:toggleMaximize', {})`);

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

  // Phase 8h: keyboard-only composer path. Shift+Enter must insert a newline;
  // Enter must send without clicking the button.
  const composerFocused = await evaluate(`(() => {
    const input = document.querySelector('[data-testid="console-command-input"]');
    if (!input) return false;
    input.focus();
    return document.activeElement === input;
  })()`);
  await send('Input.insertText', { text: 'keyboard check' });
  await send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'Enter',
    code: 'Enter',
    windowsVirtualKeyCode: 13,
    nativeVirtualKeyCode: 13,
    modifiers: 8,
  });
  await send('Input.dispatchKeyEvent', {
    type: 'char',
    key: 'Enter',
    code: 'Enter',
    text: '\r',
    unmodifiedText: '\r',
    windowsVirtualKeyCode: 13,
    nativeVirtualKeyCode: 13,
    modifiers: 8,
  });
  await send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Enter',
    code: 'Enter',
    windowsVirtualKeyCode: 13,
    nativeVirtualKeyCode: 13,
    modifiers: 8,
  });
  const shiftNewline = await evaluate(`(() => {
    const input = document.querySelector('[data-testid="console-command-input"]');
    return Boolean(input && input.value.includes('\\n'));
  })()`);
  await send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'Enter',
    code: 'Enter',
    windowsVirtualKeyCode: 13,
    nativeVirtualKeyCode: 13,
  });
  await send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Enter',
    code: 'Enter',
    windowsVirtualKeyCode: 13,
    nativeVirtualKeyCode: 13,
  });
  const keyboardSent = await waitFor(
    `(() => {
      const input = document.querySelector('[data-testid="console-command-input"]');
      if (!input || input.value !== '') return false;
      return [...document.querySelectorAll('[data-message-kind="text"]')].some(
        (el) => (el.textContent || '').includes('keyboard check'),
      );
    })()`,
    10_000,
  );

  const phrase = 'run the site';
  const typed = await evaluate(
    `(() => {
      const input = document.querySelector('[data-testid="console-command-input"]');
      if (!input) return false;
      const proto = input.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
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

  // Phase 8h: maximize the Console workspace window, then switch the Dock
  // between Always / Auto-hide / Hidden and prove the window inset follows.
  const readDock = async () =>
    JSON.parse(
      await evaluate(`JSON.stringify((() => {
        const dock = document.querySelector('[data-testid="soren-dock"]');
        return {
          present: Boolean(dock),
          visibility: dock ? dock.getAttribute('data-dock-visibility') : null,
          revealed: dock ? dock.getAttribute('data-dock-revealed') : null,
          hoverZone: Boolean(document.querySelector('[data-testid="dock-hover-zone"]')),
        };
      })())`),
    );
  const readConsoleRect = async () =>
    JSON.parse(
      await evaluate(`JSON.stringify((() => {
        const win = document.querySelector('section[data-app-id="console"]');
        if (!win) return null;
        const rect = win.getBoundingClientRect();
        return {
          top: rect.top,
          bottom: rect.bottom,
          height: rect.height,
          viewport: window.innerHeight,
        };
      })())`),
    );
  const setDockVisibility = async (label) => {
    const clicked = await evaluate(`(() => {
      const group = document.querySelector('[data-testid="settings-dock-visibility"] [role="radiogroup"]');
      const btn = group
        ? [...group.querySelectorAll('button[role="radio"]')].find(
            (b) => (b.textContent || '').trim() === ${JSON.stringify(label)},
          )
        : null;
      btn?.click();
      return Boolean(btn);
    })()`);
    await sleep(350);
    return clicked;
  };

  let maximizeResult = JSON.parse(
    await evaluate(`JSON.stringify((() => {
      const win = document.querySelector('section[data-app-id="console"]');
      const btn = win
        ? [...win.querySelectorAll('button')].find((b) =>
            /^(Maximize|Restore) window/.test(b.getAttribute('aria-label') || ''),
          )
        : null;
      if (!btn) return { clicked: false, already: false };
      const already = (btn.getAttribute('aria-label') || '').startsWith('Restore');
      if (!already) btn.click();
      return { clicked: true, already };
    })())`),
  );
  if (maximizeResult.already) {
    // A restored layout can start fullscreen with stale pixel geometry. Restore
    // it first, then maximize through the UI so the canvas inset is applied.
    await sleep(300);
    const maximizedAfterRestore = await evaluate(`(() => {
      const win = document.querySelector('section[data-app-id="console"]');
      const btn = win
        ? [...win.querySelectorAll('button')].find((b) =>
            (b.getAttribute('aria-label') || '').startsWith('Maximize window'),
          )
        : null;
      btn?.click();
      return Boolean(btn);
    })()`);
    maximizeResult = { ...maximizeResult, maximizedAfterRestore };
  }
  await sleep(450);
  const consoleRectAlways = await readConsoleRect();

  const settingsOpened = await openApp('settings', 'Settings');
  const settingsReady = await waitFor(
    `Boolean(document.querySelector('nav[aria-label="Settings sections"]'))`,
    10_000,
  );
  const layoutNavClicked = await evaluate(`(() => {
    const nav = document.querySelector('nav[aria-label="Settings sections"]');
    const btn = nav
      ? [...nav.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === 'Layout')
      : null;
    btn?.click();
    return Boolean(btn);
  })()`);
  const dockSettingsVisible = await waitFor(
    `Boolean(document.querySelector('[data-testid="settings-dock-visibility"]'))`,
    10_000,
  );

  const autoHideClicked = await setDockVisibility('Auto-hide');
  const dockAutoHide = await readDock();
  const consoleRectAutoHide = await readConsoleRect();

  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 8, y: 8, button: 'none' });
  const focusReveal = await evaluate(`(() => {
    const btn = document.querySelector('[data-testid="soren-dock"] button');
    if (!btn) return false;
    btn.focus();
    return true;
  })()`);
  const focusRevealed = await waitFor(
    `document.querySelector('[data-testid="soren-dock"]')?.getAttribute('data-dock-revealed') === 'true'`,
    3000,
  );
  const dockFocusRevealed = await readDock();

  const dockBlurred = await evaluate(`(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    return true;
  })()`);
  const blurHidden = await waitFor(
    `document.querySelector('[data-testid="soren-dock"]')?.getAttribute('data-dock-revealed') === 'false'`,
    3000,
  );
  const dockAfterBlur = await readDock();

  const hoverPoint = JSON.parse(
    await evaluate(
      `JSON.stringify({ x: Math.round(window.innerWidth / 2), y: window.innerHeight - 4 })`,
    ),
  );
  const hoverDispatched = await evaluate(`(() => {
    const zone = document.querySelector('[data-testid="dock-hover-zone"]');
    return Boolean(zone);
  })()`);
  await send('Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x: hoverPoint.x,
    y: hoverPoint.y,
    button: 'none',
  });
  const hoverRevealed = await waitFor(
    `document.querySelector('[data-testid="soren-dock"]')?.getAttribute('data-dock-revealed') === 'true'`,
    3000,
  );
  const dockHoverRevealed = await readDock();
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 8, y: 8, button: 'none' });

  const hiddenClicked = await setDockVisibility('Hidden');
  const dockHidden = await readDock();
  const consoleRectHidden = await readConsoleRect();

  const alwaysClicked = await setDockVisibility('Always show');
  const dockAlways = await readDock();
  const consoleRectRestored = await readConsoleRect();

  // Phase 8h: cycle all three themes while the overlay hook is active and
  // confirm each one applies distinct token colors without renderer errors.
  const initialTheme = await evaluate(
    `document.documentElement.getAttribute('data-theme') || ''`,
  );
  const appearanceNavClicked = await evaluate(`(() => {
    const nav = document.querySelector('nav[aria-label="Settings sections"]');
    const btn = nav
      ? [...nav.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === 'Appearance')
      : null;
    btn?.click();
    return Boolean(btn);
  })()`);
  const themeCardsReady = await waitFor(
    `document.querySelectorAll('[data-theme-card]').length >= 3`,
    10_000,
  );
  const themes = [];
  for (const themeId of ['cream', 'graphite', 'midnight']) {
    const clicked = await evaluate(`(() => {
      const card = document.querySelector('[data-theme-card="${themeId}"]');
      card?.click();
      return Boolean(card);
    })()`);
    await sleep(250);
    const probe = JSON.parse(
      await evaluate(`JSON.stringify((() => {
        const body = getComputedStyle(document.body);
        return {
          clicked: ${clicked},
          theme: document.documentElement.getAttribute('data-theme') || '',
          bg: body.backgroundColor,
          text: body.color,
        };
      })())`),
    );
    themes.push(probe);
  }
  const themeRestored = await evaluate(`(() => {
    const card = document.querySelector('[data-theme-card="${initialTheme}"]');
    card?.click();
    return Boolean(card);
  })()`);
  await sleep(250);
  const themeAfterRestore = await evaluate(
    `document.documentElement.getAttribute('data-theme') || ''`,
  );

  const settingsClosed = await evaluate(`(() => {
    const win = document.querySelector('section[data-app-id="settings"]');
    const btn = win
      ? [...win.querySelectorAll('button')].find((b) =>
          (b.getAttribute('aria-label') || '').startsWith('Close window'),
        )
      : null;
    btn?.click();
    return Boolean(btn);
  })()`);
  await sleep(300);

  // Phase 9: open Flashcards, import the fixture through the real main-process
  // copy/dry-run/confirm path, then start a review and rate one card with the
  // keyboard. The throwaway userData database is checked after quit.
  const flashcardsDock = await openApp('flashcards', 'Flashcards');
  const flashcardsOpen = await waitFor(
    `Boolean(document.querySelector('[data-testid="flashcards-window"]'))`,
    15_000,
  );
  const libraryClicked = await evaluate(`(() => {
    const group = document.querySelector('[aria-label="Flashcards view"]');
    const btn = group
      ? [...group.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === 'Library')
      : null;
    btn?.click();
    return Boolean(btn);
  })()`);
  const importButton = await click('[data-testid="studyflash-import-open"]');
  const importPickReady = await waitFor(
    `Boolean(document.querySelector('[data-testid="studyflash-import-pick"]'))`,
    10_000,
  );
  const importPickClicked = await click('[data-testid="studyflash-import-pick"]');
  const importReportReady = await waitFor(
    `Boolean(document.querySelector('[data-testid="studyflash-import-report"]'))`,
    20_000,
  );
  const readCountTable = async (testId) =>
    JSON.parse(
      await evaluate(`JSON.stringify((() => {
        const root = document.querySelector('[data-testid="${testId}"]');
        const rows = root ? [...root.querySelectorAll('table tbody tr')] : [];
        return Object.fromEntries(rows.map((tr) => {
          const cells = [...tr.children].map((cell) => (cell.textContent || '').trim());
          return [cells[0], Number(cells[1])];
        }));
      })())`),
    );
  const reportCounts = await readCountTable('studyflash-import-report');
  const confirmFocused = await evaluate(`(() => {
    const btn = document.querySelector('[data-testid="studyflash-import-confirm"]');
    if (!btn) return false;
    btn.focus();
    return document.activeElement === btn;
  })()`);
  let confirmViaKeyboard = false;
  if (confirmFocused) {
    for (const type of ['keyDown', 'char', 'keyUp']) {
      await send('Input.dispatchKeyEvent', {
        type,
        key: 'Enter',
        code: 'Enter',
        ...(type === 'char' ? { text: '\r', unmodifiedText: '\r' } : {}),
        windowsVirtualKeyCode: 13,
        nativeVirtualKeyCode: 13,
      });
    }
    confirmViaKeyboard = await waitFor(
      `Boolean(document.querySelector('[data-testid="studyflash-import-result"]'))`,
      3_000,
    );
  }
  let confirmFallbackClicked = false;
  if (!confirmViaKeyboard) {
    confirmFallbackClicked = await click('[data-testid="studyflash-import-confirm"]');
  }
  const importResultReady = await waitFor(
    `Boolean(document.querySelector('[data-testid="studyflash-import-result"]'))`,
    20_000,
  );
  const importErrorText = await evaluate(
    `document.querySelector('[data-testid="studyflash-import-error"]')?.innerText || ''`,
  );
  const resultCounts = await readCountTable('studyflash-import-result');
  const resultText = await evaluate(
    `document.querySelector('[data-testid="studyflash-import-result"]')?.innerText || ''`,
  );
  await sleep(800);
  const importDoneClicked = await evaluate(`(() => {
    const root = document.querySelector('[data-testid="studyflash-import-result"]');
    const btn = root
      ? [...root.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === 'Done')
      : null;
    btn?.click();
    return Boolean(btn);
  })()`);
  const studyClicked = await evaluate(`(() => {
    const group = document.querySelector('[aria-label="Flashcards view"]');
    const btn = group
      ? [...group.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === 'Study')
      : null;
    btn?.click();
    return Boolean(btn);
  })()`);
  const reviewStartReady = await waitFor(
    `Boolean(document.querySelector('[data-testid="fc-start-review-btn"]'))`,
    10_000,
  );
  const reviewStarted = await click('[data-testid="fc-start-review-btn"]');
  const flipReady = await waitFor(
    `Boolean(document.querySelector('[data-testid="fc-flip-btn"]'))`,
    10_000,
  );
  const stageFocused = await evaluate(`(() => {
    const stage = document.querySelector('[data-testid="fc-card-stage"]');
    if (!stage) return false;
    stage.focus();
    return document.activeElement === stage;
  })()`);
  if (stageFocused) {
    for (const type of ['keyDown', 'keyUp']) {
      await send('Input.dispatchKeyEvent', {
        type,
        key: ' ',
        code: 'Space',
        windowsVirtualKeyCode: 32,
        nativeVirtualKeyCode: 32,
      });
    }
  }
  const ratingReady = await waitFor(
    `Boolean(document.querySelector('[data-testid="fc-rate-2"]'))`,
    5_000,
  );
  if (ratingReady) {
    for (const type of ['keyDown', 'keyUp']) {
      await send('Input.dispatchKeyEvent', {
        type,
        key: '3',
        code: 'Digit3',
        windowsVirtualKeyCode: 51,
        nativeVirtualKeyCode: 51,
      });
    }
  }
  const reviewProgressed = await waitFor(
    `(document.querySelector('[data-testid="fc-progress-text"]')?.textContent || '').trim().startsWith('1 /')`,
    5_000,
  );
  const progressText = await evaluate(
    `(document.querySelector('[data-testid="fc-progress-text"]')?.textContent || '').trim()`,
  );
  await sleep(1_000);

  // Phase 9 audit: prove the open Flashcards window follows each theme token set.
  // The Settings cycle earlier proves the theme UI; this probes the phase screen.
  const flashcardsThemes = [];
  for (const themeId of ['cream', 'graphite', 'midnight']) {
    await evaluate(`document.documentElement.setAttribute('data-theme', '${themeId}')`);
    await sleep(150);
    flashcardsThemes.push(
      await evaluate(`(() => {
        const win = document.querySelector('[data-testid="flashcards-window"]');
        const style = win ? getComputedStyle(win) : null;
        return {
          theme: document.documentElement.getAttribute('data-theme') || '',
          visible: Boolean(win && win.getBoundingClientRect().width > 0),
          bg: style?.backgroundColor || '',
          text: style?.color || '',
        };
      })()`),
    );
  }
  await evaluate(
    `document.documentElement.setAttribute('data-theme', ${JSON.stringify(initialTheme)})`,
  );
  await sleep(100);
  const flashcardsThemeRestored = await evaluate(
    `document.documentElement.getAttribute('data-theme') === ${JSON.stringify(initialTheme)}`,
  );

  // Phase 10: open every power tool in the packaged renderer, prove the log
  // explainer and live tail, launch a dev server, scan the planted key, and
  // stop only the dummy listener owned by this script.
  const power = {};
  power.logsDock = await openApp('logs', 'Log Watcher');
  power.logsOpen = await waitFor(
    `Boolean(document.querySelector('section[data-app-id="logs"]'))`,
    15_000,
  );
  const logsFocused = await evaluate(`(() => {
    const root = document.querySelector('section[data-app-id="logs"]');
    const button = root
      ? [...root.querySelectorAll('button')].find((item) => (item.textContent || '').trim() === 'Open file')
      : null;
    if (!button) return false;
    button.focus();
    return document.activeElement === button;
  })()`);
  if (logsFocused) {
    for (const type of ['keyDown', 'keyUp']) {
      await send('Input.dispatchKeyEvent', {
        type,
        key: 'o',
        code: 'KeyO',
        modifiers: 2,
        windowsVirtualKeyCode: 79,
        nativeVirtualKeyCode: 79,
      });
    }
  }
  power.logsKeyboardOpen = await waitFor(
    `/address already in use/i.test(document.querySelector('section[data-app-id="logs"]')?.innerText || '')`,
    15_000,
  );
  power.logsFallbackClicked = false;
  if (!power.logsKeyboardOpen) {
    power.logsFallbackClicked = await clickInApp('logs', 'Open file');
    power.logsKeyboardOpen = await waitFor(
      `/address already in use/i.test(document.querySelector('section[data-app-id="logs"]')?.innerText || '')`,
      15_000,
    );
  }
  const logsExpanded = await evaluate(`(() => {
    const root = document.querySelector('section[data-app-id="logs"]');
    const details = root ? [...root.querySelectorAll('details')] : [];
    let opened = 0;
    for (const entry of details) {
      const summary = entry.querySelector('summary')?.innerText || '';
      if (/Address already in use/i.test(summary) || /No known pattern/i.test(summary)) {
        entry.open = true;
        opened += 1;
      }
    }
    return opened;
  })()`);
  await sleep(200);
  let logsText = await appText('logs');
  power.logsExpanded = logsExpanded >= 2;
  power.logsExplained = /node-eaddrinuse/.test(logsText) && /rule confidence/i.test(logsText);
  power.logsUnknown = /No known pattern/.test(logsText);
  fs.appendFileSync(logFile, "ModuleNotFoundError: No module named 'requests'\n");
  power.logsAppended = await waitFor(
    `/No module named/.test(document.querySelector('section[data-app-id="logs"]')?.innerText || '')`,
    10_000,
  );
  power.logsAppendExplained = await evaluate(`(() => {
    const root = document.querySelector('section[data-app-id="logs"]');
    const details = root
      ? [...root.querySelectorAll('details')].find((entry) =>
          /No module named/i.test(entry.querySelector('summary')?.innerText || ''),
        )
      : null;
    if (!details) return false;
    details.open = true;
    return true;
  })()`);
  await sleep(200);
  logsText = await appText('logs');
  power.logsAppendVisible = /No module named/.test(logsText);
  power.logsAppendRule = /python-module-not-found/.test(logsText) && /rule confidence/i.test(logsText);

  power.launcherDock = await openApp('launcher', 'Project Launcher');
  power.launcherOpen = await waitFor(
    `Boolean(document.querySelector('section[data-app-id="launcher"]'))`,
    15_000,
  );
  power.launcherGit = await waitFor(
    `/e2e initial commit/.test(document.querySelector('section[data-app-id="launcher"]')?.innerText || '')`,
    20_000,
  );
  const launcherText = await appText('launcher');
  power.launcherCard = /branch/.test(launcherText) && /main/.test(launcherText) &&
    /e2e initial commit/.test(launcherText);
  if (fs.existsSync(pidFile)) fs.rmSync(pidFile);
  if (fs.existsSync(portFile)) fs.rmSync(portFile);
  power.launcherStartClicked = await clickInApp('launcher', 'Start dev');
  power.launcherRunning = await waitFor(
    `/dev server running/.test(document.querySelector('section[data-app-id="launcher"]')?.innerText || '')`,
    20_000,
  );
  power.launcherPid = Number((await waitForFile(pidFile, 15_000)) ?? 0);
  power.launcherStopClicked = await clickInApp('launcher', 'Stop dev');
  power.launcherStopped = await waitFor(
    `/dev server stopped/.test(document.querySelector('section[data-app-id="launcher"]')?.innerText || '')`,
    15_000,
  );
  await sleep(500);
  power.launcherPidGone = power.launcherPid > 0 && !isAlive(power.launcherPid);

  power.secretsDock = await openApp('secrets', 'Secret Scanner');
  power.secretsOpen = await waitFor(
    `Boolean(document.querySelector('section[data-app-id="secrets"]'))`,
    15_000,
  );
  power.secretsReady = await waitFor(
    `Boolean(document.querySelector('section[data-app-id="secrets"] select option'))`,
    15_000,
  );
  power.secretsScanClicked = await clickInApp('secrets', 'Scan');
  power.secretsScanned = await waitFor(
    `/finding|No secrets found/i.test(document.querySelector('section[data-app-id="secrets"]')?.innerText || '')`,
    30_000,
  );
  const secretsText = await appText('secrets');
  const maskedKey = `${fakeAwsKey.slice(0, 4)}${'•'.repeat(8)}`;
  power.secretsMasked = secretsText.includes(maskedKey);
  power.secretsFullKeyVisible = secretsText.includes(fakeAwsKey);
  const directScan = await evaluate(
    `window.soren.invoke('power:secrets:scan', { projectId: ${JSON.stringify(projectId)} })`,
  );
  power.scanFindings = directScan?.scan?.findings?.length ?? -1;
  power.scanRawKeyInPayload = JSON.stringify(directScan).includes(fakeAwsKey);
  power.scanMaskedInPayload = JSON.stringify(directScan).includes(maskedKey);

  const dummyPort = Number((await waitForFile(dummyPortFile, 15_000)) ?? 0);
  power.dummyPort = dummyPort;
  power.portsDock = await openApp('ports', 'Port Manager');
  power.portsOpen = await waitFor(
    `Boolean(document.querySelector('section[data-app-id="ports"]'))`,
    15_000,
  );
  power.portsLoaded = await waitFor(
    `/listening/i.test(document.querySelector('section[data-app-id="ports"]')?.innerText || '')`,
    20_000,
  );
  power.portsFilterSet = await evaluate(`(() => {
    const root = document.querySelector('section[data-app-id="ports"]');
    const input = root?.querySelector('input');
    if (!input) return false;
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, ${JSON.stringify(String(dummyPort))});
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  power.portsRow = await waitFor(
    `((document.querySelector('section[data-app-id="ports"]')?.innerText) || '').includes(${JSON.stringify(String(dummyPort))})`,
    10_000,
  );
  power.portsStopClicked = await evaluate(`(() => {
    const root = document.querySelector('section[data-app-id="ports"]');
    const button = root
      ? [...root.querySelectorAll('button')].find((item) => (item.getAttribute('aria-label') || '').endsWith('on port ${dummyPort}'))
      : null;
    if (!button) return false;
    button.click();
    return true;
  })()`);
  power.portsDialog = await waitFor(
    `(() => {
      const button = [...document.querySelectorAll('button')].find((item) => (item.textContent || '').trim() === 'Stop process');
      return Boolean(button);
    })()`,
    15_000,
  );
  await sleep(500);
  const portDialog = JSON.parse(
    await evaluate(`JSON.stringify((() => {
      const button = [...document.querySelectorAll('button')].find((item) => (item.textContent || '').trim() === 'Stop process');
      return {
        text: (document.body.innerText || '').slice(-1200),
        disabled: button ? button.disabled : null,
      };
    })())`),
  );
  power.portsConfirmShowsPid = portDialog.text.includes(String(dummyChild.pid));
  power.portsConfirmShowsPath = /node\.exe/i.test(portDialog.text);
  power.portsConfirmEnabled = portDialog.disabled === false;
  if (power.portsConfirmEnabled) {
    await evaluate(`(() => {
      const button = [...document.querySelectorAll('button')].find((item) => (item.textContent || '').trim() === 'Stop process');
      button?.click();
      return Boolean(button);
    })()`);
  }
  for (let attempt = 0; attempt < 50 && isAlive(dummyChild.pid); attempt += 1) await sleep(200);
  power.portsPidGone = !isAlive(dummyChild.pid);
  power.portsListenerGone = dummyPort
    ? await waitForListener(dummyChild.pid, dummyPort, false, 10_000)
    : false;

  power.themes = [];
  for (const themeId of ['cream', 'graphite', 'midnight']) {
    await evaluate(`document.documentElement.setAttribute('data-theme', '${themeId}')`);
    await sleep(150);
    power.themes.push(
      await evaluate(`(() => {
        const ids = ['logs', 'launcher', 'secrets', 'ports'];
        return {
          theme: document.documentElement.getAttribute('data-theme') || '',
          windows: ids.map((id) => {
            const root = document.querySelector('section[data-app-id="' + id + '"]');
            let bg = '';
            if (root) {
              for (const node of [root, ...root.querySelectorAll('*')]) {
                const value = getComputedStyle(node).backgroundColor;
                if (value && value !== 'rgba(0, 0, 0, 0)') {
                  bg = value;
                  break;
                }
              }
            }
            return { id, visible: Boolean(root && root.getBoundingClientRect().width > 0), bg };
          }),
        };
      })()`),
    );
  }
  await evaluate(
    `document.documentElement.setAttribute('data-theme', ${JSON.stringify(initialTheme)})`,
  );
  await sleep(100);
  power.themesRestored = await evaluate(
    `document.documentElement.getAttribute('data-theme') === ${JSON.stringify(initialTheme)}`,
  );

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

  const studyFlashHashAfter = sha256File(studyFlashDb);
  power.secretLeaks = findInTree(userDataDir, fakeAwsKey);
  const sorenDbFile = path.join(userDataDir, 'storage', 'soren.db');
  const storedFlashcards = fs.existsSync(sorenDbFile) ? readFlashcardsCounts(sorenDbFile) : null;
  const backupDir = path.join(userDataDir, 'storage', 'backups');
  const backupFiles = fs.existsSync(backupDir)
    ? fs.readdirSync(backupDir).filter((name) => name.endsWith('.db'))
    : [];

  const flashcards = {
    dock: flashcardsDock,
    open: flashcardsOpen,
    libraryClicked,
    importButton,
    importPickReady,
    importPickClicked,
    importReportReady,
    reportCounts,
    confirmFocused,
    confirmViaKeyboard,
    confirmFallbackClicked,
    importResultReady,
    importErrorText,
    resultCounts,
    resultVerified: resultText.includes('✗') ? false : resultText.includes('Import verified'),
    importDoneClicked,
    studyClicked,
    reviewStartReady,
    reviewStarted,
    flipReady,
    stageFocused,
    ratingReady,
    reviewProgressed,
    progressText,
    flashcardsThemes,
    flashcardsThemeRestored,
    sourceHashBefore: studyFlashHashBefore,
    sourceHashAfter: studyFlashHashAfter,
    storedCounts: storedFlashcards,
    backups: backupFiles.length,
  };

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
    composerFocused,
    shiftNewline,
    keyboardSent,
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
    chrome,
    outerBefore,
    outerToggled,
    outerRestored,
    maximizeResult,
    consoleRectAlways,
    settingsOpened,
    settingsReady,
    layoutNavClicked,
    dockSettingsVisible,
    autoHideClicked,
    dockAutoHide,
    consoleRectAutoHide,
    focusReveal,
    focusRevealed,
    dockFocusRevealed,
    dockBlurred,
    blurHidden,
    dockAfterBlur,
    hoverDispatched,
    hoverRevealed,
    dockHoverRevealed,
    hiddenClicked,
    dockHidden,
    consoleRectHidden,
    alwaysClicked,
    dockAlways,
    consoleRectRestored,
    initialTheme,
    appearanceNavClicked,
    themeCardsReady,
    themes,
    themeRestored,
    themeAfterRestore,
    settingsClosed,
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
      { exe, dom, network, consoleUi, consoleRun, flashcards, power, failedResources, exceptions, consoleErrors },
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
  if (!composerFocused) problems.push('Console composer could not be focused');
  if (!shiftNewline) problems.push('Shift+Enter did not insert a newline');
  if (!keyboardSent) problems.push('Enter did not send the composer message');
  if (!typed || !planVisible) problems.push('Console plan card did not appear');
  if (!running || !firstPid) problems.push('Dev server did not start from the Console UI');
  if (!firstListener) problems.push(`Dev server ${firstPid} did not listen on port ${firstPort}`);
  if (!outputReady) problems.push('Dev server output did not stream into the Console');
  if (!stopped) problems.push('Console Stop did not finish the run');
  if (!firstPidGone) problems.push(`Dev server process ${firstPid} survived Stop`);
  if (!firstListenerGone) problems.push(`Dev server port ${firstPort} stayed open after Stop`);
  if (!chrome.topbar) problems.push('Soren TopBar missing');
  if (chrome.height < 34 || chrome.height > 38) {
    problems.push(`TopBar height ${chrome.height} is not 36px`);
  }
  if (chrome.paddingRight < 80) {
    problems.push(`TopBar does not reserve OS control space (padding-right ${chrome.paddingRight})`);
  }
  if (!chrome.rightEdge || chrome.rightEdge > chrome.viewport - 80) {
    problems.push('TopBar content sits under the OS window controls');
  }
  if (chrome.drag !== 'drag') problems.push(`TopBar drag region missing (${chrome.drag})`);
  if (!chrome.dock || chrome.dockVisibility !== 'always') {
    problems.push('Dock default is not Always');
  }
  if (!outerBefore || !outerToggled || outerToggled.maximized === outerBefore.maximized) {
    problems.push('Outer window maximize IPC did not toggle');
  }
  if (!outerRestored || outerRestored.maximized !== outerBefore.maximized) {
    problems.push('Outer window maximize IPC did not restore');
  }
  if (!maximizeResult.clicked) problems.push('Console maximize control missing');
  if (!consoleRectAlways || consoleRectAlways.bottom > consoleRectAlways.viewport - 80) {
    problems.push('Console window does not respect the always-visible Dock');
  }
  if (!settingsOpened || !settingsReady || !layoutNavClicked || !dockSettingsVisible) {
    problems.push('Dock visibility setting did not render');
  }
  if (!autoHideClicked || dockAutoHide.visibility !== 'auto-hide') {
    problems.push('Dock did not switch to Auto-hide');
  }
  if (!consoleRectAutoHide || consoleRectAutoHide.bottom > consoleRectAutoHide.viewport - 8) {
    problems.push('Auto-hide Dock still reserves its full height');
  }
  if (!consoleRectAutoHide || consoleRectAutoHide.bottom < consoleRectAutoHide.viewport - 40) {
    problems.push('Auto-hide Dock inset is larger than expected');
  }
  if (!focusReveal || !focusRevealed || dockFocusRevealed.revealed !== 'true') {
    problems.push('Auto-hide Dock did not reveal on keyboard focus');
  }
  if (!dockBlurred || !blurHidden || dockAfterBlur.revealed !== 'false') {
    problems.push('Auto-hide Dock did not hide after focus left');
  }
  if (!hoverDispatched || !hoverRevealed || dockHoverRevealed.revealed !== 'true') {
    problems.push('Auto-hide Dock did not reveal on bottom-edge hover');
  }
  if (!hiddenClicked || dockHidden.present) problems.push('Hidden Dock is still rendered');
  if (!consoleRectHidden || consoleRectHidden.bottom > consoleRectHidden.viewport - 8) {
    problems.push('Hidden Dock still reserves its full height');
  }
  if (!alwaysClicked || !dockAlways.present || dockAlways.visibility !== 'always') {
    problems.push('Dock did not switch back to Always show');
  }
  if (!consoleRectRestored || consoleRectRestored.bottom > consoleRectRestored.viewport - 80) {
    problems.push('Console window did not restore the Always-show inset');
  }
  if (!appearanceNavClicked || !themeCardsReady) {
    problems.push('Appearance theme cards did not render');
  }
  if (themes.length !== 3 || themes.some((t) => !t.clicked || !t.bg)) {
    problems.push('Theme cards did not apply all three themes');
  }
  const themeIds = themes.map((t) => t.theme).join(',');
  if (themeIds !== 'cream,graphite,midnight') {
    problems.push(`Theme cycle resolved to ${themeIds}`);
  }
  if (new Set(themes.map((t) => t.bg)).size !== 3) {
    problems.push('Theme backgrounds are not distinct');
  }
  if (!themeRestored || themeAfterRestore !== initialTheme) {
    problems.push(`Theme did not restore (${initialTheme} -> ${themeAfterRestore})`);
  }
  if (!settingsClosed) problems.push('Settings window did not close');
  if (!flashcards.open) problems.push('Flashcards window did not open');
  if (!flashcards.libraryClicked) problems.push('Flashcards Library tab did not open');
  if (!flashcards.importButton || !flashcards.importPickReady || !flashcards.importPickClicked) {
    problems.push('StudyFlash import picker did not open');
  }
  if (!flashcards.importReportReady) problems.push('StudyFlash dry-run report did not appear');
  if (flashcards.reportCounts?.Cards !== 3 || flashcards.reportCounts?.Reviews !== 3) {
    problems.push(`StudyFlash dry-run counts were ${JSON.stringify(flashcards.reportCounts)}`);
  }
  if (!flashcards.confirmFocused) problems.push('StudyFlash Confirm button could not be focused');
  if (!flashcards.importResultReady) problems.push('StudyFlash import result did not appear');
  if (flashcards.resultCounts?.Cards !== 3 || flashcards.resultCounts?.Reviews !== 3) {
    problems.push(`StudyFlash inserted counts were ${JSON.stringify(flashcards.resultCounts)}`);
  }
  if (!flashcards.resultVerified) problems.push('StudyFlash import verification was not marked successful');
  if (!flashcards.importDoneClicked) problems.push('StudyFlash result Done button was missing');
  if (!flashcards.studyClicked || !flashcards.reviewStartReady || !flashcards.reviewStarted) {
    problems.push('Flashcards review did not start');
  }
  if (!flashcards.flipReady || !flashcards.stageFocused) {
    problems.push('Flashcards card stage was not keyboard-focusable');
  }
  if (!flashcards.ratingReady || !flashcards.reviewProgressed) {
    problems.push('Keyboard rating did not advance the review');
  }
  if (
    flashcards.flashcardsThemes.length !== 3 ||
    flashcards.flashcardsThemes.some((entry) => !entry.visible || !entry.bg)
  ) {
    problems.push('Flashcards did not render under all three themes');
  }
  if (new Set(flashcards.flashcardsThemes.map((entry) => entry.bg)).size !== 3) {
    problems.push('Flashcards theme surfaces are not distinct');
  }
  if (!flashcards.flashcardsThemeRestored) {
    problems.push('Flashcards theme probe did not restore the active theme');
  }
  if (flashcards.sourceHashAfter !== flashcards.sourceHashBefore) {
    problems.push('StudyFlash fixture changed during import');
  }
  if (!flashcards.storedCounts) {
    problems.push('Packaged userData database is missing');
  } else {
    if (flashcards.storedCounts.cards !== 3) {
      problems.push(`Stored cards were ${flashcards.storedCounts.cards}, expected 3`);
    }
    if (flashcards.storedCounts.reviews !== 4) {
      problems.push(`Stored reviews were ${flashcards.storedCounts.reviews}, expected 4`);
    }
    if (flashcards.storedCounts.sessions !== 1) {
      problems.push(`Stored legacy sessions were ${flashcards.storedCounts.sessions}, expected 1`);
    }
  }
  if (flashcards.backups < 1) problems.push('Pre-import backup was not written');
  if (!power.logsDock || !power.logsOpen) problems.push('Log Watcher window did not open');
  if (!power.logsKeyboardOpen) problems.push('Log Watcher did not open the picked file');
  if (!power.logsExpanded || !power.logsExplained) {
    problems.push('Log Watcher did not show the matched rule and confidence');
  }
  if (!power.logsUnknown) problems.push('Log Watcher did not label the unknown line');
  if (!power.logsAppended || !power.logsAppendVisible || !power.logsAppendRule) {
    problems.push('Log Watcher did not stream and explain an appended line');
  }
  if (!power.launcherDock || !power.launcherOpen) problems.push('Project Launcher window did not open');
  if (!power.launcherGit || !power.launcherCard) {
    problems.push('Project Launcher did not show git branch and commit');
  }
  if (!power.launcherStartClicked || !power.launcherRunning || !power.launcherPid) {
    problems.push('Project Launcher did not start the dev server');
  }
  if (!power.launcherStopped || !power.launcherPidGone) {
    problems.push('Project Launcher dev server did not stop');
  }
  if (!power.secretsDock || !power.secretsOpen || !power.secretsReady) {
    problems.push('Secret Scanner window did not open');
  }
  if (!power.secretsScanned) problems.push('Secret Scanner did not finish a scan');
  if (!power.secretsMasked || power.secretsFullKeyVisible) {
    problems.push('Secret Scanner did not mask the planted key in the UI');
  }
  if (power.scanFindings < 1) problems.push('Secret Scanner returned no finding for the planted key');
  if (power.scanRawKeyInPayload || !power.scanMaskedInPayload) {
    problems.push('Secret Scanner IPC payload contained the raw key or omitted the mask');
  }
  if (power.secretLeaks.length > 0) {
    problems.push(`Planted key leaked into userData: ${power.secretLeaks.join(', ')}`);
  }
  if (!power.portsDock || !power.portsOpen || !power.portsLoaded) {
    problems.push('Port Manager window did not open');
  }
  if (!power.portsFilterSet || !power.portsRow || !power.portsStopClicked || !power.portsDialog) {
    problems.push('Port Manager did not expose the dummy listener confirmation');
  }
  if (!power.portsConfirmShowsPid || !power.portsConfirmShowsPath) {
    problems.push('Port Manager confirmation did not show the dummy name/PID/path');
  }
  if (!power.portsConfirmEnabled) problems.push('Port Manager confirmation was disabled');
  if (!power.portsPidGone || !power.portsListenerGone) {
    problems.push('Port Manager did not stop the dummy listener');
  }
  const themeWindows = ['logs', 'launcher', 'secrets', 'ports'];
  const themesRendered =
    power.themes.length === 3 &&
    power.themes.every((entry) => entry.windows.every((win) => win.visible && win.bg));
  const themeSurfacesDistinct = themeWindows.every(
    (id) => new Set(power.themes.map((entry) => entry.windows.find((win) => win.id === id)?.bg)).size === 3,
  );
  if (!themesRendered || !themeSurfacesDistinct || !power.themesRestored) {
    problems.push('Power tool windows did not render all three theme surfaces');
  }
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
  stopDummy();
  fs.rmSync(e2eRoot, { recursive: true, force: true });
}
