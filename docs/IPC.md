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
| `scheduler:missed` | renderer → main | `{}` | `ReminderItem[]` | `storage` | `src/main/scheduler/remindersIpc.ts` |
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
