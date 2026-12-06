# Soren Stage B: MAPPING — Soren Services → Reusable Units

Maps each Soren typed service interface (`docs/MODULE_CONTRACT.md`) to the existing
reusable unit in the three source projects (audit docs: `project-console.md`,
`netpulse.md`, `studyflash.md`). The adapter is the thin wrapper behind the Soren
service interface; the engine is copied/adapted, UI stays untouched.

All verdicts (`copy-as-is` / `adapt` / `rewrite` / `skip`) come from the audit docs.

## 1. StorageService → engines

| Soren service | Source unit | Adapter home | Notes |
|---|---|---|---|
| `StorageService` (`src/contract/services.ts`) | Local Project Console storage — key-value reader/writer (see `project-console.md`) | `src/engines/console/storage/` + `StorageServiceAdapter` | Storage lives in console engine; Soren shell uses it. Probe `project-console.md` for paths/formats. |
| (no counterpart) | NetPulse `db.py` SQLite schema (see `netpulse.md`) | — | New in Soren: SQLite key-value store; capture NetPulse schema as superset (see netpulse doc). |

## 2. NetworkService → NetPulse engine (`src/engines/netpulse/`)

| Soren method | NetPulse source unit | Notes |
|---|---|---|
| `runSpeedTest(onProgress)` | `live_sampler.py` (Ookla CLI + speedtest-cli byte-counter + Cloudflare fallback), `ookla_source.py`, `ookla_parse.py`, `cloudflare_source.py`, `sources_base.py` | Phase 7 sizes this. |
| `getHistory(range)` | NetPulse `db.py` sample tables + retention/downsample policy | New storage table in Soren. |
| `getOutages(range)` | NetPulse outage detection (see `netpulse.md`) | N-consecutive-failure logic adapted. |
| `getLog(filter)` | NetPulse `log_query.py` / logger | Adapt. |
| `getSettings()` / `setSettings()` | NetPulse `db.py` settings table | Adapt. |
| `subscribePulse` / `subscribeStateChange` | NetPulse live sampler callback pattern | Adapt. |

## 3. NetworkPulseService → NetworkService (aliased, per SERVICE_SWAP_GUIDE §3)

Same instance as `NetworkService` in `src/services/index.ts` (do NOT start a second probe interval).

## 4. CommandService → Local Project Console planner

| Soren method | LPC unit |
|---|---|
| `interpret(input)` | LPC command matching pipeline (blocklist → risk classifier → confirm gates) |
| `execute(plan, onLine)` | LPC executor (see `project-console.md`) |

## 5. ConsoleService → Local Project Console (`src/engines/project-console/`)

| Soren method | LPC unit |
|---|---|
| `interpret(text)` | LPC deterministic matcher + history store |
| `run(plan, onEvent)` | LPC execution engine (pty/shell, checkpoint on high) |
| `createCheckpoint(project)` | LPC checkpoint logic (git stash snapshot) |
| `getProjects()` | LPC project discovery |
| `getHistory()` / `togglePinHistory()` / `clearHistory()` | LPC conversation history store |

## 6. NotesService → Local Project Console vault reader (see `project-console.md`)

## 7. NotesQuickService → LPC vault quick-capture

## 8. RemindersService → Local Project Console scheduler (`core/scheduler`)

## 9. FlashcardsService → StudyFlash engine (`src/engines/studyflash/`)

| Soren method | StudyFlash unit |
|---|---|
| `loadAll()` / `saveAll()` | StudyFlash schema, SM-2, review/stats (see `studyflash.md`) |
| SM-2 parity | `docs/audit/studyflash-SM2-PARITY.md`; Soren keeps one shared module (`src/engines/studyflash/sm2.ts`) used by UI preview + service |

## 10. FocusService → Soren Stage A (`src/modules/focus/*`) — new, ported to `src/engines/focus/` in Phase 9 if it has Stage B items

## 11. PlatformService → `process.platform` via Preload (`src/contract/chrome.ts` mapping already in SERVICE_SWAP_GUIDE)

## 12. AiService (optional) — deferred (not in Stage B scope per `docs/STAGE_B_PLAN.md`)

## 13. SearchProvider → Soren `SearchIndex` + LPC repo map (see `project-console.md`)

## 14. HomeSuggestionProvider → Soren Home suggestions (new; model on LPC context)

