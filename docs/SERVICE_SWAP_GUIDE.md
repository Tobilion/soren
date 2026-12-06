# Soren Stage A -> Stage B Service Swap Guide

All UI modules (`src/modules/*`), tools (`src/tools/*`), shell components (`src/shell/*`), and Ask skills (`src/core/skills/*`) obtain host capabilities through `getServices()` (`src/services/index.ts`) and helper registries in `src/core/`.

---

## 1. Complete `*.mock.ts` Inventory & Stage B Target Map

Every `*.mock.ts` file under `src/services/` is listed below along with the Electron process where its real Stage B implementation belongs and the OS/contract permissions required.

| # | Mock File (`src/services/`) | Export / Contract | Stage B Replacement | Electron Process | Permissions Required |
| --- | --- | --- | --- | --- | --- |
| 1 | `storage/storage.mock.ts` | `MockStorageService` (`StorageService`) | SQLite / atomic `.tmp -> rename` JSON key-value store + `chokidar`/IPC watcher + OS mutex lease (`claimOnce`) | **Main** (`ipcMain` via **Preload** `contextBridge` API; sync `claimOnce` must use `ipcRenderer.sendSync` or move scheduler to Main) | `storage`, `fs.read`, `fs.write` |
| 2 | `network/network.mock.ts` | `MockNetworkService` (`NetworkService`) | Multi-target ICMP/HTTP ping probe worker + real HTTPS chunk upload/download throughput measurement + persisted outage/history SQLite tables | **Main** (utility/worker process + **Preload** event stream -> **Renderer** adapter) | `network.probe`, `storage` |
| 3 | `network/networkPulse.mock.ts` | `MockNetworkPulseService` (`NetworkPulseService`) | Thin alias to `NetworkService` singleton (same as `src/services/index.ts`; do NOT run a second probe interval) | **Main** (shared singleton) + **Renderer** (`services.networkPulse = services.network`) | `network.probe` |
| 4 | `command/command.mock.ts` | `MockCommandService` (`CommandService`) | Shared `interpretConsoleInput` / `classifyCommandRisk` planner + real Electron IPC `child_process` / `node-pty` execution in project working directory | **Main** (`spawn` / `node-pty`) + **Renderer** planner/UI adapter | `process.spawn`, `fs.read` |
| 5 | `console/console.mock.ts` | `MockConsoleService` (`ConsoleService`) | `node-pty` / `child_process` streaming IPC handle (honor `cancel()` -> `SIGINT`/`SIGTERM`), `git stash push` / snapshot checkpoints, persisted command history + `redact()` pass | **Main** (PTY + `git stash`) + **Preload** IPC stream -> **Renderer** adapter | `process.spawn`, `fs.read`, `fs.write`, `storage` |
| 6 | `notes/notes.mock.ts` | `MockNotesService` (`NotesService`) | Markdown vault directory reader/writer + YAML frontmatter/folder metadata + atomic `.tmp` write + file watcher | **Main** (vault FS & watcher) -> **Preload** -> **Renderer** | `storage`, `fs.read`, `fs.write` |
| 7 | `notes/notesQuick.mock.ts` | `MockNotesQuickService` (`NotesQuickService`) | Appends quick Markdown capture directly into the active vault/SQLite table (propagate errors; no silent fallback) + triggers vault resync | **Main** -> **Preload** -> **Renderer** | `storage`, `fs.write` |
| 8 | `reminders/reminders.mock.ts` | `MockRemindersService` (`RemindersService`) | SQLite reminders table + single-instance **Main** scheduler + native Electron `new Notification(...)` (replaces `window.Notification`) | **Main** (scheduler + `Notification`) + **Preload** -> **Renderer** | `storage`, `notifications`, `process.spawn` (for `runCommand` actions) |
| 9 | `flashcards/flashcards.mock.ts` | `MockFlashcardsService` (`FlashcardsService`) | SQLite repository compatible with the StudyFlash schema + verified StudyFlash import (temp copy, source/copy hashes, `VACUUM INTO` backup, one transaction, post-import verification) | **Main** (SQLite + import manager) -> **Preload** -> **Renderer** | `storage`, `fs.read` |
| 10 | `focus/focus.mock.ts` | `MockFocusService` (`FocusService`) | SQLite focus session store + Electron `powerMonitor` (`suspend` / `resume` / `lock-screen` drift detection) + native timer chime/notification | **Main** (`powerMonitor` + SQLite + `Notification`) + **Preload** -> **Renderer** | `storage`, `notifications` |
| 11 | `platform/platform.mock.ts` | `MockPlatformService` (`PlatformService`) | Direct `process.platform` string (`'win32' \| 'darwin' \| 'linux'`) read from Node/Preload | **Preload** (`contextBridge.exposeInMainWorld`) returning OS string synchronously to **Renderer** | None (safe synchronous preload read) |
| 12 | `projects/projects.mock.ts` | `MOCK_PROJECTS`, `findMockProject` | Workspace project scanner (`~/Projects/*`) reading `package.json` scripts, `pyproject.toml`, `.git` metadata, and user project bookmarks | **Main** (`fs.readdir` + `package.json` parse) -> **Preload** -> **Renderer** | `fs.read`, `storage` |
| 13 | `search/searchProviders.mock.ts` | `createMockSearchProviders` (`SearchProvider[]`) | Live search providers querying real `NotesService`, `FlashcardsService`, `RemindersService` SQLite FTS5/in-memory indices + active `MOCK_PROJECTS` / Tools | **Renderer** (`SearchIndex` orchestrator) querying indexed IPC streams from **Main** | `storage`, `fs.read` |
| 14 | `suggestions/homeSuggestions.mock.ts` | `registerHomeSuggestionProvider`, `collectHomeSuggestions` | Dynamic contextual provider combining upcoming due Reminders, due Flashcards count, recent projects, and offline Network state | **Renderer** (reads live stores/services cleanly without mock fallback chips when real data exists) | `storage` |

