# Autonomous run — progress log

## Phase 7 — verdict: PASS WITH NOTED RISKS

- Commits (all on local `main`): `4c5bbfa` (Cloudflare fallback throughput port + flaky console test moved to perf), `6f047a0` (worker ready handshake, main-side test persistence, packaged probe extended to Network screens), `c4ee933` (TTL/IPv6 ping samples, CLI setup instructions, real-only error wording), plus the Phase 7a–7e commits already made before this run (`c6af73a`, `4288f67`, `bff0bf3`, `7d8b74d`, `052d5a3`).
- Gates: `npm run lint` 0; `npm test` 55 files / 224 tests; `npm run test:perf` 4 files / 4 tests. Clean `npm ci` was verified in Phase 6.
- Packaged proof: rebuilt NSIS installer, silent install, `npm run verify:packaged` → rootChildren 1, Network window opens, all Network tabs clicked, zero failed resources, zero exceptions, zero console errors, exit 0.
- Live run: no consent → Cloudflare fallback 67.35/63.91 Mbps with real byte transfers; consent stored → Ookla CLI 1.2.0.84 ran (81.49/108.31 Mbps, engine label `ookla`). DB after run: `netpulse_samples=55`, `netpulse_tests=4`, `netpulse_outages=0`. No `speedtest.exe`/`ping`/Soren processes remained after quit (wait for taskkill cascade required).
- Consent gating: `--accept-license`/`--accept-gdpr` only when stored consent exists (unit test); no CLI spawn without consent; UI opens a consent dialog and shows a metered-connection note + winget setup instructions.
- Source projects untouched: `git -C .../netpulse status --short -- '*.py' '*.js' '*.html'` empty (HEAD 9310bfc5). Only pre-existing `__pycache__` entries dirty.

### NOT RUN (exact manual steps)
1. Captive portal detection: connect to a portal network, open Network → Measure, run a test, confirm redirect is reported; not simulated here.
2. VPN behavior: connect a VPN, run ping + fallback, confirm expected routing; not run.
3. Physical Wi-Fi disconnect/reconnect outage demo: disconnect Wi-Fi for >2 poll ticks, confirm outage row opens; reconnect for 2 ticks, confirm closure; simulated only via state-machine tests.
4. Real OS suspend/resume with `powerMonitor`: not triggered physically; injected-clock test `resets an active outage after a long sleep gap` passed.
5. Same measurement side-by-side in standalone NetPulse UI: not run; CLI values shown in Soren only.

### Still simulated
- `scripts/service-worker.mjs` for console/studyflash/storage engines; Stage A mock services outside Network; `usedDataGb: 0` health field; outage cause stays `unknown` (never guessed); background-monitoring explicit setting + tray indicator not implemented (polling only while window visible); hourly min/max/p95 downsampling is a documented backlog item.

### Decisions / needs decision
- Ookla CLI is user-installed (winget, per-user), never bundled; license text unverified → **needs decision** for bundling.
- Fallback host lives in engine config (`speed.cloudflare.com` default, overridable), not in UI.
- No force-push; tag `phase-7-done` created fresh (not moved).

## RESUME POINT — Phase 8 not started (context budget exhausted)

State: `main` is clean and pushed through `eaab672` with `phase-7-done` on the same commit. No Phase 8 files exist yet except Soren's pre-existing Stage A console mocks.

### Phase 8 sub-step checklist (do in order; commit locally after each)
1. **8a Engine port (no UI):** read-only source at `C:\Users\tobil\Desktop\Projects\Project console` (`server/` contains the engine: `intents/`, `routes/`, `wsHandlers/`, `safety/`, `sessions/`, `checkpoint*`, `projectDiscovery`, Ollama client). Consult `docs/audit/console-PARITY.md` and `console-PARITY.md` in the source. Port matching pipeline, safety layers, project discovery, checkpointing and conversation/history into `src/engines/project-console/`; write `ConsoleEngineAdapter` implementing the existing `ConsoleService`; run in a utility process behind typed Zod IPC; port the original test suite as characterization tests without editing assertions. Prove source untouched with `git -C <source> status --short -- '*.js' '*.ts'` and HEAD hash.
2. **8b Chat button + conversation:** TopBar/Dock persistent Chat, default `Ctrl+Shift+Space`, shared conversation store with Console App and Home AskBar, deterministic first / AI only when enabled, risk cards, streaming, clear/new, copy.
3. **8c Console App redesign:** parity UI with history search/pin/rerun, plan cards, output panel, checkpoints, safety log, settings; always-dark mono surface; no AI dependency.
4. **8d Real execution + safety + cwd escape hardening:** throwaway repos/dummy children only; never touch real projects/ports.
5. **8e Data continuity:** import from original console data dir into copies, never modify the source.
6. Full Phase 8 audit (Steps 1–7), packaged proof with `verify:packaged` extended to Chat + Console, then push only if PASS/PASS WITH NOTED RISKS and no blockers; create/push `phase-8-done`.

### Remaining phases (same loop)
- **Phase 9 StudyFlash:** find DB; if unreadable, generated fixture DB, real import NOT RUN, list every SM-2 divergence without fixing legacy.
- **Phase 10 Power tools:** scanner/port manager tests only against throwaway dirs and dummy children; Phase 10 item 5 DEFERRED.
- **Phase 11 Map/Editor:** function-level call graph is OUT of scope.
- **Phase 12 Ship:** CI file written but NOT RUN locally; auto-update disabled; no releases published.

### NOT RUN carried forward
Captive portal, real VPN, physical Wi-Fi outage demo, physical suspend, side-by-side standalone NetPulse comparison (see Phase 7 section above for exact manual steps).

### Needs decision carried forward
Ookla CLI bundling/license; Soren license and third-party notices before publishing; Phase 9 SM-2 divergences; any "ask me" item discovered in later parity matrices.

### Still simulated carried forward
`scripts/service-worker.mjs` (console/studyflash/storage placeholders until their real engines land), Stage A mocks outside Network, outage cause `unknown`, background-monitoring setting/tray indicator, hourly min/max/p95 downsampling backlog.

## Phase 8 — verdict: PASS WITH NOTED RISKS (follow-up evidence, zero blockers)

