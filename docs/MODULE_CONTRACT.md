# Module Contract, Interfaces & Mock Contracts

Every Soren App implements `AppDefinition`, every Tool implements `ToolDefinition`, and every UI module communicates with host capabilities solely through the typed service interfaces exposed by `getServices()` (`src/services/index.ts`).

---

## 1. App, Tool & Skill Contracts (`src/contract/app.ts`)

### `AppDefinition` & `ToolDefinition`

```ts
export const IconIdSchema = z.enum([
  'home', 'notes', 'reminders', 'network', 'console', 'flashcards', 'toolbox', 'focus',
  'settings', 'calculator', 'ruler', 'braces', 'binary', 'regex', 'palette', 'timer',
  'clock', 'bell', 'capture', 'search', 'folder', 'terminal', 'sparkles', 'trash', 'info',
]);

export interface AppDefinition {
  id: string;
  manifest: AppManifest;
  settingsSchema?: z.ZodType;
  commands?: Command[];
  sceneActions?: SceneActionDef[];
  reminderActions?: ActionDef[];
  skills?: AskSkill[];
  Window: React.ComponentType<WindowProps>;
  Widget?: React.ComponentType<WidgetProps>;
  lifecycle: AppLifecycle;
}

export interface ToolDefinition {
  id: string;
  manifest: {
    name: string;
    icon: IconId;
    keywords: string[];
    description?: string;
    category?: 'math' | 'convert' | 'dev' | 'design' | 'focus';
    defaultSize?: { w: number; h: number };
    minSize?: { w: number; h: number };
    pinnable?: boolean;
  };
  Tool: React.ComponentType<ToolProps>;
  commands?: Command[];
}
```

### `AnswerCard` & `AskSkill` (`src/contract/app.ts`)

```ts
export interface AnswerCardAction {
  id: string;
  label: string;
  kind?: 'primary' | 'secondary' | 'danger';
  run: () => void | Promise<void>;
}

export type AnswerCard =
  | {
      kind: 'text';
      id: string;
      title: string;
      body: string;
      badge?: string;
      copyText?: string;
      actions?: AnswerCardAction[];
    }
  | {
      kind: 'list';
      id: string;
      title: string;
      subtitle?: string;
      items: Array<{ id: string; label: string; meta?: string; onSelect?: () => void }>;
      copyText?: string;
      actions?: AnswerCardAction[];
    }
  | {
      kind: 'action';
      id: string;
      title: string;
      description: string;
      actionLabel: string;
      onAction: () => void | Promise<void>;
      copyText?: string;
      actions?: AnswerCardAction[];
    }
  | {
      kind: 'table';
      id: string;
      title: string;
      columns: string[];
      rows: string[][];
      copyText?: string;
      actions?: AnswerCardAction[];
    }
  | {
      kind: 'risk-confirm';
      id: string;
      commandText: string;
      planId: string;
      project: string;
      risk: CommandRiskLevel;
      reason: string;
      requiresProjectTyping?: boolean;
      onConfirm?: () => void | Promise<void>;
      copyText?: string;
      actions?: AnswerCardAction[];
    };

export interface SkillContext {
  openApp: (appId: string) => void;
  runScene: (sceneId: string) => Promise<void>;
  search: (query: string) => Promise<SearchDoc[]>;
  now: () => Date;
}

export interface AskSkill {
  id: string;
  title: string;
  description?: string;
  patterns: string[];
  examples?: string[];
  run: (input: string, ctx: SkillContext) => Promise<Result<AnswerCard>>;
}
```

### Routing Precedence (`src/core/skills/askRouter.ts`)
1. `>` prefix -> `getServices().command.interpret(cmdInput)` -> renders `risk-confirm` (or `Command error` `text` card) + streamed `command-stream-output` + `"Open in Console"` button (`console.openCommand` + `window.open`).
2. `?` prefix -> lists all `skillRegistry.getAllSkills()`.
3. `matchSkillsForInput(input, skills)` -> single top match executes `skill.run()`; ties render `route: 'skill-ambiguity'` `list` card.
4. `searchIndex.query(input, { limitPerGroup: 3, artificialDelayMs })` fallback.
5. `NoMatch` `text` card (`badge: 'Offline, deterministic mode'` when `getServices().ai` is undefined).

---

## 2. Core Result, Permissions & Service Interfaces

### `Result<T, E>` & `Permission` (`src/contract/result.ts`, `src/contract/permissions.ts`)