---

## 2. Swapping a Service at Boot (`setServices`)

All UI modules require **zero code edits** when Stage B implementations are injected at startup before `ReactDOM.createRoot` renders (proven in both Vitest unit tests and Chromium E2E `scripts/e2e/chrome-phase5-stub-swap.mjs` for `NetworkService` and `ConsoleService`):

```ts
import { err, ok, type Result, type ServiceError } from '@/contract';
import { setServices } from '@/services';
import type { NetworkService } from '@/services/network/network.types';

function toServiceErr(error: unknown, code: ServiceError['code'] = 'UNKNOWN'): ServiceError {
  if (error && typeof error === 'object' && 'code' in error && 'message' in error) {
    return error as ServiceError;
  }
  return {
    code,
    message: error instanceof Error ? error.message : String(error),
    retryable: code === 'TIMEOUT' || code === 'OFFLINE',
  };
}

async function wrapIpc<T>(fn: () => Promise<Result<T>>): Promise<Result<T>> {
  try {
    return await fn();
  } catch (e) {
    return err(toServiceErr(e));
  }
}

const ipcNetwork: NetworkService = {
  subscribePulse: (onSample) => window.sorenIpc.network.onPulse(onSample),
  subscribeStateChange: (onChange) => window.sorenIpc.network.onChange(onChange),
  getLatest: () => wrapIpc(() => window.sorenIpc.network.getLatest()),
  runSpeedTest: (onProgress) => wrapIpc(() => window.sorenIpc.network.runSpeedTest(onProgress)),
  getHistory: (range) => wrapIpc(() => window.sorenIpc.network.getHistory(range)),
  getOutages: (range) => wrapIpc(() => window.sorenIpc.network.getOutages(range)),
  getLog: (filter) => wrapIpc(() => window.sorenIpc.network.getLog(filter)),
  getSettings: () => wrapIpc(() => window.sorenIpc.network.getSettings()),
  setSettings: (patch) => wrapIpc(() => window.sorenIpc.network.setSettings(patch)),
};

setServices({ network: ipcNetwork, networkPulse: ipcNetwork });
```

### Mandatory Stage B Rules
1. **Never throw across the service boundary:** Convert IPC rejections, timeouts (`TIMEOUT`), policy blocks (`DENIED`), unreachable sockets (`OFFLINE`), and parse errors (`INVALID`) into `err(ServiceError)`.
2. **Enforce `blocked` inside Main/Service `run()` & `execute()`:** Re-run `classifyCommandRisk` on both `rawCommand` and `resolvedCommand` inside the service implementation right before spawning any child process; return `err({ code: 'DENIED', ... })` even if a caller forges `risk: 'low'`.
3. **Teardown on suspend:** Return working `() => void` unsubscribe callbacks from `subscribePulse`, `subscribeStateChange`, `watchKey`, and `ConsoleRunHandle.cancel()`.
4. **StudyFlash SM-2 parity:** Soren uses one shared module, `src/engines/studyflash/sm2.ts`, for the UI preview and service. Phase 9 compared it against the verbatim legacy engine over 320 inputs and recorded every divergence in `docs/audit/studyflash-SM2-PARITY.md`; it is not identical by design. Treat policy reconciliation as an explicit decision, not an assumption.

---

## 3. Discrepancies Found vs Prior `docs/SERVICE_SWAP_GUIDE.md`

- **4 mock files omitted:** Prior doc listed only 11 service keys and missed `network/networkPulse.mock.ts`, `projects/projects.mock.ts`, `search/searchProviders.mock.ts`, and `suggestions/homeSuggestions.mock.ts`.
- **Missing Electron process & permissions mapping:** Prior table had no `Electron Process` (`Main | Preload | Renderer`) or `Permissions` column.
- **Unsafe example snippet:** Prior 20-line example wrapped `window.electronNet.*` unconditionally in `ok(...)`, which would turn rejected IPC promises into unhandled promise rejections instead of `err(ServiceError)`.
- **`MockNetworkPulseService` separate-storage caveat:** `src/services/network/networkPulse.mock.ts` constructs `new MockStorageService()` independently if instantiated directly, whereas `src/services/index.ts` avoids this by binding `network` and `networkPulse` to the same `MockNetworkService` instance (`getActiveStorage`). Stage B must keep them aliased to one instance.