- History rewrite: only `origin/main..HEAD` was rewritten. The 11 unpushed commits are `fe361eb` (8a), `dec81b8` (8b), `e7172fc` (8c), `f23bad6` (8d), `46fa59b` (8e), `2efd45a` (8f), `76fe161` (8g), `e8cf3a4` (packaged verify), `297b463` (audit fixes), `a02659b` (test fix), `1d401ff` (docs). Follow-up commits: `b75810c` (real registry + main execution), `82702b2` (packaged Console proof), `7eef52d` (24 LPC rows), `bf0b865` (empty-registry no-match).
- Fake-secret rewrite proof: `git grep` over every unpushed commit tree and the worktree finds no complete `xoxb-`, `ghp_`, `AKIA`, `glpat-` or `AIzaSy` token. Removed-token lines still appear in `git log -p` only as deletions relative to already-pushed `origin/main`; pushed history was not touched and `origin/main` remains `c85a099`.
- Real registry/execution: Console projects now come from the native folder picker, are canonicalized (syntax + realpath + directory check) and persisted at Electron `userData/console/projects.json`. The renderer is sandboxed and has no `child_process`; `CONSOLE_RUN`/`CONSOLE_CANCEL`/`CONSOLE_RUN_EVENT` stream through typed main IPC. `MockConsoleService` remains only for browser preview and Node tests.
- Packaged proof (`npm run verify:packaged`, exit 0): added `soren-e2e-app` through the picker hook, plan card appeared, dev server ran and streamed `soren-e2e-ready`; first PID 52988/port 63085 was gone after Stop; second PID 56804/port 64510 was gone after graceful quit; `Get-NetTCPConnection` showed only the 9333 harness CDP listener while running and `[]` after quit; zero failed resources, exceptions or console errors. One post-build launch timed out before exposing the CDP page (no Soren process or 9333 listener remained); the immediate retry produced this evidence.
- Safety table: 17 obfuscated/case-varied dangerous commands classified, every blocked row throws `BlockedCommandError` and asserts `spawnFn` was never called (31 focused tests). Checkpoint proof: throwaway git repo checkpoint created and `restoreCheckpoint` restored the edited file.
- LPC port: 24 of 516 active battery rows run deterministically (19 unique phrases), covering `run_project` -> `dev_server`, `run_tests`, and `git_status`. The remaining 492 are NOT RUN: 7 NLP-GATE unit rows (no Soren equivalent), 7 multi-intent rows, 72 how-to/knowledge-answer rows, and 406 rows for intents Soren does not implement or that need semantic ranking.
- Service worker: no Console simulation remains in `scripts/service-worker.mjs`; it is the generic supervised-engine worker whose only simulated behaviour is the `SOREN_SERVICE_BOOT_MS` boot delay.
- Gates after all changes: `npm run lint` 0; `npm test` 66 files / 284 tests; `npm run test:perf` 4/4; `npm run dist` succeeded; `npm run verify:packaged` exit 0.
- Source untouched: original LPC repository HEAD `c8723ebe`, `git status --short -- '*.js' '*.ts'` empty.

### NOT RUN (Phase 8)
1. Full semantic LPC characterization suite — 492/516 rows, reasons and counts above; the embedding model is not part of Soren.
2. Native folder-picker OS dialog click — packaged verification uses the documented main-only `SOREN_E2E_PICK_FOLDER` launch hook; the dialog itself was not clicked.
3. Real AI/Ollama path — AI remains opt-in and disabled by default.
4. Real project discovery from the original LPC data directory — registry is picker-driven and persisted; no legacy data import.
5. Checkpoint restore in a non-git folder — refused by policy, so no restore was attempted.

