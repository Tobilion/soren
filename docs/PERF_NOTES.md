# Stage A Performance Notes & Verified Measurements

Every metric below lists its exact **status** (`MEASURED` vs `NOT RUN`), **recorded number**, **environment/dataset**, and **measurement method**. Zero numbers are estimated or extrapolated.

---

## 1. Vitest Pure-Logic Benchmarks (`MEASURED` in Current Freeze State)

Measured via `npm test` (Vitest 5.1.0, Node.js environment, Linux container) directly on the frozen Stage A codebase:

| Suite / Benchmark | Test File | Recorded Measurement | Dataset & Method |
| --- | --- | --- | --- |
| **Global Search (`SearchIndex`) — 10 queries** | `src/core/__tests__/brain.test.ts` | Per-query times `[SearchTiming-10]`: `"stu"` **3.58 ms** (16 hits), `"csc 301"` **2.70 ms** (15 hits), `"oja"` **0.68 ms** (10 hits), `"avl"` **0.66 ms** (15 hits), `"mtn"` **0.60 ms** (15 hits), `"netpulse"` **1.52 ms** (10 hits), `"lagos"` **1.28 ms** (11 hits), `"eng 204"` **1.41 ms** (15 hits), `"sqlite"` **1.23 ms** (10 hits), `"due"` **1.16 ms** (15 hits). Max query: **3.58 ms** (budget `<100 ms`). Total test time: **26 ms**. | `performance.now()` around `searchIndex.query()` across `>=300` seeded docs in `createMockSearchProviders`. |
| **Notes Search — 5,000 notes** | `src/modules/notes/__tests__/notesLogic.perf.test.ts` (moved from `notesLogic.test.ts` in Phase 6e item 7; recorded under Stage A `npm test`) | Per-query times `[NotesSearch-5000]`: `"avl"` **11.81 ms** (5,000 hits), `"csc 301"` **2.70 ms** (1,000 hits), `"oja"` **2.74 ms** (1,000 hits), `"lagos"` **3.00 ms** (5,000 hits), `"sqlite"` **4.84 ms** (1,000 hits). All `< 50 ms`. | `performance.now()` inside Vitest iterating 5,000 generated `NoteItem` objects in `filterNotes()`. |
| **Notes Large Document Render & Word Count** | `src/modules/notes/__tests__/notesLogic.test.ts` | `[NotesHugePerf]`: 200,000-char Markdown preview **8.47 ms**; 1 MB paste word count (`40,002` words) **2.59 ms**. Full file test time: **53 ms**. | `performance.now()` calling `renderNoteMarkdown()` (capped 12,000-char preview) & `countWords()` on 200k / 1 MB strings. |
| **Soren DB open, 95.8 MB data** | `scripts/bench-db-open.ts` | DB size **95.8 MB** (2000 rows × ~50 KB payload); `SqliteStore.open` (quick_check each launch) **≈ 150 / 126 / 128 ms**. | `npm run bench:db` (RAN, Nov 25 2026). |
| **Flashcards 10,000-card Session Queue Start** | `src/modules/flashcards/__tests__/treeStats.test.ts` | Entire test runtime **16 ms** (budget `<300 ms`), including building 10,000 synthetic `FlashcardItem` records and running `buildStudySessionQueue()`. | Vitest per-test duration (`treeStats.test.ts`). |
| **Focus 10,000-session Aggregation** | `src/services/focus/__tests__/focusTimers.perf.test.ts` (moved from `focusTimers.test.ts` in Phase 6e item 7; recorded under Stage A `npm test`) | Entire test runtime **34 ms** (budget `<100 ms`) across 10,000 generated `FocusSession` records. | Vitest per-test duration aggregating `aggregateDailyFocusMinutes()` + `aggregateByLabel()`. |
| **Reminders 5,000-item Calendar Grid + Occurrences + Bucket** | `src/modules/reminders/__tests__/calendar.test.ts` | `[PERF]` pure calculation: **29.34 ms** (total test duration **33 ms**, budget `<100 ms`). | `performance.now()` over `buildMonthGrid` + `occurrencesInRange` (500-instance cap) + `bucketByDay` across 5,000 generated reminders in Node. **Note:** Pure data calculation only — NOT mounted DOM render! |
| **Full Vitest Suite (22 files, 79 tests)** | All `src/**/__tests__/*.test.ts` | **7.27 s** wall clock (`tests 21%`, `import 71%`, `worker spawn ~213 ms` x 22). | `timeout 40 npm test -- --reporter=verbose`. |

