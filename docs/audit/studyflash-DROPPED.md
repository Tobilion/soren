# StudyFlash code dropped in the Soren port (Phase 9)

The Stage B port keeps the product behaviour that Soren can support and records the
rest explicitly. Nothing in this list is silently reimplemented.

| Dropped item | Original location | Why | Replacement / decision |
|---|---|---|---|
| PWA service worker and offline app shell | `client/` (Vite PWA output, `sw.js`) | Soren is an Electron desktop app; the renderer is already local and there is no browser install/update path. | None. Soren ships as a packaged desktop app. |
| IndexedDB snapshot cache | `client/src/idb.js` (`snapshot` store, key `latest`) | Soren stores all app data in main-process SQLite (`storage/soren.db`); a second browser database would create two sources of truth. | SQLite tables in `flashcards_*` (migration v4). |
| Pending-review queue and offline sync | `client/src/idb.js` (`pendingReviews`), client review submit path | Reviews are written directly by the renderer state store to main SQLite; there is no offline/server split to reconcile. | `reviewLog` persisted through `FlashcardsService.saveAll` and the import transaction. |
| Server Express API and routes | `server/src/routes/*.js` | Soren is a single-user desktop process, so HTTP endpoints and CORS are unnecessary. | Typed Zod IPC channels in `src/contract/` and `src/main/`; service interface `FlashcardsService`. |
| Server-side auth/session plumbing | `server/src/` (Express session handling, if present) | Single local user; no network boundary. | Not ported. |
| Browser "online only" export buttons | `client/` export UI | Soren exports directly from the in-memory filtered card list. | CSV and Anki TSV downloads in `FlashcardsLibraryPane`. |
| Browser service worker update prompts | `client/` | No service worker. | Not ported. |

Kept and ported: Year → Semester → Course → Topic hierarchy, cards with tags and
optional images, SM-2 scheduling (one shared module, divergences documented), review
history, streaks/heatmap/leeches, CSV and Anki TSV exports, and the StudyFlash SQLite
data itself through the read-only copy import.

Evidence for the dropped list is the StudyFlash audit (`docs/audit/studyflash.md`) and
the source tree itself; no Soren runtime path imports IndexedDB, a service worker, or
the StudyFlash Express server.