```ts
export type ServiceErrorCode =
  | 'TIMEOUT' | 'DENIED' | 'NOT_FOUND' | 'INVALID' | 'OFFLINE' | 'UNKNOWN';

export interface ServiceError {
  code: ServiceErrorCode;
  message: string;
  retryable: boolean;
  details?: string;
}

export type Result<T, E = ServiceError> =
  | { ok: true; value: T }
  | { ok: false; error: E };

export type Permission =
  | 'storage' | 'notifications' | 'process.spawn'
  | 'fs.read' | 'fs.write' | 'network.probe' | 'clipboard';
```

### `SorenServices` Registry (`src/services/index.ts`)

```ts
export interface SorenServices {
  storage: StorageService;
  network: NetworkService;
  networkPulse: NetworkPulseService;
  command: CommandService;
  console: ConsoleService;
  notesQuick: NotesQuickService;
  notes: NotesService;
  reminders: RemindersService;
  flashcards: FlashcardsService;
  focus: FocusService;
  platform: PlatformService;
  ai?: AiService;
}
```

### Exact Service TypeScript Signatures

```ts
// src/contract/services.ts
export interface StorageService {
  get<T>(key: string): Promise<Result<T | null>>;
  set<T>(key: string, value: T): Promise<Result<void>>;
  remove(key: string): Promise<Result<void>>;
  keys(prefix?: string): Promise<Result<string[]>>;
  clear(prefix?: string): Promise<Result<void>>;
  watchKey?(key: string, onChange: () => void): () => void;
  claimOnce?(claimKey: string, ttlMs?: number): boolean;
}

export interface NetworkPulseService {
  subscribePulse(onSample: (result: Result<NetworkPulseSample>) => void): () => void;
  getLatest(): Promise<Result<NetworkPulseSample>>;
}

// src/services/network/network.types.ts
export interface NetworkService extends NetworkPulseService {
  subscribePulse(onSample: (result: Result<NetworkPulseSample>) => void): () => void;
  getLatest(): Promise<Result<NetworkPulseSample>>;
  runSpeedTest(onProgress?: (progress: SpeedTestProgress) => void): Promise<Result<SpeedResult>>;
  getHistory(range: NetworkRange): Promise<Result<NetworkHistorySnapshot>>;
  getOutages(range: NetworkRange): Promise<Result<NetworkOutage[]>>;
  getLog(filter?: NetworkLogFilter): Promise<Result<NetworkLogEntry[]>>;
  getSettings(): Promise<Result<NetworkSettings>>;
  setSettings(patch: Partial<NetworkSettings>): Promise<Result<NetworkSettings>>;
  subscribeStateChange(onChange: () => void): () => void;
}

// src/contract/services.ts
export interface CommandService {
  interpret(input: string): Promise<Result<CommandPlan>>;
  execute(
    plan: CommandPlan,
    onLine?: (line: CommandOutputLine) => void,
  ): Promise<Result<CommandExecutionOutput>>;
}

// src/services/console/console.types.ts
export interface ConsoleService {
  interpret(text: string): Promise<Result<ConsoleInterpretation>>;
  run(plan: ConsoleCommandPlan, onEvent?: (ev: ConsoleRunEvent) => void): ConsoleRunHandle;
  createCheckpoint(project: string): Promise<Result<ConsoleCheckpoint>>;
  getProjects(): readonly MockProjectEntry[];
  getHistory(): Promise<Result<ConsoleHistoryEntry[]>>;
  togglePinHistory(id: string): Promise<Result<ConsoleHistoryEntry[]>>;
  clearHistory(): Promise<Result<void>>;
}

// src/services/notes/notes.types.ts & src/contract/services.ts
export interface NotesService {
  loadAll(): Promise<Result<NotesSnapshot>>;
  saveAll(snapshot: NotesSnapshot): Promise<Result<void>>;
}

export interface NotesQuickService {
  createQuickNote(text: string): Promise<Result<QuickNoteItem>>;
  listQuickNotes(): Promise<Result<QuickNoteItem[]>>;
}

// src/services/reminders/reminders.types.ts
export interface RemindersService {
  loadAll(): Promise<Result<RemindersSnapshot>>;
  saveAll(snapshot: RemindersSnapshot): Promise<Result<void>>;
}

// src/services/flashcards/flashcards.types.ts
export interface FlashcardsService {
  loadAll(): Promise<Result<FlashcardsSnapshot>>;
  saveAll(snapshot: FlashcardsSnapshot): Promise<Result<void>>;
  pickStudyFlashImport(): Promise<Result<FlashcardsImportReport | null>>;
  confirmStudyFlashImport(token: string): Promise<Result<FlashcardsImportResult>>;
  cancelStudyFlashImport(token: string): Promise<Result<boolean>>;
}

// src/services/focus/focus.types.ts
export interface FocusService {
  loadAll(): Promise<Result<FocusSnapshot>>;
  saveAll(snapshot: FocusSnapshot): Promise<Result<void>>;
}

// src/contract/chrome.ts
export interface PlatformService {
  getOS(): PlatformOS; // 'win32' | 'darwin' | 'linux' | 'unknown'
}

// src/contract/services.ts (not active in Stage A)
export interface AiService {
  id: string;
  name: string;
  ask(prompt: string): Promise<Result<string>>;
}

export interface SearchProvider {
  id: string;
  group: SearchGroup;
  index(): AsyncIterable<SearchDoc>;
}

export interface HomeSuggestionProvider {
  id: string;
  getSuggestions(): Promise<HomeSuggestion[]>;
}
```