---

## 1a. Serial performance suite (Phase 6e, item 7) — `RAN`

`npm run test:perf` uses `vitest.perf.config.ts` (only `**/*.perf.test.ts`, forks pool,
`fileParallelism: false`, one worker). Three timing-sensitive cases were moved out of
`npm test` with budgets and assertions unchanged:

- `focusTimers.perf.test.ts` — 10,000 sessions under 100 ms.
- `notesLogic.perf.test.ts` — 5,000-note search under 50 ms, 200k preview under 100 ms, 1 MB paste.
- `network.perf.test.ts` — NetworkService stub swap with server-rendered UI (30 s timeout).

Verified Nov 26 2026: `npm run test:perf` **3 files / 3 tests passed**; `npm test`
**39 files / 170 tests passed** twice consecutively with no flake. The older numbers
in section 1 were measured on the Stage A freeze state via `npm test`.

---

## 2. Production Build Bundle Sizes (`MEASURED` via `vite build`)

Measured from `npm run build` (`vite v8.3.8`) on the frozen codebase (`✓ built in 1.27 s`, `2,773` modules transformed):

| Artifact (`dist/`) | Uncompressed Size | Gzip Size | Notes |
| --- | --- | --- | --- |
| `dist/assets/index-*.js` | **1,698.82 kB** | **476.47 kB** | Single main client bundle (triggers Vite's `> 500 kB` chunk warning; no route/app `React.lazy()` code-splitting applied yet in Stage A). |
| `dist/assets/index-*.css` | **106.66 kB** | **28.98 kB** | Tailwind v4 + `tokens.css` + `@fontsource` CSS rules. |
| `dist/assets/regexWorker-*.js` | **0.62 kB** | — | Dedicated module Web Worker for `RegexTesterTool` (`250 ms` ReDoS guard). |
| `dist/index.html` | **0.76 kB** | **0.37 kB** | Entry HTML shell. |
| Self-hosted `@fontsource` fonts (`woff`/`woff2`) | Bundled into `dist/assets/` | — | `inter`, `fraunces`, `jetbrains-mono` local font files (zero external Google Fonts network calls). |

---

## 3. UI Architecture Performance Guards (`READ` in Code)

- **Virtualized Long Lists:**
  - `NotesListPane.tsx` virtualizes note rows (`ROW_HEIGHT = 82 px` + overscan) so 5,000 notes mount a bounded viewport slice.
  - `FlashcardsLibraryPane.tsx` virtualizes card rows (`ROW_HEIGHT = 82 px` + overscan) for 10,000-card decks.
  - `FocusWindow` (`src/modules/focus/Window.tsx`) virtualizes session log rows (`ROW_H = 48 px`).
- **Calendar Occurrence Cap (`src/modules/reminders/logic/calendar.ts`):** `occurrencesInRange(..., maxInstances = 500)` stops expanding recurring items after 500 instances per rendered Month/Week/Agenda range.
- **Home Particle Loop Budget (`src/shell/Home/useHomeParticleLoop.ts`, `particleEngine.ts`):**
  - Particle caps: `low <= 1200`, `medium <= 2500`, `high <= 4000`, `DPR <= 2`.
  - Loop modes: `home` (60 fps target), `ambient` (30 fps when windows open), `reduced` / `static` (`0` RAF), `stopped` (`0` RAF when fullscreen, hidden tab, or Animation Off).
  - Auto-governor steps `high -> medium -> low -> static` if rolling frame time exceeds `24 ms` for ~2 seconds continuously.
- **Suspended App Teardown (`src/modules/network/networkRuntime.ts`):** `subscribePulse` unregisters on `AppLifecycle.onSuspend()` and `onDispose()` (verified by `suspends active pulse subscription on minimize/suspend` unit test).

---

## 4. Browser Runtime Measurements Not Recorded (`NOT RUN` in Current State)

- Cold-launch Chromium choreography timings (`firstParticleAssembledAt`, `wordCompleteAt`, `askVisibleAt`), 60-second Home `usedJSHeapSize` delta, and `10x` rapid replay telemetry from `scripts/e2e/verify-soren.mjs` are **NOT RUN** since Phase 5 code landed.
- Live Chromium scroll frame times for 5,000 notes, 10,000 flashcards, and 5,000 mounted Month calendar cells are **NOT RUN** (only Node data-layer timings above are measured).
