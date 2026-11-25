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
| `reminders.v1` | reminders module (scheduler, 6e) |
| `flashcards.v1`, `flashcards.ui.v1` | flashcards |
| `toolbox.ui.v1`, `tool.history.v1` | tools |
| `focus.sessions.v1`, `focus.settings.v1`, `timers.v1` | focus/timers |
| `network.data.v1`, `network.settings.v1` | network |
| `console.history.v1` | console |

## Tier 2 — Real tables (`StoreMigration`, `src/core/storage/sqliteStore.ts`)

| Table | Phase | Notes |
|---|---|---|
| `storage_kv` | 6c | KV engine itself |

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