---

## 3. Exact Mock Behaviors Stage B Must Replicate

| Service | Latency Ranges | Error Codes | Ordering & Invariants | Event Bus (`src/core/eventBus.ts`) |
| --- | --- | --- | --- | --- |
| `MockStorageService` | `0 ms` default; `slowStorageMs` (`0..3000 ms`) | `TIMEOUT`, `DENIED`, `INVALID` (null/JSON parse), `UNKNOWN` (`failNextSave` / write throw) | Key prefix `soren:`. `keys()` preserves storage key order. `watchKey` fires on cross-tab `storage` events for `soren:<key>`. `claimOnce` expires after `ttlMs` (default `30_000 ms`). | Used by stores (`notes`, `reminders`, `flashcards`, `focus`, `layout`, etc.) |
| `MockNetworkService` / `MockNetworkPulseService` | Pulse poll `max(1000, probeIntervalSec * 1000)` ms (default `3000 ms`). `getHistory('loading')`: `450 ms`. Speed test: `latency` `110 ms` -> `download` `140 ms` -> `upload` `110 ms` (`~360 ms` total; failed `120 ms`; partial `360 ms`). | `DENIED`, `OFFLINE`, `UNKNOWN` (note: failed/partial speed tests return `ok(SpeedResult)` with `status: 'failed' \| 'partial'`, not `err`) | `historyPoints` ascending by `timestamp` (capped `180`). `outages` & `logs` newest-first (`unshift`, capped `60` / `100`). Outage state machine opens after `2` consecutive failed ticks across `>= 2` targets (`cloudflare-1.1.1.1`, `google-8.8.8.8`, `lagos-ixp`), closes after `2` pass ticks, ignores `> 60_000 ms` sleep/clock gaps. Failed speed test never creates an outage. | Subscribes via `subscribePulse` + `subscribeStateChange`; suspended via `networkRuntime` on `onSuspend`/`onDispose` |
| `MockCommandService` | `interpret`: `0 ms` (`slow`: `750 ms`, `timeout`: `500 ms`). `execute`: `45 ms` per line (`slow`: `180 ms`/line). | `TIMEOUT`, `DENIED`, `INVALID` (empty or ambiguous command) | Checks `classifyCommandRisk` on both `rawCommand` and `resolvedCommand` inside `execute()`. Forged/blocked plans MUST return `DENIED`. | Home AskBar emits `console.openCommand` + `window.open` on handoff |
| `MockConsoleService` | `interpret` / `getHistory` (`loading` fault): `450 ms`. `run`: `40 ms` per initial line, then `900 ms` x 8 heartbeat ticks for `longRunning` (`dev_server`). | `DENIED` (blocked commands on `run()`), `UNKNOWN`, `TIMEOUT` (`stream-fail`) | `getHistory()` returns newest-first (capped `60`), `clearHistory()` empties to `[]` (no re-seed once empty array saved). `run()` re-validates `rawCommand` & `resolvedCommand` against `blocked`, passes ANSI SGR lines (`\x1b[...m`), stops cleanly on `cancel()` (`exitCode: 130`). `redact()` strips secrets before display/copy while keeping 7–40 hex SHAs & UUIDs. | Emits `{ type: 'line' \| 'done' \| 'error' }` on `run` callback; listens to `console.openCommand` |
| `MockNotesService` & `MockNotesQuickService` | `0 ms` default; `loading` fault polls up to `40 * 150 ms` (`6s`) until mode clears; `slowStorageMs` applied | `UNKNOWN`, `INVALID` (`NotesSnapshotSchema`), `DENIED` (`fail-save`) | `NotesSnapshot.notes` ordered with newly quick-captured note prepended (`[fullNote, ...base.notes]`). `NotesQuickService.createQuickNote` trims empty text (`INVALID`), writes `STORAGE_KEYS.NOTES`, emits sync event. | `MockNotesQuickService` emits `notes.syncRequested`; store emits/listens `quickCapture.trigger`, `notes.openNote`, `notes.syncRequested` |
| `MockRemindersService` | Same as `MockNotesService` (`loading` `40 * 150 ms` or `slowStorageMs`) | `UNKNOWN`, `DENIED` (`fail-save`; also when no main process is present) | Reads/writes the main-process `reminders` table over IPC (`scheduler:reminders` / `scheduler:save`); the Stage A `reminders.v1` blob is not a live path. `migrateLegacyReminderSnapshot()` remains exported for legacy snapshots. | Main scheduler fires `reminder.fired`/native notifications; renderer listens for main-delivered actions and `reminders.openReminder` |
| `MockFlashcardsService` | Same `loading` (`40 * 150 ms`) & `slowStorageMs` | `UNKNOWN`, `INVALID`, `DENIED` (`fail-save`) | `buildStudySessionQueue` sorts due cards ascending by `dueAt`. `cramMode` persists nothing. Default `leechThreshold: 5`. Import methods are desktop-only: `pickStudyFlashImport()` returns `ok(null)` and `confirmStudyFlashImport()` returns a typed error in the browser; `cancelStudyFlashImport()` returns `ok(false)`. | Consumes `studyStatsProvider` (`focusMinutesProvider`) |
| `MockFocusService` | `loading` fault waits `4000 ms` | `UNKNOWN`, `DENIED` (`fail-save`); note: invalid JSON silently falls back to `createSeedFocusSnapshot()` | Durations derived strictly from `startedAt`, `pausedMs`, `endedAt`, `clock.nowMs()`. Interrupted/over-12h sessions prompt recovery (`keep N min \| discard`). Cross-midnight sessions split by local day. | `focus.started`, `focus.paused`, `focus.resumed`, `focus.ended`, `timer.alarm`, `notification.push` |
| `MockPlatformService` | Synchronous (`0 ms`) | None (always returns `PlatformOS`) | Maps `win -> win32`, `mac/darwin/iphone/ipad -> darwin`, `linux/x11/cros -> linux`, else `unknown`. | None |
| `MOCK_PROJECTS`, `SearchProviders`, `HomeSuggestions` | `createMockSearchProviders`: `0 ms` (+ `slowSearchMs` `0..1500 ms` in `SearchIndex`). `collectHomeSuggestions`: async `Promise`. | Failing `SearchProvider` or `HomeSuggestionProvider` isolated via `try/catch` | `collectHomeSuggestions()` deduplicates by `label` and caps at `4` chips; falls back to `FALLBACK_HOME_SUGGESTIONS` if `0` remain. | Consumed by `SearchIndex` & `AskBar` |

