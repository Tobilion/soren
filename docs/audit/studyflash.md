# Soren Stage B Intake Audit — StudyFlash

Read-only exploration (`node --version` observed; `node -e` line diff of the two SM-2 files;
shell greps). Nothing was run, modified, or deleted.

## 1. Entry points & runtime

| Area | Path | Notes |
|---|---|---|
| Server HTML | `client/index.html` | loads `/src/main.jsx` |
| Client boot | `client/src/main.jsx` | `createRoot().render(<ToastProvider><App/></ToastProvider>)`; registers `/sw.js` when `import.meta.env.PROD` |
| Server entry | `server/src/index.js` | Express; `PORT = process.env.PORT || 4000`; serves `client/dist` statically when present |
| Server scripts | `server/package.json`: `"start": "node src/index.js"`, `"dev": "node --watch src/index.js"` | |
| Dev mode | `client/package.json` `"dev": "vite"` (Vite 5.4), proxy `/api → http://localhost:4000` (client/vite.config.js:6–10) | |
| Build | `client/package.json` `"build": "vite build"` → `client/dist/` (exists: index.html, assets, sw.js, manifest, inter fonts) | |
| Windows launcher | `Play StudyFlash.bat` | starts server, opens browser at `http://localhost:5173` |

## 2. Dependencies

- Client (`client/package.json`): `@fontsource/inter ^5.2.8`, `framer-motion ^12.42.2`, `react ^18.3.1`, `react-dom ^18.3.1`; devDeps `@vitejs/plugin-react ^4.3.1`, `vite ^5.4.8`. Installed: react/react-dom 18.3.1, vite 5.4.21, framer-motion 12.42.2. Licenses: MIT (react, react-dom, vite, plugin-react, framer-motion); OFL-1.1 (@fontsource).
- Server (`server/package.json`): `cors ^2.8.5`, `express ^4.19.2`. Installed: cors 2.8.6, express 4.22.2 (MIT).
- **No direct deps on server** — uses built-in `node:sqlite` (README: Node ≥ 22.13). Observed `node --version`: **v24.18.0**. Engine: `{"node": ">=22.13"}` (server/package.json).

## 3. Data storage (exact paths)

- **SQLite DB:** `server/studyflash.db` (+ live WAL `-shm`/`-wal`), default via `server/src/db.js:6` — `process.env.DB_PATH || path.join(__dirname, '..', 'studyflash.db')`. Git-ignored.
- **Schema** (db.js:25–75): `years`, `semesters`, `courses`, `topics`, `flashcards` (incl. `ease_factor REAL DEFAULT 2.5`, `interval REAL`, `repetitions INTEGER`, `due_date TEXT`), `review_logs`, `study_sessions` (kind CHECK 'work'|'break'), indexes on due_date/topic_id, review_logs.flashcard_id, study_sessions.started_at.
- **Offline browser data (PWA):** IndexedDB `studyflash` — stores `snapshot` (key `'latest'`) + `pendingReviews` (`client/src/idb.js`). Dropped in Stage B port? — Soren Stage B uses SQLite everywhere; IndexedDB/offline-sync stays deferred (decision later).
- **Env files:** none found. `.gitignore` ignores `server/studyflash.db*` and `.env`.

## 4. SM-2 duplication (Phase 9 parity)

- **Authoritative:** `server/src/sm2.js` (`applySm2`, `previewIntervals`) — used by `server/src/routes/review.js:3`.
- **Mirror:** `client/src/sm2local.js` (`applySm2Local`, `previewIntervalsLocal`, `formatIntervalDays`) — used by `client/src/api.js:3` for offline reviews/previews.
- **Status: equivalent** (Node line-diff of both files: only comments/whitespace differ).
- Key constants (both): rating→quality `[2,3,4,5]` (Again=2, Hard=3, Good=4, Easy=5); failure → `repetitions = 0`, `interval = 10/(60*24)` (~10 min); rep 1 → 1, rep 2 → 6; later `interval = round(interval * ef)`; Hard → `max(1, round(interval * 0.8))`; EF update `ef + 0.1 − (5 − quality)·(0.08 + (5 − quality)·0.02)`, floor `1.3`; `due = now + interval × 86400 s`.

## 5. Tests

**None.** `**/*.test.*` glob → zero matches; no `"test"` script in client or server package.json. Explicit in `console.config.json:9`: "Neither server/package.json nor client/package.json defines a 'test' script — there's no test suite configured yet." (NOT RUN.)

## 6. Reusable units → `src/engines/studyflash/`

