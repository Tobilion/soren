# Soren — Storage Architecture Map (Phase 6c)

Three tiers; the schedule below decides which tier new data goes to. Single source of truth:
each datum lives in exactly one tier.

## Tier 1 — KV (SQLite `storage_kv`, `src/main/storage/electronStorage.ts`)

Keys validated by `src/core/storage/keys.ts` (namespace allowlist, 200-char cap).
Current keys (`src/core/storage.ts`):

| Key | Owner |
|---|---|
| `layout.v1` | `src/shell/layout/` |
| `appearance.v1` | theme/appearance stores |
| `windows.v1` | `src/shell/Desk/` (window state) |
| `wallpaper.image.v1` | unused today (DECISIONS) |
| `workspaces.v1`, `dock.v1`, `scenes.v1` | shell state |
| `shortcuts.v1`, `notifications.v1`, `palette.recents.v1` | shell |
| `ask.history.v1`, `notes.v1`, `notes`... (`notes.*`) | notes/tooling |
| `notifications.dnd.v1` | **Main-owned** Do-not-disturb flag (Phase 6e item 5); tray and UI read/write it over `dnd:get` / `dnd:set`, main broadcasts `dnd:changed`. The renderer's `notifications.v1` `dnd` field is a legacy mirror and is ignored on hydrate under IPC. |
| `reminders.v1` | **Legacy only**: read once by main at startup to import Stage A reminders into the `reminders` table. Never written by the renderer (Phase 6e item 2). |
| `flashcards.v1`, `flashcards.ui.v1` | flashcards |
| `toolbox.ui.v1`, `tool.history.v1` | tools |
| `focus.sessions.v1`, `focus.settings.v1`, `timers.v1` | focus/timers |
| `network.data.v1`, `network.settings.v1` | network |
| `console.history.v1` | console |

## Tier 2 — Real tables (`StoreMigration`, `src/core/storage/sqliteStore.ts`)

| Table | Phase | Notes |
|---|---|---|
| `storage_kv` | 6c | KV engine itself |
| `reminders` | 6e | Single source of truth for reminders (id, title, dueAt, snoozedUntil, repeat, completedAt, firedAt, missed, lastOccurrenceAt, createdAt, updatedAt). Written by the renderer over `scheduler:save`, ticked/fired by the main scheduler. Older v2 databases gain missing columns in place on open (`ensureReminderColumns`). |

## Tier 3 — Atomic JSON files (`src/main/storage/atomicJson.ts`)

| File | Phase | Notes |
|---|---|---|
| (`userData/*.json` per consumer) | 6c+ | settings/themes/layouts re-validated with Zod on read |

## Schedule (who owns which tier)

| Data | Tier | Phase |
|---|---|---|
| Reminders (due items, missed-reminder records) | Real tables | **6e** (main-process scheduler queries due items) |
| Network samples/outage state | KV (`network.data.v1`) | **7** |
| Notes vault | Real tables | Before Phase 10 (export at 8) |
| Flashcards + review log | Real tables | **9** |
| Settings, themes, layouts, dock, shortcuts | KV / atomic JSON | 6c+ (consumers in 4) |

Rule: nothing is stored in two places. Where the old `MockStorageService` (localStorage)
held something, the new durable home is the tier in the table above — migration from
Stage A is 6d. See `docs/audit/MAPPING.md` §15 for data locations.

## Reminders ownership (Phase 6e)

- The main-process `reminders` table is the only live store. The renderer reads it over
  `scheduler:reminders` and writes the full pending list over `scheduler:save`.
- The main scheduler is the only component that ticks, fires notifications and writes
  `firedAt` / `lastOccurrenceAt` / `missed`. The renderer has no scheduler timer and
  never dispatches a reminder notification.
- `scheduler:save` re-arms the single next-due timer immediately, so a reminder created
  for "now" fires without waiting for the cap.
- A stale renderer snapshot (loaded before a fire) cannot rewind an occurrence: the table
  keeps the already-fired state when `dueAt` and snooze are unchanged
  (`preserveFiredState` in `src/main/scheduler/remindersTableStore.ts`).
- `reminders.v1` is read exactly once at startup to import Stage A reminders (idempotent,
  deduplicated by id). It is never written again. Without a main process (browser
  preview), the Reminders App reports that it needs the desktop app instead of falling
  back to the blob.

## Do-not-disturb ownership (Phase 6e, item 5)

- `notifications.dnd.v1` is the only source of truth for DND, owned by main. The tray
  menu and Settings UI use `dnd:get` / `dnd:set` over IPC; main broadcasts
  `dnd:changed` so both views stay in sync.
- When DND is on, the scheduler skips both the native notification and the
  `reminder:action` event (no in-app toast or action execution).
- Native toast buttons (Windows) offer **Open** and **Snooze 10 min**. Snoozing writes
  `snoozedUntil` in the table, re-arms the timer, and broadcasts `reminder:snoozed` so
  the UI refreshes. Button support on macOS/Linux depends on the OS; `NOT RUN` for a
  real Windows toast in this environment.