### Needs decision (Phase 8)
- Non-git project folders: checkpoint refused (safest default); confirm if Tobi wants `git init` on registration.
- Ollama endpoint/model and AI opt-in UX.
- Whether to port the remaining 492 LPC rows (mostly intents outside Soren's scope) in a later phase.

## Phase 8h — verdict: PASS WITH NOTED RISKS (zero blockers)

Phase 8h is a chat/chrome/NetPulse-skills phase, not a full LPC intent port. Commits on
local `main`: `5677e77` (8h-0 parity), `062de74` (8h-1 real cwd / signed codes / npm
preflight), `7edbb73` (8h-2 chat UI and persistence), `743560f` (8h-3 NetPulse skills),
`b811fc4` (8h-4 merged title bar and Dock visibility), plus this audit/docs commit.
Phase start was `edb7983`; tag `phase-8-done` remains there.

### Step 1 — inventory
- 8h-0..8h-4 changed 65 files (+5,753/−621 across the phase). Largest: packaged
  verification script 692 lines, `main.ts` 418, Console `Window.tsx` 367, `index.css`
  358, Console `logic/chat.ts` 352. No new `src/` file over 400 lines; the two over-400
  files (`main.ts`, verification script) were already over 400 before 8h.
- No `package.json`/lockfile and no `src/vendor` changes in 8h (`git diff --name-only
  edb7983 -- package.json package-lock.json src/vendor` empty).

### Step 2 — acceptance evidence (✅ unless marked)
- ✅ 8h-0 parity table with every user-facing row marked ported / will port / deferred and
  reasons: `docs/audit/console-chat-PARITY.md` (247 lines added).
- ✅ Signed exit codes: `-4058`/`-4092`/`-4048` keep the sign and map to plain language;
  unknown negatives show `System error` with the code; tests `exitCodes.test.ts`.
- ✅ Real cwd and real command: plan card renders registered absolute `cwd`; fake
  `cd ~/... &&` prefix removed; `preflight.test.ts` + packaged plan probe.
- ✅ npm preflight: missing root `package.json` refuses to run with a clear message;
  subfolder `package.json` returns a scoped Run suggestion. `CONSOLE_PREFLIGHT` is
  re-checked in main; 104-line preflight test file.
- ✅ Chat UI: sidebar new/rename/delete/filter, thread, composer, empty/loading/error
  states, tokens only for theme colors, manifest `surface: 'default'`. `conversations.test.ts`
  covers caps/title/rename/delete/filter; packaged keyboard probe proves Enter send and
  Shift+Enter newline.
- ✅ Message types: user text, plan (command/cwd/risk/reasons/Run/Explain/Cancel),
  streaming output with Stop/Copy/Copy redacted, result summary, error card. Blocked plans
  render `console-plan-blocked` and no Run button (`planCard.test.ts`).
- ✅ Nothing auto-runs: plan cards call `useConsoleRuns.runPlan` only from a click; single
  active run guard; unmount cancels (`useConsoleRuns.ts`), so minimize/suspend runs nothing.
- ✅ Persistence: `console.conversations.v1`, caps 30/120/400, malformed entries dropped,
  storage errors propagated (`conversations.test.ts`).
- ✅ AI: deterministic matcher first; header shows `Ready · AI off` and a disabled,
  labeled `AI helper (not configured)` slot; no Ollama wiring.
- ✅ NetPulse: status/last outage/today/speed test matched before commands; only
  `NetworkService` used; consent-absent/failed/denied opens the existing dialog; no
  auto-run; results/empty/error cards (`networkSkills.test.ts`).
- ✅ Title bar: `titleBarStyle: 'hidden'` + overlay height 36; packaged probe measured
  TopBar height 36, drag region `drag`, right padding 137.3px, content right 1146px vs
  1283px viewport; outer maximize IPC toggled and restored.
- ✅ Dock: default Always, persisted auto-hide/hidden, focus/hover reveal, delayed hide,
  transform-only motion; packaged rects: Always bottom 621 (viewport 719), Auto-hide 695,
  Hidden 695, restored 619; no dock under maximized windows.
- ✅ No Console traffic-light duplicate: no such code in `src/modules/console`; shared
  `WindowChrome` caption buttons are in-app window chrome. Native title bar is the hidden
  frame + Window Controls Overlay only.
- ✅ Themes: packaged DOM cycle applied cream `rgb(244,239,230)`, graphite `rgb(14,14,16)`,
  midnight `rgb(10,18,36)`, restored the initial theme; contrast unit tests green.
- ✅ Packaged verification: chat keyboard send, plan, Run, streamed `soren-e2e-ready`,
  Stop (PID 64164/port 60730 gone), second run then quit (PID 42040/port 59895 gone),
  `listenersAfterQuit: []`, zero failed resources/exceptions/console errors.
- ✅ Installer: rebuilt `release/Soren Setup 1.0.0.exe`, silent install exit 0; installed
  `Soren.exe` SHA-256 `1161C0CC…D19759` equals `release/win-unpacked/Soren.exe`.

### Step 3 — universal gates
- `npm run lint` (tsc strict + eslint + boundaries): 0 errors, boundaries pass.
- Boundary proof: injecting `import '@/shell/chrome/titleBarOverlay'` into
  `notes/logic/notesHelpers.ts` made `check-boundaries` exit 1 with the exact violation;
  restoring the file returned it to pass.
- `npm test`: 74 files / 339 tests passed, 0 failed, 0 skipped.
- `npm run test:perf`: 4 files / 4 tests passed.
- Hardcoded scan: colors appear only in theme/tokens, the overlay color parser and its
  tests, and the native BrowserWindow pre-paint fallback (`#f4efe6`/`#1c1a17`, replaced by
  theme colors on first paint). Text-size literals (`text-[10px]`/`[11px]`) follow an
  existing 76-use component convention; no new raw color was added to Console.
- Forbidden API scan: no `localStorage`/`fetch`/`setInterval` in the 8h UI; `Date.now` is in
  pure logic with injectable clocks; the only timer is the 220ms Dock hide delay.
- Vendor: `src/vendor` unchanged (hashes `8D85035F…` and `7C3EBB39…`); no WebGL/canvas work
  in this phase.
- Runtime: packaged verification produced zero console errors/exceptions; no Soren/Electron
  process and no 9333 listener remained after the run.
- Animation: Dock hides via `translate`/`transform`; `[data-animation='off']` sets
  `--dur-base: 0ms` and disables transitions; Reduced shortens it; no non-transform/opacity
  animation added.
- Docs: `docs/IPC.md` now lists network/console/window channels; `docs/DECISIONS.md` records
  the 8h decisions and debt. `npm run format:check` still reports 159 pre-existing files
  (not a required gate and not introduced by 8h).

### Step 4 — fakery / security
- No TODO/FIXME/`as any`/`@ts-ignore`/swallowed catch in the 8h shipped files. Mock services
  remain only for browser preview and tests.
- New IPC: `window:titlebarOverlay` (string colors/height 24–64), `window:toggleMaximize`
  and `window:state` (empty input). No paths, commands or filesystem access; handlers use the
  current main window only. Console channels remain schema-validated with `fs.read` /
  `process.spawn` declarations. No secrets were added.
- Race probes: double Run is blocked by `runningPlanId`; rapid Dock setting changes persist
  the last value; malformed conversation payloads are rejected; packaged run was repeated
  after Stop and after a graceful quit.

### Step 5 — P8 + 8h deep checks
- Deterministic-before-AI characterization test present; AI slot off.
- Obfuscated dangerous commands: 31 focused tests assert blocked rows never call `spawn`;
  `cwd` escape tests cover outside-project paths; checkpoint create/restore on a throwaway
  git repo passed.
- Children/no ports: first run stopped with PID/port gone; second run survived until app
  quit, then PID/port gone; `Get-NetTCPConnection` after quit empty.
- LPC port remains 24/516 rows (reasons in the parity doc); no regression claimed.

### Defects found and fixed (all minor; no blockers)
1. Stale IPC doc omitted Phase 7/8/8h channels — added the channel/permission table.
2. Restored snapped windows kept stale pixel rects after Dock inset changes — `sanitizeWorkspaceWindows`
   now recomputes snapped geometry from the current canvas.
3. Packaged verification reused the real `userData` profile — added the main-only
   `SOREN_E2E_USER_DATA` launch hook and an isolated throwaway profile.
4. Composer setter assumed `<input>` while chat uses `<textarea>`; phrase updated to
   `run the site`. Fixed with a tag-aware setter.
5. Dock focus/hover probes sampled at fixed delays and were flaky — now wait for the
   expected `data-dock-revealed` state (behavior unchanged).
6. Misleading macOS traffic-light CSS comment — corrected; macOS is not a packaged target.

### NOT RUN (manual steps for Tobi)
1. Native double-click on the TopBar to maximize: the drag region and maximize IPC are
   proven, but the OS double-click gesture itself was not synthesized. Manual: double-click
   an empty part of the TopBar, expect maximize; double-click again, expect restore.
2. Clicking the native minimize/maximize/close overlay buttons: they are OS-drawn and not
   reachable via CDP. Manual: click each control; close should go to tray per policy.
3. macOS traffic-light layout: not a build target (`electron-builder --win --x64` only).
4. Physical suspend/resume while a Console run is active: code cancels on unmount and the
   packaged minimize/unmount path is read, but no physical suspend was triggered.
5. Real Ookla speed test launched from the chat card with the consent dialog: consent logic
   is unit-tested; no live CLI run was made in this phase.
6. Clean `npm ci`: package files are unchanged in 8h; the Phase 6 clean-install proof still
   applies, but it was not re-run.
7. Full screenshot sweep of all themes: DOM colors were cycled in the packaged app; no
   screenshot comparison was captured.

### Simulated / mocked (explicit)
- NetPulse skill tests use fake samples/outages; the packaged speed test was not run.
- Console packaged runs use a throwaway `soren-e2e-app` and a temporary `userData` profile.
- `MockConsoleService` remains for browser preview/tests only; packaged execution is real.
- AI remains disabled; no Ollama call exists.

### Needs decision
- Whether macOS ever becomes a build target (requires a platform-specific traffic-light
  inset; WCO env vars are Windows/Linux).
- Whether to add an explicit renderer double-click handler (not added to avoid toggling twice
  on top of native drag-region behavior).
- Whether to port the remaining 492 LPC rows and the deferred chat intents (file/git/tool
  skills) in a later phase.

## Phase 9 - Real flashcards (implementation + audit evidence)

Commits on local `main`: `3841258` + `3022748` (9a reader), `4e13834` (9b shared SM-2 and
parity report), `54404da` (9c/9d real service + verified import), `1ba8dbf` (9e perf),
`6e66fff` (schema split), plus the audit-fix commit that contains this report. Pushed to
`origin/main`; tag `phase-9-done`.

### 9a - Read-only source reader (RAN)
- `src/engines/studyflash/import/reader.ts` (+ split `legacyTables.ts`) opens a copied
  StudyFlash SQLite database read-only, runs `PRAGMA quick_check`, maps years/semesters/
  courses/topics/cards/reviews/sessions/tags/media, and preserves unmapped columns in
  `legacy_json`.
- Fixture tests cover duplicates, missing fields, orphans, invalid dates/ratings/numbers,
  BOM/replacement characters, unsupported media, unknown columns and the anomaly cap.
- Real source inspected **read-only from a copy** at
  `C:\Users\tobil\Desktop\Projects\StudyFlash\server\studyflash.db` plus its `-wal`/`-shm`.
  Counts: 2 years, 2 semesters, 2 courses, 2 topics, 0 cards, 0 reviews, 0 sessions. Source
  hashes before/after copy: db `5C9DEC18...`, wal `2DBA0521...`, shm `4FAB4A29...` (unchanged).
- The original database was never opened for writing; generated fixture databases are used
  for deterministic tests.

### 9b - One shared SM-2 module and parity (RAN; Needs decision)
- `src/engines/studyflash/sm2.ts` is the only runtime SM-2 implementation; all UI/store
  imports point at it. Legacy code copied verbatim to `test/fixtures/legacy-sm2.js` with
  StudyFlash commit `3512f98c...` and source SHA-256 `821687F2...`.
- 320 generated inputs: 59 exact matches, 261 divergences, 0 unclassified. Causes: Again
  interval (80), Again quality map (64), Easy bonus (76), first/second review (5), Good
  growth guard (22), Hard policy (78), Hard sub-day reset (30). Full table and the three
  options are in `docs/audit/studyflash-SM2-PARITY.md`. No legacy behaviour was changed.
- **Needs decision (Tobi):** keep Soren's engine, port the legacy policy, or add a per-card
  scheduler flag.

### 9c - Dry-run, backup, one transaction, verification, idempotence (RAN)
- Main copies the chosen `.db` + sidecars to the OS temp directory, hashes the original
  before/after, and returns a token-bound dry-run report (counts, anomalies, duplicates,
  unknown columns, sample ids). Confirm re-checks the original hash, the copied database
  hash and the read fingerprint, writes a `VACUUM INTO` backup under
  `<userData>/storage/backups/`, imports in one transaction and verifies counts, sample
  cards (including scheduling fields and `legacyJson`), review totals and the source hash.
- Deterministic `sf-*` ids make a second import insert zero rows; the test asserts the
  second run reports 9 skipped rows and leaves 2 cards / 2 reviews / 1 session.
- Tests: `store.test.ts` (3), `importManager.test.ts` (7), `flashcardsIpc.test.ts` (7).

### 9d - Real service + exports + dropped code (RAN)
- Electron now selects `RealFlashcardsService` over typed IPC; browser preview/tests keep
  `MockFlashcardsService`. `flashcardsServiceContract.test.ts` runs the same core contract
  against both and exercises the real import end-to-end.
- Migration v4 adds `flashcards_nodes`, `flashcards_cards`, `flashcards_reviews`,
  `flashcards_settings` and `flashcards_legacy_sessions`; save/import are single transactions.
- CSV and Anki TSV exports are unchanged and still available in the library pane. The original
  path did not support `.apkg`, so none was added.
- The simulated `studyflash` supervisor entry was removed from `SUPERVISED_SERVICE_IDS`;
  `scripts/service-worker.mjs` now backs only the remaining console/storage placeholders.
- Dropped PWA service worker, IndexedDB snapshot cache, pending-review queue and offline
  sync are recorded in `docs/audit/studyflash-DROPPED.md`.

### 9e - 10k-card review start (MEASURED)
- `flashcards.perf.test.ts`: 30 runs on 10,000 cards. All-due: median 0.10 ms, p95 0.21 ms,
  max 2.05 ms. Only-10-due (full scan): median 1.05 ms, p95 1.76 ms, max 7.79 ms. Budget
  500 ms. Method and all runs are in `docs/audit/studyflash-PERF.md`.

---

## Phase 9 audit (Steps 1-7 + P9)

### Step 1 - Inventory
- 53 files changed in Phase 9: 44 files (+3740/-27) in the feature commits and 20 files
  (+775/-46) in the audit-fix commit `ee63d00`; 11 files appear in both. The audit fixes are
  committed as `ee63d00`.
- Five largest files: `scripts/verify-packaged-render.mjs` 1173 lines (test harness, not
  shipped), `src/main/main.ts` 452, `src/modules/flashcards/flashcardsStore.ts` 360,
  `src/engines/studyflash/import/reader.ts` 354, `src/modules/flashcards/FlashcardsReviewStage.tsx`
  337.
- Split candidates: the verifier is a script and is exempt from the `.ts/.tsx` guideline;
  `main.ts` is 452 lines (418 before Phase 9) and is recorded as debt, not fixed in the audit.

### Step 2 - Acceptance list (verbatim from the Phase 9 prompt)

| Item | Status | Evidence |
|---|---|---|
| Card counts and review-history totals match the source (show numbers). | ✅ | Real source: 2 years / 2 semesters / 2 courses / 2 topics / 0 cards / 0 reviews / 0 sessions. Packaged fixture: 1/1/1/1 + 3 cards / 3 reviews / 1 session; dry-run and result tables both showed 3 cards / 3 reviews; after one rating the stored review total was 4. |
| Import is non-destructive and idempotent; original DB hash unchanged before/after. | ✅ | Real db/wal/shm hashes `5C9DEC18...` / `2DBA0521...` / `4FAB4A29...` unchanged before/after the copy. Packaged fixture SHA-256 `36013b59...` unchanged. Second import: 0 inserted, 9 skipped, table counts unchanged. |
| Parity test results documented; zero silent divergences. | ✅ | 320 inputs, 59 matches, 261 divergences, 0 unclassified; every cause counted in `docs/audit/studyflash-SM2-PARITY.md`. |
| SM-2 exists in exactly one place (grep evidence). | ✅ | `git grep` finds the runtime definitions (`reviewCardSM2`, `previewNextIntervals`, `isCardLeech`) only in `src/engines/studyflash/sm2.ts`; all imports point there. |
| Large deck (10k cards) review starts < 500 ms (state measurement). | ✅ | 30 runs, final max 2.05 ms all-due and 7.79 ms with only 10 due; method in `docs/audit/studyflash-PERF.md`. |

### Step 3 - Universal gates

| Gate | Status | Evidence |
|---|---|---|
| Clean install | ✅ | Clean `npm ci` after removing `node_modules`: 623 packages. 13 vulnerabilities (11 moderate, 1 high, 1 critical) and 4 blocked install scripts (`@google/genai`, `electron-winstaller`, `esbuild`, `protobufjs`) recorded as debt. |
| `tsc --noEmit` / `eslint` / import boundary | ✅ | `npm run lint` exit 0: 0 TypeScript errors, 0 ESLint errors, `check-boundaries.mjs` passed. A temporary forbidden app -> `@/shell/chrome/*` import failed the boundary check, then was removed. |
| Unit tests | ✅ | `npm test`: 81 files / 366 tests passed, 0 failed, 0 skipped. Coverage tooling is not configured, so `logic/` coverage is NOT RUN. |
| Hardcoded values scan | ✅ | `git grep` for hex/rgb/hsl/font-family/z-index in the phase files: zero hits. `ms`: one hit in a test title. `px`: 9 pre-existing fixed-dimension hits (search min-width, card stage min-height, flip button min-width, 44px hit target, heatmap cells, progress radius); no new colors, fonts, z-index or animation durations. |
| Forbidden APIs in UI | ✅ | Hits: `reader.ts` `Date.now()` (legacy date fallback), `sm2.ts` `Math.random` (optional fuzz, default off), `flashcardsStore.ts` `Math.random`/`Date.now` (local id generation), `reviewTransitions.ts` `Math.random` (review id). No `localStorage`, `fetch`, `setInterval` or `XMLHttpRequest` in the phase UI. |
| Vendored components | ✅ | `git diff phase-8h-done..HEAD -- src/vendor` is empty; 3 `<GlassFolder>` mounts (< 4); one WebGL2 canvas (Splash, released after reveal); `GlassReveal21st loop={false}`; `cn` exists; TypeScript 5.8.3. |
| Runtime errors | ✅ | Packaged verifier `PACKAGED RENDER OK`: `failedResources: []`, `exceptions: []`, `consoleErrors: []`. |
| All 3 themes on the phase screen | ✅ | Packaged run cycled cream/graphite/midnight (distinct body backgrounds) and probed the open Flashcards window: surfaces `rgb(251,248,242)`, `rgb(23,23,26)`, `rgb(16,27,51)`; theme restored to cream; no errors. |
| Animation Full/Reduced/Off | ✅ (justified) | `effectiveAnimationLevel` and `getMotionTransition` drive the shared motion path; no new non-compositor animation was added in Phase 9. Pre-existing `transition-colors` on hover/rating controls and `transition-all` on the static review progress fill are color/height transitions, not introduced by this phase. |
| Empty/loading/error/populated states | ⚠️ partial | Populated verified in the packaged app. Empty/loading/error/fail-save are covered by the mock fault modes and store/service tests; the real Electron service has no fault-injection UI, so those states were not opened in the packaged app. |
| Minimize/suspend | ✅ (justified) | No `setInterval`, `setTimeout` or `requestAnimationFrame` in `src/modules/flashcards` or `src/engines/studyflash`; review timing is timestamp-driven and the import runs in main. No polling/subscription is owned by the phase UI. |
| Keyboard-only path | ✅ | Packaged run focused the Confirm button and pressed Enter (`confirmViaKeyboard: true`, fallback click false); card stage focused, Space flipped, `3` rated and progress advanced to `1 / 3`. Modal uses the shared focus-trapped dialog. |
| Docs match code | ✅ | Spot-checked and corrected: `docs/MOCK_DATA.md` (14-day seed), `docs/MODULE_CONTRACT.md` (import methods + mock behaviour), `docs/SERVICE_SWAP_GUIDE.md` (real replacement and `storage`/`fs.read`), `docs/IPC.md` (five channels), `docs/audit/studyflash-PERF.md` (final numbers), `docs/DECISIONS.md` (SM-2 decision and debt). |

### Step 4 - Hallucination & fakery hunt
- **Invented things:** every phase import resolves under `tsc`/Vite; `node:sqlite` is a Node 24
  builtin; the five flashcards IPC channels are declared in `src/contract/flashcardsImport.ts`
  and covered by the schema/permission test. No dangling channel, service method or manifest
  field was found.
- **Fake functionality:** simulation is confined to `*.mock.ts`; the browser preview uses
  `MockFlashcardsService`, Electron uses `RealFlashcardsService`. `scripts/service-worker.mjs`
  still simulates only the remaining console/storage placeholders and no longer mentions
  StudyFlash. No TODO/FIXME/lorem in the shipped phase path; `placeholder=` hits are input
  hints. The only test hook is `SOREN_E2E_STUDYFLASH`, read in main and absent from normal use.
- **Silent failure:** the phase `catch {}` hits are deliberate fallbacks: unserializable legacy
  extras, non-JSON legacy tags, corrupt tag JSON -> `[]`, rollback failure while preserving the
  original error, and download -> clipboard fallback. No `as any` or `@ts-ignore` in the phase.
- **Race & edge probes:** rapid double confirm -> rejected by the second-confirm test; source
  changed after dry run -> rejected; reviewed copy tampered -> rejected; report older than
  30 minutes -> rejected; 10k cards -> measured; duplicate ids -> reader dedupe; BOM,
  replacement characters, invalid dates/ratings/numbers -> reader fixtures. NOT RUN: closing
  the Flashcards window mid-import, 400px/ultra-wide review resize, storage full, very large
  pasted card text, duplicate deck names, RTL/long-word UI. These are listed in `DECISIONS.md`.
- **Security:** five IPC channels, all Zod-validated: `flashcards:load` (`storage`),
  `flashcards:save` (`storage`), `flashcards:import:pick` (`fs.read`),
  `flashcards:import:confirm` (`fs.read`, `storage`), `flashcards:import:cancel` (`fs.read`).
  Wrong token types, a 129-character token and an undeclared channel are rejected by tests.
  The renderer cannot supply a filesystem path: pick uses a main-process dialog (or the E2E
  hook), and confirm accepts only the opaque token. There is no shell execution in the
  flashcards path, and no secret-bearing field is logged or returned over IPC.

### Step 5 - P9 deep checks
- **Source hash before/after:** real db/wal/shm unchanged (hashes above); packaged fixture
  `36013b59...` unchanged after dry-run, confirm, import, review and quit.
- **Counts and review totals:** real source 2 years / 2 semesters / 2 courses / 2 topics /
  0 cards / 0 reviews / 0 sessions; packaged fixture 1/1/1/1 + 3 cards / 3 reviews / 1 session;
  stored after one rating: 4 nodes / 3 cards / 4 reviews / 1 session.
- **Idempotent re-import:** `importManager.test.ts` imports the same reviewed source twice:
  second result 0 inserted / 9 skipped, counts unchanged.
- **SM-2 parity:** 320 generated inputs, 59 matches, 261 divergences, 0 unclassified; rating
  0: 80/80, rating 1: 78/80, rating 2: 27/80, rating 3: 76/80. All causes and the three policy
  options are in `docs/audit/studyflash-SM2-PARITY.md`.
- **Single SM-2 implementation:** `git grep` finds the runtime definitions only in
  `src/engines/studyflash/sm2.ts`; the legacy copy exists only under `test/fixtures/` for
  parity.
- **10k-card start:** final run 0.10/0.21/2.05 ms (all due) and 1.05/1.76/7.79 ms (10 due),
  median/p95/max over 30 runs, far below 500 ms.

### Step 6 - Fix pass (defects only)
1. **Anomaly cap off-by-one (minor, fixed):** 500 real anomalies plus the overflow marker
   exceeded the 500-entry schema cap. Reserved the last slot and changed the message to
   "omitted after 499 entries"; added a 510-row fixture test.
2. **Copy hash was not bound to Confirm (major, fixed):** Confirm re-read the copy but did not
   re-hash it. Added `copyHash` to the pending record, compared it before the re-read, and
   added a test that tampers with the copied DB after the report.
3. **Sample verification missed scheduling fields (major, fixed):** `sameCard` compared front,
   back, tags and images but not lapses, learning step, suspension or timestamps/`legacyJson`.
   Extended the comparison.
4. **Source hashing loaded the whole database (minor, fixed):** replaced `readFileSync` with a
   1 MiB streaming hash so a large StudyFlash DB does not spike memory.
5. **Unbounded import token (minor, fixed):** `confirm`/`cancel` now accept `1..128` characters;
   tests cover a number, an array and a 129-character token.
6. **Manifest did not declare `fs.read` (minor, fixed):** added it to `flashcardsManifest` and
   added a test that every permission required by a flashcards channel is declared.
7. **Import success was replaced by the loading skeleton (minor, fixed):** the modal now calls
   `load(true, true)`; store tests cover silent and normal reloads.
8. **Docs drift (minor, fixed):** `MOCK_DATA.md` 7 -> 14 days; `MODULE_CONTRACT.md` import
   methods and mock behaviour; `SERVICE_SWAP_GUIDE.md` real replacement/permissions;
   `IPC.md` channel table; `PERF.md` final numbers.
9. **Packaged verifier reliability (minor, fixed):** wait for the React root instead of a fixed
   4 s sleep; removed the mis-scoped `importDialogText` diagnostic; added the Flashcards
   three-theme probe.

### Step 7 - Report

1. **Verdict:** `PASS WITH NOTED RISKS` (no blockers; SM-2 policy, packaging workaround,
   dependency audit, a few unrun edge probes and the 452-line `main.ts` remain).
2. **Scorecard:** the Step 2 and Step 3 tables above are the scorecard; every acceptance item
   is ✅ and every universal gate is ✅ or justified, with the four-state gate marked ⚠️ partial.
3. **Defects found:** no blockers; two major (copy-hash binding, incomplete sample comparison)
   and seven minor defects, all fixed in the audit-fix commit and re-tested.
4. **NOT RUN:** real StudyFlash import with actual cards (the source has 0 cards; the packaged
   run used a 3-card fixture). Manual steps: open Flashcards -> Library -> Import StudyFlash,
   choose the real DB, check the dry-run counts, Confirm, confirm "Import verified", start a
   review. Pass = source counts match, source hashes unchanged, no console errors. Also NOT RUN:
   macOS/Linux packaged runs, close-window-mid-import, resize extremes, storage-full, huge
   paste, duplicate deck names, RTL/long-word UI, `npm run format:check` (159 pre-existing
   unformatted files), and coverage (no tooling).
5. **Faked/mocked inventory:** `MockFlashcardsService` for browser preview/tests only; Electron
   uses the real IPC service. `scripts/service-worker.mjs` still simulates console/storage
   placeholders. `SOREN_E2E_STUDYFLASH` is a test-only picker hook in main. The legacy SM-2
   fixture is a verbatim test copy, not runtime. The packaged import fixture is synthetic and
   never committed. Nothing else in the phase path returns constant data.
6. **Debt & deferred:** appended to `docs/DECISIONS.md` under "Debt / deferred (Phase 9 audit)":
   SM-2 policy decision, `main.ts` split, packaging EBUSY workaround, dependency audit, format
   drift, unrun edge probes, and the lack of a legacy-session UI.
7. **Ready for next phase?** Yes. The most likely break is an SM-2 expectation mismatch: Tobi's
   StudyFlash reviews use different Again/Hard/Easy rules, so imported cards will schedule
   differently until the policy decision is made.
8. **Study guide:** read `src/main/flashcards/importManager.ts` (copy/hash/backup/transaction),
   `src/engines/studyflash/sm2.ts` (the one scheduler) and
   `docs/audit/studyflash-SM2-PARITY.md` (divergences/options). After reading, be able to
   answer: why Confirm re-hashes both the original and the copied database; which SM-2
   behaviours differ from StudyFlash and which policy Soren uses today; and how `sf-*` ids make
   a second import idempotent.

### Final gates and packaged evidence (RAN)
- `npm run lint`: exit 0 (tsc, ESLint, boundary check).
- `npm test`: 81 files / 366 tests passed.
- `npm run test:perf`: 5 files / 5 tests passed.
- Clean `npm ci`: 623 packages; warnings recorded above.
- Installer: `release\Soren Setup 1.0.0.exe` installed silently (exit 0) to
  `C:\Users\tobil\AppData\Local\Temp\opencode\soren-audit8-final\Soren.exe`; SHA-256
  `A7588A378F13BE31180A7BBA1557519A32AD406203A31D8787A898CCF9420A5D`, identical to
  `release\win-unpacked\Soren.exe`.
- `SOREN_PACKAGED_EXE=... npm run verify:packaged`: `PACKAGED RENDER OK`; Flashcards import
  dry-run 3 cards / 3 reviews / 1 session, keyboard Confirm, "Import verified", review advanced
  to `1 / 3`, fixture hash unchanged, one backup, zero failed resources/exceptions/console
  errors, and the child dev-server PID/port were gone after quit.

## Phase 9f - SM-2 decision support and export/import path

Status: implementation and docs RAN; real-data branch **NONE** (no source path was pasted). No
scheduling code was changed.

### 9f.1 SM-2 divergence regroup (RAN)
- Regrouped the 261 divergences into the requested root-cause groups. The primary partition sums
  to 261; the "affected" counts overlap because one row can carry more than one difference.
- Counts (primary / affected): rating scale 64/64; first-review rules 5/5; interval rounding 0/0;
  ease floor/ceiling 0/0; lapse handling 46/110; date/time 0/0; Hard policy 48/78; Good growth
  guard 22/22; Easy bonus 76/76.
- Each group has two worked examples and a textbook verdict in
  `docs/audit/studyflash-SM2-PARITY.md`.
- Corrected the Soren Again interval in that report: `0.0007 d` (60.48 s), not `0.000694 d`.
- Due-date check: 261 rows have a `dueAt` difference, but all 261 also have an interval
  difference; **0 due-only rows**. Legacy stores UTC to whole seconds, Soren stores rounded epoch
  milliseconds.
- Textbook verdict: legacy matches first/second review, Good growth and Easy-as-Good; Soren
  matches the EF formula and 1.3 floor; neither matches textbook lapse timing (1 day) or Hard
  modifiers.
- Recommendation: a per-card scheduler flag is the least destructive option (imported cards use
  legacy rules, native cards keep Soren rules). If one policy is preferred, port the legacy
  policy. Keeping Soren's policy is valid only if the rescheduling differences are accepted.
- Imported scheduling fields: new `importManager.test.ts` test asserts card 1 keeps EF 2.5,
  interval 6 days, repetitions 2 and due `2026-01-15T12:00:00Z`; card 2 keeps EF 2.3, interval
  1 day, repetitions 1 and the same due instant. A shared-SM-2 call does not mutate the stored
  row; only an explicit save changes it.

### 9f.2 Real data (NONE)
- No source path was pasted (`<PASTE PATH or NONE>` was left literal). The Phase 9 source at
  `C:\Users\tobil\Desktop\Projects\StudyFlash\server\studyflash.db` has 2 years / 2 semesters /
  2 courses / 2 topics / **0 cards / 0 reviews / 0 sessions**, so it cannot demonstrate real
  cards.
- Exact export steps and formats are documented in
  `docs/audit/studyflash-EXPORT-IMPORT.md`: StudyFlash's **Export CSV** downloads
  `studyflash-export.csv` with `question,answer,topic,course,semester,year`; **Export Anki**
  downloads `studyflash-anki.txt` with two tab-separated columns and `<br>` for newlines. The
  direct routes are `/api/export/csv` and `/api/export/anki`. `/api/snapshot` is an internal
  offline-cache JSON, not an export.
- No real import was run; no database, export, copy or backup was committed.

### 9f.3 Export/import importer (RAN)
- `src/modules/flashcards/logic/csv.ts` now exports `parseFlashcardsTsv` and
  `parseFlashcardsImport`. `parseFlashcardsCsv` detects the StudyFlash `question,answer,...`
  header and maps `year`, `semester`, `course` and `topic` to tags such as
  `year:300_Level`, `semester:Alpha`, `course:CSC_301`, `topic:Algorithms`.
- The existing Flashcards -> Library -> CSV dialog auto-detects Soren CSV, StudyFlash CSV and
  Anki TSV, and shows the detected format in the valid-row status. No layout or color changes.
- Tests: 5 new cases in `csv.test.ts` (StudyFlash CSV, Anki TSV, auto-detection, malformed TSV,
  round-trip) and 1 new case in `importManager.test.ts`. `npm test` is now 81 files / 371 tests.
- Limitation: the dialog is paste-only and imports all rows into one target topic; the StudyFlash
  DB import remains the full-fidelity path for hierarchy and review history.

### 9f.4 Gates and packaged evidence (RAN)
- `npm run lint`: exit 0 (tsc, ESLint, boundary check).
- `npm test`: 81 files / 371 tests passed, 0 failed, 0 skipped.
- `npm run test:perf`: 5 files / 5 tests passed.
- `npm run dist` failed again with `EBUSY` while editing
  `release\win-unpacked\Soren.exe`. Used the documented workaround:
  `electron-builder --dir --config.directories.output=release-audit
  --config.win.signAndEditExecutable=false`, applied metadata/icon with `resedit`, then built
  NSIS with `--prepackaged release-audit\win-unpacked --config.directories.output=release`.
- Installer `release\Soren Setup 1.0.0.exe` installed silently (exit 0) to
  `C:\Users\tobil\AppData\Local\Temp\opencode\soren-audit9f-final\Soren.exe`; SHA-256
  `8BA34FDF3273A1E4C1E47C0E022681DC992CCB2998E47017BCCD6B0437CA0EA4`, identical to
  `release-audit\win-unpacked\Soren.exe`.
- `SOREN_PACKAGED_EXE=... npm run verify:packaged`: `PACKAGED RENDER OK`; Flashcards dry-run
  3 cards / 3 reviews / 1 session, keyboard Confirm, "Import verified", review advanced to
  `1 / 3`, fixture hash unchanged, one backup, three Flashcards themes, zero failed
  resources/exceptions/console errors, and the child dev-server PID/port were gone after quit.
- The packaged verifier does not exercise the new CSV/TSV dialog; that path is covered by unit
  tests. **NOT RUN in the packaged app:** pasting a real StudyFlash CSV/TSV export.

### 9f.5 Docs and decision state
- Updated `docs/audit/studyflash-SM2-PARITY.md`, `docs/audit/studyflash-PERF.md`, this log and
  `docs/DECISIONS.md`; added `docs/audit/studyflash-EXPORT-IMPORT.md`.
- **Needs decision (Tobi):** SM-2 policy (keep Soren / port legacy / per-card flag).
  Recommendation: per-card flag.
- **Deferred:** packaged CSV/TSV paste, a file-picker import (the dialog is paste-only), JSON
  import (StudyFlash does not export JSON), and hierarchy reconstruction from CSV/TSV.

## Phase 10 - verdict: PASS WITH NOTED RISKS (zero blockers)

### 10.1 Inventory
- Phase start tag: `phase-9-done` (`8bb9aaa`). Phase 10 commits: `ae23d77` (10a),
  `55be6cc` (10b), `957755c` (10c), `aa02ffd` (10d), `d517d51` (10e), `0dcb7d7`
  (boundary config), `eef0432` (log causes/next step/confidence), `4c7e405`
  (tracked logs UI), `d8f90f5` (deferred chat intents), `5cb9402` (packaged
  verification and Phase 10 docs).
- `git diff --shortstat 8bb9aaa..HEAD`: 78 files changed, 7,870 insertions, 29
  deletions. Largest: `src/modules/logs/Window.tsx` 515, `src/modules/launcher/Window.tsx`
  490, `src/modules/secrets/Window.tsx` 367, `src/modules/ports/Window.tsx` 327,
  `src/engines/log-watcher/__tests__/logWatcher.test.ts` 314. The two Window files are
  split candidates (see Decisions debt).

### 10.2 Acceptance evidence (RAN)
- **Scanner:** `npx vitest run src/engines/secret-scanner` passed 10 tests. The clean
  fixture repo is `test/fixtures/secret-scan-clean` (added in `55be6cc`); the test
  asserts **0 findings**. A planted AWS-format key yields exactly 1 finding, is masked
  as `AKIA••••••••`, and is skipped when ignored, binary or oversized; UTF-16 is decoded.
  IPC test asserts the response and logs carry counts/masks only. Packaged run:
  `scanFindings: 1`, `secretsMasked: true`, `scanRawKeyInPayload: false`,
  `secretLeaks: []`.
- **Ports:** 10 tests passed, including protected processes (kernel, shell, Soren,
  unknown), PID reuse by changed name and changed path, and a real dummy Node process
  spawned by the test (inspect → kill). Packaged run used only a dummy listener owned
  by the verifier: confirmation showed the PID and `node.exe` path, the kill succeeded,
  and both PID and listener were gone.
- **Logs:** 14 watcher tests passed, including rotation, truncation, polling fallback,
  UTF-8/UTF-16, tail-only reads, ANSI stripping, grouped repeats, unknown-pattern
  labelling, causes/next step/confidence, and timer shutdown. The 500 MB perf test
  measured `size=500.0MB window=256KB read=2.8ms heapDelta=0.3MB` and deleted the file.
  Packaged run opened the picked file with Ctrl+O, expanded the matched rule and
  confidence, saw "No known pattern", appended a line and saw it streamed and explained.
- **Launcher:** 13 tests passed (git parsing, missing git vs not-a-repo, no-commit repo,
  editor detection/launch, IPC, pagination). Packaged run showed branch `main` and the
  `e2e initial commit` subject, started the dev server through the Console engine, and
  stopped it with the PID gone.
- **Permissions:** 5 tests passed. Registration rejects a channel whose permission is
  not declared; invocation is denied when the declared set does not contain it.
- **States/keyboard:** each Window has loading (`Skeleton`), error (`ErrorState`),
  empty (`EmptyState`) and populated branches; shortcuts are Ctrl+O / Ctrl+Shift+O /
  Ctrl+R (logs), Ctrl+R (ports, launcher), Ctrl+Enter (secrets). The packaged Log
  Watcher path was exercised by keyboard.
- **Themes/suspension:** packaged run confirmed all four power windows render distinct
  cream/graphite/midnight surfaces and restores the active theme. `logsRuntime` stops
  the watcher and both timers on suspend; lifecycle `stopAll` also runs on quit.

### 10.3 Universal gates (RAN)
- Clean `rm -rf node_modules && npm ci`: exit 0.
- `npm run lint`: exit 0 (tsc strict, ESLint, boundary check).
- Boundary negative proof: adding `@/modules/console/Window` to the logs module made
  `check-boundaries.mjs` exit 1 with a cross-module violation; reverting restored exit 0.
- `npm test`: 87 files / 423 tests passed, 0 failed, 0 skipped. (`test:perf`: 6/6.)
- Hardcoded/forbidden scans found no raw colours, fonts, z-index or data APIs in the
  new module/engine files; time constants are engine timeouts, not animation values.
- `src/vendor` diff from the phase start is empty. `FolderCard` caps files at 4 and
  launcher pagination caps projects at 4 per page.
- Packaged verification: `PACKAGED RENDER OK` against the installed
  `%LOCALAPPDATA%\Programs\Soren\Soren.exe`; zero failed resources, exceptions or
  console errors; `appExited`, `secondPidGone`, `secondListenerGone` all true.

### 10.4 Packaged installer
- `npm run dist`: exit 0, no `EBUSY`; NSIS installer
  `release\Soren Setup 1.0.0.exe` (174,952,633 bytes).
- Installed silently with `/S /D=C:\Users\tobil\AppData\Local\Programs\Soren`; shortcut
  now targets that path; `Soren.exe` reports 1.0.0.
- `SOREN_PACKAGED_EXE=... npm run verify:packaged` was run against the installed exe;
  the new proof covers all four tools, the planted key, the dummy port kill and the
  child-tree cleanup on quit.

### 10.5 Known risks / NOT RUN
- Launcher "notes link" from the prompt is not shipped (no project notes field; a new
  validated IPC channel would be required). Recorded in Decisions.
- Caller identity is not resolved per App; permission enforcement is declaration-level
  because the renderer is one trusted bundle.
- `docs/FOLDER_MAP.md` is still the Stage A tree and does not list Phase 7-10 files.
- **NOT RUN in the packaged app:** 400px/ultra-wide resize of each power window,
  storage-full during a baseline write, rapid double-click on Kill/Scan/Start, 10k-port
  or 10k-finding lists, RTL/long-word rendering, and real VS Code launch.