---

## 4. Discrepancies Found vs Prior `docs/MODULE_CONTRACT.md`

1. **`registerApp` side-effect claim was false:** Prior doc claimed *"Supply `skills?: AskSkill[]` and `homeSuggestions?: HomeSuggestionProvider`"* to `registerApp()` and claimed `registerApp` automatically registers `skills` into `skillRegistry`. In reality (`src/contract/app.ts`, `src/core/registry.ts`), `AppDefinition` has no `homeSuggestions` property, and `registerApp()` ONLY validates `AppManifestSchema` and writes to the App map. Skills and home suggestions are registered manually in `src/modules/registerAll.ts`.
2. **`AnswerCard` type mismatch:** Prior snippet omitted `actions?: AnswerCardAction[]`, `badge?` (`text`), `subtitle?` (`list`), `onSelect` (`list.items`, wrongly named `queryOrAppId`), `onAction` (`action`, wrongly named `appId`), and used `{ title, risk: CommandRisk }` on `risk-confirm` instead of `{ planId, project, risk: CommandRiskLevel, requiresProjectTyping?, onConfirm? }`.
3. **Missing service contracts:** Prior doc contained no `SorenServices` or individual `*Service` signatures and no mock behavioral specification.
4. **`MockFocusService.loadAll` vs other storage mocks:** Unlike Notes/Reminders/Flashcards (which return `err({ code: 'INVALID' })` on Zod schema failure), `MockFocusService.loadAll` silently returns `ok(createSeedFocusSnapshot())`. Stage B should normalize invalid data handling explicitly.
5. **`MockNotesQuickService.createQuickNote` swallows storage errors:** Lines 41–67 catch storage errors and still return `ok(item)` with an in-memory entry; Stage B must return `err` if vault append fails.

