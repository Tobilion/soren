# Soren IPC contract (Phase 6 audit)

Source of truth: `src/contract/ipc.ts` (`declareChannel`, `IPC_SCHEMAS`,
`validateChannelInput`/`validateChannelOutput`) and the declaration sites listed
below. Every handler is validated in main; the preload revalidates responses.
Permissions are advisory today (one renderer; see `docs/SECURITY.md`).

| Channel | Direction | Input schema | Response schema | Required permission | Declared in |
|---|---|---|---|---|---|
| `storage:get` | renderer → main | `{key: string}` | `Result<JsonValue>` | `storage` | `src/main/storage/electronStorageIpc.ts` |
| `storage:set` | renderer → main | `{key: string, value: JsonValue}` | `Result<void>` | `storage` | same |
| `storage:remove` | renderer → main | `{key: string}` | `Result<void>` | `storage` | same |
| `storage:keys` | renderer → main | `{prefix?: string}` | `Result<string[]>` | `storage` | same |
| `storage:clear` | renderer → main | `{prefix?: string}` | `Result<void>` | `storage` | same |
| `storage:integrity` | renderer → main | `{}` | `{result: string, durationMs: number}` | `storage` | same |
| `storage:stageA:export` | renderer → main | `{}` | `StageAExportSchema` | `storage` | same |
| `storage:stageA:dryrun` | renderer → main | `{data: StageAExportSchema}` | `StageADryRunSchema` | `storage` | same |
| `storage:stageA:import` | renderer → main | `{data: StageAExportSchema}` | `StageAImportResultSchema` | `storage` | same |
| `scheduler:missed` | renderer → main | `{}` | `ReminderItem[]` | `storage` | `src/contract/scheduler.ts` |
| `scheduler:reminders` | renderer → main | `{}` | `ReminderItem[]` | `storage` | same |
| `scheduler:save` | renderer → main | `{items: ReminderItem[]}` | `{ok: true}` | `storage` | same |
| `dnd:get` | renderer → main | `{}` | `{enabled: boolean}` | `notifications` | `src/contract/dnd.ts` |
| `dnd:set` | renderer → main | `{enabled: boolean}` | `{enabled: boolean}` | `notifications` | same |
| `services:status` | renderer → main | `{}` | `ServiceStatus[]` | none | `src/contract/serviceStatus.ts` |
| `services:retry` | renderer → main | `{id: string}` | `{ok: true}` | `process.spawn` | same |
| `reminder:action` | main → renderer | — | `{item: ReminderItem}` | none | `src/contract/reminderAction.ts` |
| `reminder:snoozed` | main → renderer | — | `{item: ReminderItem}` | none | same |
| `dnd:changed` | main → renderer | — | `{enabled: boolean}` | `notifications` | `src/contract/dnd.ts` |
| `services:watch` | main → renderer | — | `ServiceStatus[]` | none | `src/contract/serviceStatus.ts` |

Test-only channels (`test:echo`, `test:guarded`, `fake:echo`, `fake:strict`) are
declared inside test files and are not reachable from the shipped renderer.

## Phase 7-8 engine and chrome channels

These channels follow the same Zod-validated bridge. Schemas live in the contract
file named below; `permissions` is the advisory manifest permission checked by the
main bridge.

| Channel | Direction | Input | Response | Permission | Declared in |
|---|---|---|---|---|---|
| `network:latest` | renderer → main | `{}` | latest pulse sample | none | `src/contract/networkEngine.ts` |
| `network:history` | renderer → main | `{range: 24h\|7d\|30d}` | history snapshot | none | same |
| `network:outages` | renderer → main | `{range}` | persisted outages | none | same |
| `network:log` | renderer → main | `{filter?}` | test/outage log | none | same |
| `network:settings:get` | renderer → main | `{}` | engine settings | none | same |
| `network:settings:set` | renderer → main | `{patch: object}` | engine settings | none | same |
| `network:speedtest` | renderer → main | `{}` | speed-test result | none (explicit click) | same |
| `network:consent:get` / `:set` | renderer → main | `{}` / `{granted}` | consent record | none | same |
| `network:pulse` / `:state` / `:progress` | main → renderer | — | streams | none | same |
| `console:pickFolder` | renderer → main | `{}` | `{canceled, path}` | `fs.read` | `src/contract/consoleEngine.ts` |
| `console:projects:list` | renderer → main | `{}` | project list | `fs.read` | same |
| `console:projects:register` | renderer → main | `{path}` | project or error | `fs.read` | same |
| `console:projects:remove` | renderer → main | `{id}` | `{ok}` | `fs.read` | same |
| `console:preflight` | renderer → main | `{project, command, cwd?}` | preflight result | `fs.read` | same |
| `console:checkpoint` | renderer → main | `{project}` | checkpoint or error | `fs.read` | same |
| `console:run` | renderer → main | `{planId, project, command, cwd?}` | run handle or error | `process.spawn` | same |
| `console:cancel` | renderer → main | `{runId}` | `{canceled}` | `process.spawn` | same |
| `console:runEvent` | main → renderer | — | streamed output | none | same |
| `window:titlebarOverlay` | renderer → main | `{color, symbolColor, height?}` | `{ok}` | none | `src/contract/windowChrome.ts` |
| `window:toggleMaximize` | renderer → main | `{}` | `{maximized, fullscreen}` | none | same |
| `window:state` | renderer → main | `{}` | `{maximized, fullscreen}` | none | same |

## Phase 9 flashcards channels

The renderer never opens SQLite or the filesystem. Main copies the chosen
StudyFlash database (plus `-wal`/`-shm`) to a temp directory, hashes the original
before and after the copy, and binds the dry-run report to that exact copy. The
confirm handler re-checks both hashes, writes a `VACUUM INTO` backup under
`<userData>/storage/backups/`, and applies the import in one transaction.

| Channel | Direction | Input | Response | Permission | Declared in |
|---|---|---|---|---|---|
| `flashcards:load` | renderer → main | `{}` | `Result<FlashcardsSnapshot>` | `storage` | `src/contract/flashcardsImport.ts` |
| `flashcards:save` | renderer → main | `{snapshot}` | `Result<void>` | `storage` | same |
| `flashcards:import:pick` | renderer → main | `{}` | `Result<FlashcardsImportReport \| null>` (null = picker canceled) | `fs.read` | same |
| `flashcards:import:confirm` | renderer → main | `{token: string (1-128)}` | `Result<FlashcardsImportResult>` | `fs.read`, `storage` | same |
| `flashcards:import:cancel` | renderer → main | `{token: string (1-128)}` | `{canceled: boolean}` | `fs.read` | same |