| File | Purpose | Verdict |
|---|---|---|
| `server/src/sm2.js` | SM-2 engine (`applySm2`, `previewIntervals`) | Core → `engines/studyflash/sm2.ts` (shared; ONE module, used by UI preview + service) |
| `server/src/routes/review.js` | Review flow: `GET /review/due` (+`fail_count`), `POST /review/:cardId`, `POST /review/sync`, batch sync | Solid → adapter |
| `server/src/routes/hierarchy.js` + `client/src/views/Browse.jsx` | Deck CRUD Year→Semester→Course→Topic + explorer UI | Solid → adapters |
| `server/src/routes/export.js` + `client/src/components/ExportBar.jsx` | CSV + Anki export | Solid |
| `server/src/routes/dashboard.js` + `server/src/routes/stats.js` + `client/src/statsLocal.js` | Dashboard + Stats | Solid; **stats logic duplicated** server↔client (documented, see §7) |
| `client/src/views/Review.jsx` + `client/src/components/SessionBuilder.jsx` | Review session UI, scope, cap, cram, leech filter | Solid |
| `client/src/views/Focus.jsx` + `server/src/routes/sessions.js` | Pomodoro/Focus timer | Solid |
| `client/src/views/TopicView.jsx` | Topic view with leech flagging | Solid |
| `client/src/api.js` + `client/src/idb.js` | API layer + offline fallbacks (sync queue) | Solid; IndexedDB sync dropped in Stage B (SQLite is authoritative) — decision logged |
| `client/src/sm2local.js` + `client/src/leech.js` | Mirror SM-2 + `LEECH_THRESHOLD = 5` | Merge into shared module |
| `client/src/components/Heatmap.jsx`, `client/src/views/Stats.jsx` | Heatmap levels 0–4, weekday bars, focus split | Solid |

## 7. Dangers

- **Secrets:** grep `api[_-]?key|secret|password|token` across server/client → **zero matches**. No env credentials.
- **Hardcoded ports/paths:** `server/src/index.js:16` (PORT 4000), `server/src/db.js:6` (DB path), `client/vite.config.js:8` (proxy), `Play StudyFlash.bat` + `console.config.json` (5173/4000, relative paths).
- **Duplicated logic to watch in Stage B** (Soren rule: one shared module, parity test):
  1. SM-2: server ↔ client mirrors.
  2. `LEECH_THRESHOLD = 5`: `server/src/leech.js` ↔ `client/src/leech.js`.
  3. Stats: `server/src/routes/stats.js` ↔ `client/src/statsLocal.js`.
  4. Scope filtering: SQL (`review.js`) vs `filterByScope` (Review.jsx).
- **Schema/format drift risk:** server compares `due_date <= datetime('now')`; client normalizes `due_date.replace(' ', 'T')`; both assume `YYYY-MM-DD HH:MM:SS`. Soren SQLite schema must capture this (documented superset).

## 8. Exports

- CSV: `GET /api/export/csv?topic_id|course_id|semester_id|year_id` → attachment `studyflash-export.csv`, header `question,answer,topic,course,semester,year`, RFC4180-style quoting (`csvEscape`).
- Anki: `GET /api/export/anki` → `studyflash-anki.txt`, TSV `question\tanswer`, newlines→`<br>`, tabs→spaces. Online-only in UI.

## 9. Port-worthy user-visible features (Phase 9 scope)

- Review flow with 4 ratings (1–4 keys), "next review in X" previews, session cap, cram mode (no SM-2 persistence), Again requeue, leech filter (🔥).
- Streaks (current/longest), 26-week heatmap (levels 0–4 from `reviews + focusMin/25`), weekday bar chart, focus-time split.
- Focus/Pomodoro (configurable work/break, pause/resume/skip).

## 10. Files read (evidence)

Root: `CLAUDE.md`, `README.md`, `Play StudyFlash.bat`, `console.config.json`, `UNIVERSAL_CONTEXT.md`, `UPGRADE_PROMPT.md`, `.gitignore`.
Server: `server/package.json`, `server/src/index.js`, `server/src/db.js`, `server/src/sm2.js`, `server/src/leech.js`, `server/src/routes/{hierarchy,flashcards,review,dashboard,export,sessions,stats}.js`.
Client: `client/package.json`, `client/vite.config.js`, `client/index.html`, `client/src/{main.jsx, App.jsx, api.js, idb.js, hooks.js, sm2local.js, statsLocal.js, leech.js, styles.css}`, `client/src/views/{Dashboard, Browse, TopicView, Review, Focus, Stats, Landing}.jsx`, `client/src/components/{SessionBuilder, ExportBar, Heatmap, Modal, Skeleton, SpotlightCard, TextScramble, Toast, CountUp, DonutRing,EntityModal, GlowOrb, MagneticButton, PageProgress, TubelightNav, ScrollProgressBar}.jsx`, `client/public/sw.js`, `client/public/tobi-footer.js`.

**Verification status:** read-only exploration only (node --version, diff, shell greps); nothing run, modified, or deleted.