## Full SERVICE_SWAP_GUIDE §1 inventory → adapter home

| # | `src/services/*.mock.ts` | Adapter |
|---|---|---|
| 1 | `storage/storage.mock.ts` | `StorageServiceAdapter` |
| 2 | `network/network.mock.ts` | `NetworkServiceAdapter` → `src/engines/netpulse/` |
| 3 | `network/networkPulse.mock.ts` | aliased to NetworkService |
| 4 | `command/command.mock.ts` | `CommandServiceAdapter` → `src/engines/project-console/` |
| 5 | `console/console.mock.ts` | `ConsoleServiceAdapter` → `src/engines/project-console/` |
| 6 | `notes/notes.mock.ts` | LPC vault reader/writer |
| 7 | `notes/notesQuick.mock.ts` | LPC quick-capture |
| 8 | `reminders/reminders.mock.ts` | LPC scheduler + native Notification |
| 9 | `flashcards/flashcards.mock.ts` | `FlashcardsServiceAdapter` → `src/engines/studyflash/` |
| 10 | `focus/focus.mock.ts` | `FocusServiceAdapter` → `src/engines/focus/` (exists already in Stage A) |
| 11 | `platform/platform.mock.ts` | Preload direct `process.platform` read |
| 12 | `projects/projects.mock.ts` | workspace project scanner (fs.readdir) |
| 13 | `search/searchProviders.mock.ts` | Soren SearchIndex (Renderer) |
| 14 | `suggestions/homeSuggestions.mock.ts` | dynamic contextual provider (Renderer) |

## 15. Data locations (verified during intake) & migration paths

### Original data locations

| Project | Primary data | Exact paths / formats (from audits) |
|---|---|---|
| Local Project Console | `data/` via `server/dataPath.js` (`CONSOLE_DATA_DIR` or repo-relative `data/`) | `data/conversations/index.json` + `data/conversations/<id>.{json,ndjson}` (sessions, per `conversationStore.js`); per-project `<project>/.console/sessions/<id>.{json,ndjson}`; other dirs: `backups/`, `telemetry/`, `users/`, `workspace-exports/`, files: `auto-start.json`, `clipboard-history.json`, `dev-urls.json`, `learned-intents.json`, `notifications.json`, `schedules.json`, `tuning.json`, `users.json`, `.cache/` |
| NetPulse | SQLite DB beside `db.py` | `C:\Users\tobil\Desktop\Projects\netpulse\netpulse.db` (default; `NETPULSE_DB` override); tables `measurements`, `outages`, `failed_tests`, `settings`, `logger_errors`, `skipped_runs` |
| StudyFlash | SQLite server DB + browser IndexedDB | `C:\Users\tobil\Desktop\Projects\StudyFlash\server\studyflash.db` (`DB_PATH` default; WAL `-shm`/`-wal` observed); tables `years`, `semesters`, `courses`, `topics`, `flashcards` (incl. `ease_factor REAL DEFAULT 2.5`), `review_logs`, `study_sessions`; browser IndexedDB DB `studyflash` (stores `snapshot` + `pendingReviews`) |

### Soren's data locations (pinned in Phase 6a, via `app.getPath('userData')`)

| Target | Notes |
|---|---|
| `app.getPath('userData')` root (Windows: `C:\Users\tobil\AppData\Roaming\Soren` — VERIFIED only after 6a) | single source of truth |
| `userData/<app-id>/` per App | Paths module, used by all services (one place, verified in Phase 6a) |
| SQLite DBs (6c) | via SQLite driver (node:sqlite or better-sqlite3 — decision in STAGE_B_PLAN) |

### Migration (provenance + non-destructive, originals stay independent)

| From | To | Method (Phase) |
|---|---|---|
| LPC `data/` + `<project>/.console/sessions/` | Soren chat history (8e) | copy → import (dry-run report → confirm); originals untouched |
| NetPulse `netpulse.db` | `NetworkService` SQLite (7) | read from a copy → import → verify counts |
| StudyFlash `server/studyflash.db` | `FlashcardsService` SQLite (9) | read read-only from a copy → import in one transaction; backup before |
| Browser prototypes | Soren (6d) | JSON export → import flow, non-destructive |
| Originals → Soren-from-old-data | — |Originals are never modified (ABSOLUTE RULE 1 of Phase 6.0) |
