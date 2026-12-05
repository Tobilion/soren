# StudyFlash — PARITY MATRIX (Stage B port source, Phase 9)

Method: every row is filled; `status` ∈ ported / adapted / redesigned / dropped-with-approval.
Every dependency on `node:sqlite` gets a **packages.zip-style snapshot test**: run server, import fixture DB, export cards — hash + compare.

## 1. Core product (parity-first: keep semantics, reskin UI)

| Capability | Original (path) | Soren home | Status | Test |
|---|---|---|---|---|
| Decks: Year → Semester → Course → Topic (CRUD) | `server/src/routes/hierarchy.js`, `client/src/views/Browse.jsx` | Same routes/endpoints ported | ported | parity via API snapshot |
| Cards (front/back, tags, notes links) | `server/src/db.js`, routes | same schema superset | ported | counts + sample card hash |
| SM-2 engine | `server/src/sm2.js` | `src/engines/studyflash/sm2.ts` — ONE shared module (no duplicate) | adapted — divergences documented, Needs decision | **parity test: legacy SM-2 on 320 generated inputs vs Soren's — 261 divergent rows classified; see `docs/audit/studyflash-SM2-PARITY.md` (do not silently fix)** |
| Review flow | `server/src/routes/review.js`, `client/src/views/Review.jsx` | Same semantics: due cards, scopes, cap, cram, Again-requeue-at-end, ratings 1–4 keys | ported | snapshot (counts + review_log totals) |
| Rating → next-interval previews | `server/src/sm2.js` `previewIntervals` + client mirror | client preview (same logic) | ported | |
| Streaks (current/longest) | `server/src/routes/dashboard.js` + `client/src/statsLocal.js` (duplicated — document) | `src/engines/studyflash/stats.ts` shared | ported | |
| Heatmap (26-week, levels 0–4) | `server/src/routes/stats.js`, `client/src/components/Heatmap.jsx` | `stats.ts` | ported | |
| Focus/Pomodoro timer | `client/src/views/Focus.jsx`, `server/src/routes/sessions.js` | adapt → `src/engines/focus/` | ported | |
| Session history (study_sessions) | `server/src/db.js` | Soren SQLite | ported | |
| Exports: CSV | `server/src/routes/export.js` | adapt → Soren | ported | `exportFlashcardsCsv` on the filtered card list; UI download |
| Exports: Anki | `server/src/routes/export.js` | adapt → Soren | ported | `exportFlashcardsAnkiTsv`; UI download |
| Offline (PWA) | IndexedDB (`client/src/idb.js`) | **dropped in Stage B** (SQLite is authoritative) | dropped-with-approval | recorded in `docs/audit/studyflash-DROPPED.md` |

## 2. SM-2 duplication findings (audit-confirmed)

- `server/src/sm2.js` (authoritative, `applySm2`, `previewIntervals`)
- `client/src/sm2local.js` (mirror, equivalent per line-diff, uses `formatIntervalDays` + `previewIntervalsLocal`)
- Constants: quality map `[2,3,4,5]`; failure → `repetitions = 0`, `interval = 10/(60*24)`; rep 1 → 1, rep 2 → 6; `interval = round(interval * ef)`; Hard → `max(1, round(interval * 0.8))`; EF + 0.1 − (5 − q)(0.08 + (5 − q)·0.02), floor 1.3; `due = now + interval × 86400 s`.
- Stage B: single shared SM-2; parity test on ≥ 200 inputs; legacy copied to `test/fixtures/legacy-sm2.js` with provenance; report all divergences; don't silently change legacy.

## 3. Data continuity (Phase 9)

| Item | Original | Soren home | Status | Test |
|---|---|---|---|---|
| DB read-only from a copy | `server/studyflash.db` (WAL: -shm/-wal present) | copy → import | ported | source hash before/after (git status of StudyFlash + sha256 of db) |
| Schema mapping | years/semesters/courses/topics/flashcards/review_logs/study_sessions | Soren SQLite superset with `legacy_json` | ported | schema-snapshot test |
| Leech (threshold 5, fail_count) | `server/src/leech.js` + schema | ported | ported | `isCardLeech` unit tests |
| Import flow | n/a (existing DB is native) | `Open ServerDB → Copy → Import (dry-run → confirm)` flow in Phase 9 | new | round-trip: counts + sample cards + review totals |
| Real service | Express routes + SQLite server | `RealFlashcardsService` over typed IPC → `flashcards_*` SQLite tables | ported | same contract test for `MockFlashcardsService` and `RealFlashcardsService` |
| 10k review start | n/a | in-memory queue + session creation | measured | `docs/audit/studyflash-PERF.md`; max 3.91 ms vs 500 ms budget |

## 4. Known UI additions (Stage A mock lacks) — decided in Phase 9

- Dark window + stacked tilted cards (Stage A already has deck grid; Soren adds stacked tilt)
- Four rating pills with next-interval labels (already in Stage A — keep)
- Stats sheet (Soren design)

## 5. Risk: leech/leech-flag divergence

Duplicated logic (server leech.js ↔ client leech.js) — flagged in audit; single source needed in Soren (`engines/studyflash/leech.ts`).

## 6. Test characterization (all — none exist in StudyFlash)

None found (`**/*.test.*` → 0 matches; no "test" scripts). To be **ported** in Phase 9: none to port; new parity tests (SM-2 ≥ 200 inputs, export snapshots, DB import round-trip, 10k-card start time).

## 7. Runtime facts (VERIFIED)

- Server engine: `node:sqlite` (README: Node ≥ 22.13; observed v24.18.0) — no native modules.
- Licenses: react/react-dom/vite/plugin-react/framer-motion MIT; framer-motion **MIT**; @fontsource OFL-1.1. Server deps: cors 2.8.6, express 4.22.2 (MIT).