---

## 5. Stage B — IPC bridge contract (Phase 6b, response schemas added in 6c)

Contract of every Soren IPC channel (declared in `src/contract/ipc.ts` via `declareChannel`; registry: `IPC_SCHEMAS`).

- **Declaration:** `declareChannel(channel, requestSchema, { response?, permissions?, purpose? })`. `requiredPermissions` uses `Permission` from `src/contract/permissions.ts`; `purpose` feeds `docs/IPC.md`.
- **Request vs response:** every channel has a request `schema`. `response` is optional and defaults to the request schema; channels whose reply has a different shape (for example storage's `Result<T>`) declare their own response schema.
- **Validation both directions:** main side via `validateChannelInput` / `validateChannelOutput` (`src/main/ipc/ipcMainBridge.ts`); renderer side via `WindowSorenApi.invoke` (`src/preload/preload.ts` + `src/contract/ipc.ts`).
- **Registration:** `registerIpcHandlers(handlers, { ipcMain, appPermissions })` (main). Handlers receive already-validated input; their return value is validated against the response schema before it reaches the renderer.
- **Permissions:** `assertChannelPermissions` — an App lacking a channel's required permissions gets a thrown error (`ipcMainBridge.ts`). One `appPermissions` set applies per registration today; per-App resolution from `AppDefinition.manifest.permissions` lands with the App registry (6g).
- **Tests:** `src/contract/__tests__/ipc.test.ts` (declaration, request/response validation, permissions) and `src/main/ipc/__tests__/ipcMainBridge.test.ts` (fake `IpcMain`). Vitest only collects `src/**/__tests__/**/*.test.ts`.
- **Window global type:** `WindowSorenApi` in `src/contract/ipc.ts`; preload exposes it as `window.soren`.

---

## 6. Stage B — storage (Phase 6c)

- **Database:** `userData/storage/soren.db` via `SqliteStore` (`src/core/storage/sqliteStore.ts`), using `node:sqlite`. WAL, `busy_timeout=5000`, `foreign_keys=ON`, `PRAGMA integrity_check` on open.
- **Migrations:** driven by `PRAGMA user_version`. Versions must be positive integers, ascending, and unique. Each pending migration runs inside `BEGIN IMMEDIATE … COMMIT` after a synchronous `.migrate-v<N>.bak` copy; a failed migration rolls back and keeps the previous version.
- **Backup semantics:** `SqliteStore.backup()` checkpoints the WAL and copies the file. This is safe while the main process is the only writer (single-instance lock); once engines open the database (6g), backups must pause writers via the ServiceSupervisor.
- **KV service:** `createElectronStorage(store)` (`src/main/storage/electronStorage.ts`) implements `StorageService`. Values are JSON in `storage_kv(key TEXT PRIMARY KEY, value TEXT NOT NULL, updatedAt INTEGER NOT NULL)`. `get` returns `ok(null)` for missing keys and `err INVALID` for corrupt JSON; `set` rejects values JSON cannot represent (`undefined`, functions, BigInt) with `err INVALID`; `keys(prefix)` / `clear(prefix)` match literal prefixes (`substr`, not `LIKE`).
- **IPC channels:** `storage:get|set|remove|keys|clear` (`src/main/storage/electronStorageIpc.ts`), all requiring the `storage` permission, with separate request and `Result<...>` response schemas.
- **Atomic JSON files:** `atomicWriteJson(file, value)` (`src/main/storage/atomicJson.ts`) writes a temp file, fsyncs, then renames, keeping the previous content as `.bak`. Used for settings/themes/layouts that are re-validated with Zod on read.
- **Boot failure:** a corrupt or unreadable database shows an error dialog with the file path and quits; it does not crash the main process.
- **Tests:** `src/core/storage/__tests__/sqliteStore.test.ts`, `src/main/storage/__tests__/electronStorage.test.ts`, `src/main/storage/__tests__/electronStorageIpc.test.ts`, `src/main/storage/__tests__/atomicJson.test.ts`.
