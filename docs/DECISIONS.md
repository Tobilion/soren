# Architectural Decisions & Deferred Items

## Decisions (Phase 0 & Phase 1)
1. **React 19.0.1 retained:** Keeps compatibility with pre-installed Radix UI packages, Motion (`motion@12.23.24`), and Vite React plugin without peer breakage.
2. **TypeScript pinned to `~5.8.3`:** Replaces initial `^7.0.2` preview compiler so `typescript-eslint` v8 runs natively.
3. **TypeScript strict without `noUncheckedIndexedAccess`:** Keeps `"strict": true` while allowing unmodified vendored files in `src/vendor/` to compile cleanly.
4. **Vendored Appendix B components (`src/vendor/`):** `glass-folder-cards.tsx` unmodified; `liquid-glass-logo-reveal.tsx` unmodified except for adding `export { GlassIconReveal }`. Mounted via `LogoReveal.tsx` (`loop={false}`, computed `--bg`/`--accent` hex, WebGL2 fallback) and `/gallery`.
5. **Theme hex placement (`src/ui/themes.json`):** Stores raw hex colors strictly in `src/ui/themes.json` and `src/ui/tokens.css` so shell/modules/skills contain zero raw color literals.
6. **@ alias mapped to `./src/*`:** Resolves internal modules consistently under `src/`.

## Decisions (Phase 1 Fixes & Phase 2A/2B)
7. **npm-only lockfile (`package-lock.json`) & `--legacy-peer-deps`:** Removed `bun.lock` and pinned `package-lock.json` via npm. `npm ci --dry-run` fails with `ERESOLVE` without `--legacy-peer-deps` due to **`vite@8.3.8`** declaring `peerOptional esbuild@"^0.27.0 || ^0.28.0"` (demanding `esbuild@0.28.2`) against the root `devDependencies.esbuild@"^0.25.0"` (resolved `esbuild@0.25.12`), pulled alongside `@tailwindcss/vite@4.3.5`, `@vitejs/plugin-react`, `@vitest/mocker`, and `vitest`. Windows clean-install verification is left for local execution (`NOT RUN` in container).
8. **Single `CANVAS_INSETS` source (`src/shell/layout/canvasInsets.ts`):** Consolidated TopBar (`36px`) and Dock (`88px`) canvas insets into `CANVAS_INSETS`, consumed by `Desktop.tsx`, `WindowManager.tsx`, `layoutMath.ts`, snapping, and workspace restore.
9. **Synchronous App lifecycle suspension:** `minimizeWindow`, `minimizeAllActiveWorkspaceWindows`, and `closeWindow` invoke `onSuspend()`/`onDispose()` immediately at action request time (verified by timer/subscription unit test), independent of the visual `fast` exit animation.
10. **Shortcut & hit-target enforcement:** All default shortcuts live strictly in `src/core/shortcutDefaults.ts` (`Alt+H` for `home.show`, `/` for `ask.focus`, `Ctrl+1..9` workspaces, `Ctrl+K` palette, window controls); TopBar and Window titlebar interactive targets carry `data-hit-target` with `>= 32x32` CSS px bounds.
11. **Canvas 2D HomeLayer (no WebGL particles):** Disposes `LogoReveal`'s WebGL2 context (`webglContextsAlive = 0`) before mounting the Canvas 2D wordmark particle system (`<= 4000` particles, DPR capped at 2, frame-rate-independent dt scaling).
12. **Zero-`eval` deterministic Math Parser (`src/core/skills/safeCalc.ts`):** Implemented a recursive-descent tokenizer/parser supporting `+`, `-`, `*`, `/`, unary negation, and nested parentheses with calm divide-by-zero / malformed-expression errors and zero `eval` or `new Function`.
13. **Modular AskBar / Console decoupling:** `AskBar` and `CommandPalette` never import `src/modules/*`; they communicate strictly through `getServices().command`, `eventBus` (`console.openCommand`, `window.open`, `home.show`, `home.pulse`), and `skillRegistry`.
14. **Phase 2 Deviation Log — Home Particle Wordmark, AskBar, Skills & Performance Governor (built ahead of Phase 2 baseline):** Added the Home Layer (`src/shell/Home/HomeLayer.tsx`, `useHomeParticleLoop.ts`), floating `AskBar` (`src/shell/Home/AskBar.tsx`), 6 built-in skills (`src/core/skills/starterSkills.ts` + `safeCalc.ts`), and an adaptive frame-time governor.
    - **CPU / GPU Cost:** In `Particles` mode, a single 2D Canvas `requestAnimationFrame` loop animates up to `4000` glyph particles at DPR `<= 2` with mouse-repulsion physics and ambient subtle dot field (~1.5–4 ms per frame at ~60 Hz on desktop; 0 active WebGL contexts once the boot `LogoReveal` completes).
    - **Adaptive Governor & How It Is Switched Off:**
      1. Automatic: `useHomeParticleLoop` tracks frame durations and if frame intervals exceed `24ms` for ~2 seconds continuously, steps quality down `high -> medium -> low -> static` (`loopMode: 'static'`), halting continuous `requestAnimationFrame` ticks.
      2. Manual User Setting: Open **Settings -> Appearance -> Home layer** (or Theme Store `homeBackground`) and switch from `Particles` to **`Static`** (single frozen frame, `0` steady-state RAF calls/s) or **`Off`** (no canvas rendered, `0` RAF calls/s, immediate unmount & cleanup).

## Decisions (Phase 3 — Daily Apps)
15. **Injectable simulated clock (`src/core/clock.ts`) & pure scheduler (`src/core/scheduler/scheduler.ts`):** All scheduler checks, grouping, and timer countdowns read `nowMs()` so Developer clock offsets (`+15m`, `+1h`, `+1d`) and fake-clock unit tests deterministically verify month-end clamping (`Jan 31 -> Feb 28/29 -> Mar 31`), past/missed recovery, snooze workflows, and de-duplication.
16. **Window close guard (`src/core/windowCloseGuard.ts`):** Allows `NotesWindow` to intercept window close requests when unsaved/failed draft changes exist, prompting `Keep editing / Discard & close / Save & close` via an in-app modal without touching shell module isolation.
17. **Vendored `GlassFolder` wrapper (`src/ui/FolderCard.tsx`):** Wraps `src/vendor/glass-folder-cards.tsx` without modifying vendor code, passing Soren `tone` (`cream -> light`, `graphite/midnight -> dark`), `appear={!animationOff}`, `data-motion="off"`, and `data-glass-off="true"` rules, paginated at max 4 folders per view.
18. **Markdown sanitization (`marked` + `DOMPurify` + Node sanitizer):** Renders sanitized HTML with explicit resolved vs broken (`soren-wikilink-missing`) wikilinks, atomic link rewriting on note rename, and 12,000-character preview capping.
19. **Notes list virtualization, keyboard focus & per-note undo/redo (`NotesListPane.tsx`, `NotesEditorPane.tsx`):** Virtualizes rows (`82px` row height + overscan) so 5,000-note lists keep `<25` DOM nodes mounted, restores `scrollTop` once per list-view entry (avoiding scroll-fight races), moves keyboard focus cleanly to row buttons on `ArrowUp`/`ArrowDown`, and maintains a 50-step per-note undo/redo stack so `Ctrl+Z` / `Ctrl+Y` undo both typed edits and toolbar formatting/task toggles.
20. **Responsive resize clamping & prose wrapping (`workspacePersistence.ts`, `index.css`):** Clamps both window dimensions and `x` origin (`maxRightX`) on viewport shrink so windows stay within `480x360` and `880x580` canvases, and sets `overflow-wrap: anywhere` on `.soren-prose` to prevent unbroken tokens from overflowing horizontally.
21. **Stage A Simulated Behaviors & Stage B Swaps (Phase 3):**
    - Persistence (`MockStorageService` / `localStorage` under `soren:*`) -> Stage B Electron atomic file/SQLite IPC storage.
    - Autosave debounce (`450ms` in `notesStore.ts`) -> Stage B crash-safe WAL / `.tmp` atomic flush on close & idle.
    - Multi-tab reminder lease (`claimOnce` in `localStorage`) & `storage` event conflict banner -> Stage B single-instance Electron main-process scheduler & IPC file lock.
    - Simulated Developer clock (`advanceClockMs` in `src/core/clock.ts`) -> Stage B real OS monotonic clock (`electron` main timer + powerMonitor `resume` drift recovery).
    - Browser `Notification` API & simulated OS notification permission states -> Stage B native OS notifications via Electron main process.
    - Reminder `runCommand` project launch (`MOCK_PROJECTS`) -> Stage B real spawned child process (`Terminal`/Console PTY).
22. **Phase 3 Dependencies & File-Size Gate:** No new npm dependencies added in Phase 3 (reused existing `marked@^18.2.1` [MIT, ~45 kB min] and `dompurify@^3.4.18` [Apache-2.0/MPL-2.0, ~21 kB min] alongside `date-fns@^4.4.0` [MIT]). Every non-vendor source file under `src/` remains `<= 400` lines.

## Decisions (Phase 3 Follow-Ups & Phase 3.5 — Window Style)
23. **Plain `npm ci` clean-install resolution (F3):** Root `package.json` `devDependencies.esbuild` was updated from `^0.25.0` to `^0.28.0` to satisfy both `vite@8.3.8` (`peerOptional esbuild@"^0.27.0 || ^0.28.0"`) and `tsx@4.23.15` (`~0.28.0`), with `package-lock.json` regenerated and `"engines": { "node": "^20.19.0 || >=22.12.0" }` declared alongside `README.md`. Verified `npm ci --dry-run` exits `0` in Linux container; Windows `npm ci` remains marked `NOT RUN` for Tobi.
24. **Dynamic Tool Registry & Reminder action decoupling (F1):** Removed hardcoded `PHASE4_TOOLS` and `"launches in Phase 4"` stubs. `ReminderFormPane` queries `getAllApps()` / `getAllTools()` dynamically, `dispatchReminderDue` and `sceneStore.runScene` resolve targets via registries and push an explicit `"unavailable"` warning toast + Notification Center entry on missing targets, and `reminders.mock.ts` auto-migrates legacy tool IDs (`json-formatter -> json-tool`, `regex-tester -> regex-tester`, `color-contrast -> color-picker`, `timer -> pomodoro`).
25. **Five files near 400-line ceiling — planned split seams (F5):** Retained untouched during Phase 3.5 (except `layoutStore.ts` trimmed below 395 lines) with natural split seams logged for the next edit:
    - `src/shell/Home/HomeLayer.tsx` (~385 lines): Extract `WordmarkSampling` canvas helper from `HomeLayer` effect body.
    - `src/shell/CommandPalette/CommandPalette.tsx` (~382 lines): Extract `usePaletteKeyboardNav` hook from dialog JSX.
    - `src/modules/notes/NotesEditorPane.tsx` (~376 lines): Extract `MarkdownToolbar` and `BacklinksFooter` subcomponents.
    - `src/modules/notes/notesStore.ts` (~360 lines): Extract multi-tab BroadcastChannel sync bridge helper into `logic/syncBridge.ts`.
    - `src/shell/layout/layoutStore.ts` (~393 lines): Move `createWorkspace`/`deleteWorkspace`/`restoreWorkspaceSnapshot` thunks into `workspaceMutations.ts`.
26. **Default window style `mac` & OS frame deferral (Phase 3.5):** Default `windows.style` is `mac` because all approved Stage A mockups (Notes, Reminders, Flashcards) use left-aligned 3-dot traffic controls and 16px corners. Changing `windows.style` (`auto | mac | windows | minimal`) only affects Soren's internal window chrome (`WindowChrome`) and `--win-radius` / `--chrome-height` while preserving every window's outer `{ x, y, w, h }` rect. Replacing the native OS Electron outer window frame is explicitly deferred to Stage B.
27. **`PlatformService.getOS()` Stage A/B boundary:** Mock reads `navigator.userAgentData?.platform || navigator.platform || navigator.userAgent` (`Win32 -> win32 -> windows`, `MacIntel -> darwin -> mac`, `Linux -> linux -> minimal`, unknown -> `minimal`, unavailable -> `mac`). Stage B replaces this implementation cleanly with `process.platform` exposed over Electron contextBridge preload.

## Decisions (Phase 4 — Study, Toolbox, Focus & Reminders Calendar)
28. **Single SM-2 implementation (`src/engines/studyflash/sm2.ts`, moved from `src/modules/flashcards/logic/sm2.ts` in Phase 9):** Uses `RATING_TO_QUALITY` (`Again=0 -> 1`, `Hard=1 -> 3`, `Good=2 -> 4`, `Easy=3 -> 5`). Enforces `EF >= 1.3`, learning steps (`[1, 10]` min), leech flag default `5`, and non-persisting `cram` session mode. Phase 9 measured the legacy parity rather than assuming it: 261 of 320 generated inputs diverge. See `docs/audit/studyflash-SM2-PARITY.md`; reconciling the policy remains a decision for Tobi.
29. **Toolbox & Pinned Tool Windows (`src/tools/`, `src/shell/Desk/dockStore.ts`):** Tools register dynamically via `toolRegistry` with `defaultSize`, `minSize`, and `pinnable: true`. Pinning adds tools to global `DOCK` (`dock.v1`, max 9 visible icons + `"..."` overflow popover; Home locked first; running apps forced visible; unknown IDs dropped). Calculator is pinned by default and uses a recursive-descent parser (zero `eval`/`Function`); Regex tester runs in a dedicated Web Worker with a `250ms` timeout guard.
30. **Single Focus & Timer Time Engine (`src/services/focus/`):** One timestamp-driven engine backs `FocusService` sessions, Pomodoro cycles, named countdown timers (`setTimeout` one-shot scheduling + WebAudio chime), Stopwatch laps, TopBar unified badge, Scene `startTimer`, and the Flashcards streak `focusMinutesProvider`. No second interval counter exists. Focus DND suppresses normal toasts while allowing High-priority reminders and timer alarms through.
31. **Reminders Calendar View (`src/modules/reminders/logic/calendar.ts`):** Pure helpers expand occurrences across Month (`6x7`), Week (`7-col`), and 30-day Agenda views (`occurrencesInRange` capped at `500` instances per view with `"…more"` indicator). Drag-and-drop and `"Move to…"` preserve local time-of-day on one-time reminders cleanly with Undo, while repeating rules must be edited in the form.

## Decisions (Phase 5 — Network & Console)
32. **Unified `NetworkService` & `NetworkPulseService` singleton (`src/services/network/`):** Consolidated `networkPulse` and full Network diagnostics onto one `MockNetworkService` instance (`src/services/index.ts`), ensuring TopBar latency dot, NetworkWidget, Home `"how's my network"` / `"run a speed test"`, Developer `"Break the network"`, and `NetworkWindow` share live probe and outage state without duplicate timers.
33. **Shared deterministic command & safety core (`src/core/safety.ts`, `src/core/commandMatcher.ts`):** Extracted `classifyCommandRisk` and `interpretConsoleInput` into `src/core/` (re-exported by `src/modules/console/logic/{risk,matcher}.ts`) so Home AskBar (`MockCommandService`) and Console (`MockConsoleService`) share identical risk classification (`low | medium | high | blocked`) and `MOCK_PROJECTS` scripts with zero cross-module or `services -> modules` boundary violations.
34. **Transform-only DialGauge & CSS-token ANSI rendering:** `src/ui/DialGauge.tsx` rotates its needle strictly via CSS `transform: rotate(...)` (jumping immediately under `reduced` or `off` animation modes), and `src/modules/console/logic/ansi.ts` maps terminal ANSI colors strictly onto semantic CSS variables (`--ansi-*` in `src/ui/tokens.css`).

## Deferred (Future Phases)
- Window **"focus behavior"** (focus-follows-mouse / click-to-focus) previously teased on the Windows stub page -> Deferred beyond Phase 3.5.
- Windows 11 snap-layouts hover flyout, Alt+Space system window menu, per-window style overrides, and native Electron frameless outer OS frame -> Deferred to Stage B / post-Stage A.
- StudyFlash SM-2 quality mapping reconciliation (`RATING_TO_QUALITY` marked `RECONCILE_WITH_STUDYFLASH`: must match StudyFlash's existing results on the same inputs — to be verified in Stage B against the real code).
- Live OS-level window tracking, idle detection, calendar ICS/cloud sync -> Explicitly out of scope for Stage A Focus & Calendar.
- Full Network diagnostics, 3D Home cards row (5H), Local AI Settings page (`phase={5}`), & Console Stage B Electron IPC -> Phase 5 & Stage B.
- Live OS-level IME composition (`compositionstart`/`compositionend`) in WebKit/Windows CJK input method editors (`NOT RUN` in headless Chromium).

## Phase 6.0 — Intake & audit findings (added during Soren Stage B)

- **Soren repo state at intake:** not a git repo (`git init` now, baseline commit `f3147f9`). LFS-style CRLF warnings appear when committing old files — normal on this machine.
- **Lockfile sync (Phase 6.0):** `npm ci` initially failed with EUSAGE — `package-lock.json` missing `@tailwindcss/oxide-*` platform entries. `npm install` (npm 12.0.2) synced the lockfile (+727/−56 in package-lock.json); `npm ci --dry-run` now passes ("up to date in 2s"). Lockfile changes were kept for the baseline commit.
- **Baseline checks at intake (RAN):** `npm run lint` → passed (tsc + eslint + boundaries). `npm test` → 21/22 files passed; 1 failure: `src/modules/network/__tests__/network.test.ts:246` ("supports a 20-line NetworkService stub swap via setServices with zero UI changes") — **Test timed out in 5000ms (9229ms)** on this machine. Not a logic failure; will re-check in Phase 6.
- **Source projects' pre-existing dirty state** (read-only proof; untouched by this audit): Local Project Console — `data/notification-history.json` (+50) and `data/user-profile.json` (+13/−2) modified; NetPulse — `__pycache__/*.pyc` modified. StudyFlash — clean.
- **NetPulse** (docs/audit/netpulse.md): licenses VERIFIED (Flask BSD-3-Clause, speedtest-cli Apache-2.0). `netspeed` Ookla CLI 1.2.0.84 verified installed at the WinGet path. **License text of the Ookla CLI: NOT VERIFIED** (no text in repo; Ookla EULA applies — Tobi decides bundling). Latent bug logged (`db.py:365` uses `timedelta` without import — dead code, no callers).
- **StudyFlash** (docs/audit/studyflash.md): `node:sqlite` engine, Node v24.18.0 observed (engines `>=22.13`). SM-2 duplicated server↔client — equivalent per line-diff; Stage B: one shared SM-2 module (`engines/studyflash/sm2.ts`), parity test vs legacy code in ≥200 inputs.
- **Local Project Console** (docs/audit/project-console.md): shell + WebSocket app; WS message table in `src/hooks/wsMessageCases.ts`; port files recorded; echo of user profile ("jagz") in `data/user-profile.json`.
- **Electron version pin / node:sqlite availability:** **NOT VERIFIED — Electron not installed yet** (Stage A = Vite web app). Pin in Phase 6a (draft: latest Electron with bundled Node ≥ 22.12); prefer `node:sqlite` per StudyFlash precedent; fallback `better-sqlite3` with a Windows packaging test (decision recorded in `docs/STAGE_B_PLAN.md`).

## Phase 6a — Electron scaffold (commit `29c6488`)

- **Electron pinned: 45.4.1** (`npx electron --version` RAN — latest available today; `npm view electron version`).
- **Bundled Node: 24.22.3 — VERIFIED (RAN, temp app `electron -p`-style script in `C:\Users\tobil\AppData\Local\Temp\elec-node-check`, `node_modules/electron/package.json` engines unset).** `process.versions.node` printed by Electron itself.
- **node:sqlite in Electron: OK — VERIFIED (same run, `require('node:sqlite')` succeeds in Electron main).** Node prints the usual "SQLite is an experimental feature" warning (per StudyFlash README — expected). Node:sqlite availability in a *packaged build* will be re-verified in 6c/6f (6b/6c accept; 6f: fallback plan documented).
- Storage driver (6c): **node:sqlite** (decision 2; see above).
- **main/preload/renderer split:** esbuild bundles — `dist/main/main.cjs` (`npm run build:main`), `dist/preload/preload.cjs` (`npm run build:preload`); renderer = Stage A Vite app. Dev flow: `npm run electron` (Vite + Electron against `http://localhost:3000` via `SOREN_DEV_URL`).
- **Window defaults (documented):** 1440×900 (Stage A browser canvas is the reference desktop; no native default defined).
- **Native OS frame retained in 6a** (decision logged): the Stage A shell draws its own chrome — "custom frameless title/drag region" remains deferred to 6g (per prompt Phase 6a).
- **DevOps:** `app.setAppUserModelId('com.tobil.soren')` (stable, dev+prod); single-instance lock + `second-instance` focuses the existing window; window state persisted in `userData/windows.json` (x/y/w/h); CSP via `index.html` meta (`docs/CSP_NOTES.md` §3: `style-src 'unsafe-inline'`, `img-src data:`); `will-navigate` blocked except allow-listed origins (file://, dev URL); `setWindowOpenHandler` denies; crash/unhandledRejection logging to rotating `userData/logs/main.log` (5 MB, 3 files); `userData` root via `setElectronUserData(app.getPath('userData'))` (`src/core/paths.ts` — single source of truth).
- **Verify (RAN, all 0):** `npm run lint` (tsc 0, eslint 0, boundaries OK), `npm test` 22 files / 79 tests passed, `build:main` + `build:preload` exit 0.

## Phase 6c — Real storage (SQLite via `node:sqlite`) — fixes applied after initial commit

(see DECISIONS, sections below)


- **Hardening:** keys limited to the allowed namespaces (`src/core/storage/keys.ts`), 200-char max, charset `[a-zA-Z0-9._:-]`, `__proto__`/`prototype`/`constructor` segments rejected, values capped at 5 MB; `clear()` requires a non-empty allowed prefix (was: delete all).
- **Backups via `VACUUM INTO`:** `DatabaseSync.backup()` is async, so `SqliteStore.backup()` now runs synchronous `VACUUM INTO` (safe with other connections writing). Migration backups pruned to the newest 3 (`pruneMigrationBackups`).
- **Corrupt-DB recovery:** `recovery.ts` — dialog with Restore newest backup / Start fresh / Open folder; corrupt files moved aside as `soren.db.corrupt-<timestamp>` (incl. `-wal`/`-shm`, never deleted), logged, and restored on choice.
- **Open checks:** `PRAGMA quick_check` on every open; full `integrity_check` after an unclean shutdown or on demand via `storage:integrity` (not every launch).
- **Atomic JSON crash safety:** `atomicJson.ts` split into `writeTempFile` + `commitTempFile`; kill-the-process test asserts the original is intact and a `.tmp` is left behind.
- **Bench:** `npm run bench:db` (`scripts/bench-db-open.ts`) — MEASURED (RAN, Nov 25 2026): DB size **95.8 MB** (2000 rows × ~50 KB payload), `SqliteStore.open` ≈ **150 / 126 / 128 ms** with quick_check on every launch.
- **Verify (RAN, all 0):** `npm run lint`, `npm test` 30 files / 130 tests passed, `bench:db` (exit 0).

- **Driver confirmed:** `node:sqlite`. **RAN:** the real 6c modules (`SqliteStore` + `createElectronStorage`) were bundled with the same esbuild settings as `build:main` and executed in Electron main — output `SQLITE_STORAGE=OK node=24.22.3 electron=45.4.1` (temp app deleted afterwards). `dist/main/main.cjs` keeps `require("node:sqlite")` external. Full NSIS/asar verification remains for 6f, when a packaging pipeline exists.
- **IPC contract extended in 6c:** channels now declare an optional **response** schema; requests and responses are validated separately. Storage replies are `Result<T>`, so validating them against the `{key}` request schema would have been wrong.
- **Contract tests had not been running:** `src/contract/ipc.test.ts` was outside vitest's `include` pattern (`src/**/__tests__/**/*.test.ts`). It moved to `src/contract/__tests__/ipc.test.ts`; 6b's test count (79 baseline + 2 bridge) never included the contract tests.
- **Backup-before-migrate:** `SqliteStore.backup()` runs synchronous `VACUUM INTO` — `DatabaseSync.backup()` is async and couldn't guarantee a completed copy before a migration. Safe with other connections writing; the `reminders` table gets its migration on top of `storage_kv` in 6e.
- **Migrations are transactional and versioned:** `PRAGMA user_version`, ascending unique versions, `BEGIN IMMEDIATE … COMMIT`, and a `.migrate-v<N>.bak` file per step. A failed migration rolls back and leaves the previous version and schema intact (tested).
- **Prefix matching is literal:** `keys(prefix)` / `clear(prefix)` use `substr(key, 1, length(?)) = ?` rather than `LIKE`, so `_` and `%` in keys are not wildcards.
- **Non-JSON values are rejected:** `StorageService.set` returns `err INVALID` for `undefined`, functions, and BigInt instead of writing a row that cannot be read back.
- **Per-App permissions remain open:** the bridge applies one permission set per registration (`storage` today); resolving `AppDefinition.manifest.permissions` per caller needs the App registry (6g).
- **Boot failure behavior:** a corrupt or unreadable database shows an error dialog with the file path and quits; the main process does not crash.
- **Verify (RAN, all 0):** `npm run lint` (tsc, eslint, boundaries), `npm test` 28 files / 111 tests passed, `build:main` + `build:preload` exit 0.

## Phase 6d — Stage A import (browser prototype), dry-run first, non-destructive

- **Export:** `storage:stageA:export` → `StageAExport` (`{version:1, exportedAt, entries:[{key,value}]}`), all `soren:*` keys via `StorageService.keys('soren:')`.
- **Dry-run:** `storage:stageA:dryrun` → `StageADryRun` (`entries`, `count`, `duplicateKeys`, `anomalies`); duplicates keep the first entry; non-JSON-serializable values become anomalies.
- **Import:** `storage:stageA:import` → `{dryRun, imported, missing, anomalies}` — `set()` per entry (idempotent), then post-import verification reads each key back (`missing` = unreadable after write).
- **UI:** Settings → Backup → "Stage A prototype data" — "Export Stage A" (downloads JSON via `Blob` + anchor) and "Import Stage A" (file picker → invoke → status line), `data-testid`s `backup-stage-a-export` / `backup-stage-a-import`.
- **Tests:** `src/main/storage/__tests__/stageAImport.test.ts`, `src/contract/__tests__/ipc.test.ts` (response schemas, see 6c).

## Phase 6 fix-and-evidence pass

- Defect fixed: a second instance called `app.quit()` but still ran `app.whenReady()`
  startup work (log showed a second `[main] start`). Now guarded by `gotTheLock`;
  the focus callback logs `Second instance requested focus`. Verified: second PID
  exited 0, one `[main] start` line, focus event present, first window visible and
  not minimized.
- Renderer isolation probe (`scripts/phase6-probe.ts`, bundled with esbuild and run
  in Electron): `typeof require === 'undefined'`, `typeof process === 'undefined'`,
  CSP meta present, external `location.assign` blocked (URL unchanged), zero console
  warnings/errors (a `frame-ancestors`-in-meta warning was fixed by moving only the
  meta CSP; `docs/CSP_NOTES.md` documents that it belongs in an HTTP header).
- 6e2: real renderer reports WebGL 2.0 (`WebKit WebGL`) and R16F float texture upload
  succeeds; forcing `getContext('webgl2')` to return null in the renderer returns
  the fallback condition, and `hasWebGL2Support()` null-context unit tests pass.
- IPC security probes added: traversal/UNC keys, 6 MB value, wrong types and
  undeclared channel all rejected (`src/contract/__tests__/ipcSecurityProbes.test.ts`).
- Close-to-tray verified by sending WM_CLOSE: process stayed alive, window hidden.
- Reproduce the probe: `npm run build && npm run electron:build`, then
  `npx esbuild scripts/phase6-probe.ts --bundle --platform=node --target=node22 --format=cjs --external:electron --outfile=dist/probe/main.cjs`,
  set `SOREN_PROBE_OUT` to a temp JSON path, then run
  `node_modules\electron\dist\electron.exe dist\probe\main.cjs`.

## Phase 8 — Console engine decisions

- **8f non-git folders:** checkpoint creation is refused (safest, reversible default) when the registered project folder is not a git repo or has uncommitted changes; the high-risk command is then not executed. No automatic `git init` on user folders.
- AI fallback is OFF by default in the deterministic matcher; a characterization stub test fails if any AI call happens before deterministic matching.

## Deferred polish — custom window chrome

Phase 6g polished the app identity: `scripts/render-icon-frames.cjs` rasterizes the
real `SOREN_MARK_SVG` (orange `#E8572A`) directly into PNG frames at 16/24/32/48/
64/128/256 via Chromium canvas; `scripts/generate-app-icon.mjs` packs them into
`assets/icon.ico` and derives `assets/icon.png` / `assets/tray.png`. `createWindow`
sets the window icon, the tray loads the 32px frame, and electron-builder uses the
ICO for the exe/installer/uninstaller.

Phase 6g removed the native File/Edit/View/Window menu but deliberately kept the
native OS title bar/frame. `Menu.setApplicationMenu(null)` is set at startup;
F12 / Ctrl+Shift+I toggle DevTools only when `SOREN_DEV_URL` is present (dev build),
and are swallowed in packaged builds. Copy/paste/undo were probed over CDP in the
packaged app (typed `abc` → paste → `abcabc` → undo → `abc`; insertText/undo via
`execCommand` succeeded). Win32 `GetMenu(hwnd)` returned 0 with no items.

A custom frameless title bar (drag region, window controls, in-app menu) was deferred in Phase 6g and implemented in Phase 8h: `titleBarStyle: 'hidden'` + `titleBarOverlay`, a `.soren-titlebar` drag region, and `window:*` IPC for theme-matched overlay colors and maximize state. Native text-editing shortcuts, focus rings and drag/resize remain browser/OS behavior; the pre-8h native frame is no longer used.

## Packaged blank-page defect (Phase 6 post-audit fix)

- Symptom: `Soren Setup 1.0.0.exe` opened a window with a white page. CDP on the
  installed build reported `file:///C:/assets/index-….js` and `.css` with
  `net::ERR_FILE_NOT_FOUND`, and `#root.children === 0`. Cause: Vite emitted
  root-absolute `/assets/…` URLs while Electron loads `index.html` from `file://`
  inside `app.asar`. Fix: `base: './'` in `vite.config.ts`; built HTML now uses
  `./assets/…`.
- Additional renderer exceptions found after the page started rendering:
  preload's `window.soren.on` listener passed Electron's event object to Zod
  instead of the payload (`services:watch` validation errors), and
  `scheduler:reminders` was declared only in main. Fixed by using
  `(_event, payload)` in `preload.ts` and moving scheduler declarations to
  `src/contract/scheduler.ts` (imported by both main and preload). CSP now allows
  the Vite-inlined `data:` fonts.
- Why the earlier audit missed it: the installer check only verified file presence,
  launch and uninstall; the renderer probe checked CSP/require/process/WebGL2 but
  never asserted `#root.children`, and it listened to `console-message` (uncaught
  exceptions arrive via CDP `Runtime.exceptionThrown`). `npm run verify:packaged`
  now fails on empty root, failed resources, exceptions and console errors; a
  deliberately broken asar (script tag removed) produced
  `PACKAGED RENDER FAILED: React root has 0 children` with exit 1.
- Launcher fixes: `start-soren.bat` builds missing renderer/main/preload bundles;
  `start-soren-web.bat` uses IPv4 `127.0.0.1` with a 60 s cap instead of an
  unbounded `localhost` wait.
- **Downsampling backlog (Phase 7e):** hourly aggregates currently store AVG of
  download/upload/ping/jitter/loss. Still to add before final Phase 7 audit:
  hourly **min/max/p95** latency (and p95 loss) columns in the same migration
  chain, plus backfill of old hourly rows; the partial unique hourly bucket index
  prevents duplicates when re-aggregating.

## Phase 6 audit — debt and deferred items

- Verdict: **PASS WITH NOTED RISKS**. Audit fix applied: `docs/IPC.md` now lists all
  production channels with schema and permission (was missing).
- `NOT RUN` (manual steps for Tobi): native Windows toast screenshot; visual status-chip
  transitions in a live window (unit + main-log evidence only); `webRequest` network-on-launch
  check; launcher happy-path from a spaced path (Node-missing failure path **RAN** from
  `soren launchers test\`); 3-theme/animation/keyboard sweeps (Stage A features unchanged).
- Needs decision: code-signing certificate (SmartScreen warning persists), license for
  Soren's own code, and when to publish `THIRD_PARTY_NOTICES.md` before making the
  private repo public. Chat panel is Phase 8; real engines are Phases 7-9.
- No push performed. File list shown for approval before any push.

- Remote: `https://github.com/Tobilion/soren.git`, added as `origin` (confirmed private by Tobi). No push without explicit approval of the file list.
- `THIRD_PARTY_NOTICES.md` exists (vendor components, fonts, Radix/Lucide/Motion) but should be expanded to enumerate every bundled dependency before the repo is made public. License for Soren's own code: **unset — needs Tobi's decision** (private repo today, so no public license claim is made).
- Never force-push or rewrite history; authentication via Git Credential Manager / `gh auth login`, never a token in the repo.

- **Tray:** `src/main/tray/trayManager.ts` — icon `assets/tray.png` (generated by `scripts/generate-tray-icon.mjs`), menu Open / Quick capture / Do-not-disturb (checkbox) / Quit; double-click opens Soren.
- **Close-to-tray:** `mainWindow.on('close')` preventDefault + hide; first-run explanation dialog.
- **Scheduler:** `src/main/scheduler/reminderScheduler.ts` — real main-process scheduler using the pure Stage A scheduler (`src/core/scheduler/scheduler.ts`: `evaluateRemindersTick`, `computeNextOccurrence`, `snoozeReminderItem`). Persists to the `reminders` table (migration v2, `src/main/scheduler/remindersTableStore.ts`); on startup computes missed reminders (`onMissed`); polls every 30 s.
- **Notifications:** native `Notification` from Electron (click opens the window); Windows Focus Assist suppression is documented honestly — it may suppress OS notifications; no in-app fallback UI yet.
- **IPC:** `scheduler:missed` → `ReminderItem[]`.
- **Tests:** `src/main/scheduler/__tests__/remindersTableStore.test.ts`, `src/main/scheduler/__tests__/reminderScheduler.test.ts`.

## Phase 8h -- chat, NetPulse skills, and merged window chrome

- **Console chat:** the Console App is a chat surface (sidebar + thread + composer) using the existing
  semantic theme tokens and manifest `surface: 'default'`; conversations persist through
  `StorageService` at `console.conversations.v1` with caps of 30 conversations, 120 messages and
  400 output lines per message. Only one command run is active at a time; unmounting a minimized
  window cancels the active run, so minimize/suspend runs nothing.
- **Plan-before-run:** the deterministic matcher runs first, AI stays off and is rendered as a
  disabled, labeled slot. A plan card shows the real command and cwd, risk/reasons, and Run /
  Explain / Cancel. Blocked plans have no Run button. `console:preflight` re-checks the npm
  `package.json` (including subfolder offers) before any `console:run`.
- **Signed exit codes:** negative Node/libuv codes are kept verbatim and mapped to plain language
  (`-4058` -> file or folder not found), never shown as unsigned shell codes.
- **NetPulse skills:** status / last outage / today's outages / speed test are matched before the
  command matcher and use only the `NetworkService` interface. Speed tests never auto-run; absent
  or denied Ookla consent opens the existing consent dialog. "Today" filters by local-day overlap.
  The card labels the engine `NetPulse` because the interface exposes no engine field.
- **Merged title bar:** `titleBarStyle: 'hidden'` + `titleBarOverlay` at 36px, a `.soren-titlebar`
  drag region with `env(titlebar-area-*)` padding, and `window:titlebarOverlay` /
  `window:toggleMaximize` / `window:state` IPC. Overlay colors derive from computed theme tokens;
  macOS is not a packaged target today, so its traffic-light inset is untested.
- **Dock visibility:** `dock.v1` persists `always | auto-hide | hidden` (default `always`, old
  configs catch to `always`). Auto-hide uses a bottom hover strip, focus reveal, and a 220ms hide
  delay; hiding is transform-only and honors Reduced/Off motion. Maximized windows use a 12px
  floating inset instead of the 88px always-visible Dock inset.
- **No Console traffic-light duplicate:** Console has no mac traffic-light code. The shared
  `WindowChrome` caption buttons are in-app window chrome, not a second OS title bar; the native
  OS frame is now the hidden title bar + Window Controls Overlay only.
- **Debt / deferred:** full LPC intent catalog (see `docs/audit/console-chat-PARITY.md`); file
  mutation, git-write and tool-loop skills; macOS title-bar inset and native double-click
  verification (drag-region behavior is provided by Chromium); a packaged screenshot sweep across
  all themes (the DOM theme cycle and token contrast tests pass).



## Phase 9 - Real flashcards and StudyFlash import

- **Storage:** migration v4 adds `flashcards_nodes`, `flashcards_cards`, `flashcards_reviews`,
  `flashcards_settings` and `flashcards_legacy_sessions` to the main SQLite database. Writes are
  one transaction (`saveAll` replaces the snapshot); reads validate with the same Zod schema the
  renderer uses. IDs are stable strings, so re-importing the same source cannot duplicate rows.
- **Import safety:** main copies the chosen `.db` plus its `-wal`/`-shm` sidecars to an OS temp
  directory, hashes the original before and after the copy, and reads only the copy. The dry-run
  report carries a token; Confirm refuses the token if the original hash changed or the copy no
  longer fingerprints the same. A `VACUUM INTO` backup is written under
  `<userData>/storage/backups/` before the single import transaction.
- **Idempotence:** StudyFlash integer ids map to `sf-<kind>-<id>` (cards, reviews, sessions and
  nodes). A second import reports zero inserted rows and counts the existing ones as skipped.
- **Real service:** Electron selects `RealFlashcardsService` (typed IPC); browser preview/tests
  keep `MockFlashcardsService`. The same contract test runs against both. The simulated
  `studyflash` supervisor entry is removed; `scripts/service-worker.mjs` now backs only the
  remaining console/storage placeholders.
- **Dropped:** PWA service worker, IndexedDB snapshot/pending-review cache and offline sync are
  not ported. Recorded in `docs/audit/studyflash-DROPPED.md`.
- **SM-2:** one shared module (`src/engines/studyflash/sm2.ts`). The 320-input parity run found
  261 divergent rows; all are classified in `docs/audit/studyflash-SM2-PARITY.md`. Soren did not
  change the legacy behaviour. **Needs decision (Tobi):** keep Soren's policy, port the legacy
  policy, or add a per-card scheduler flag.
- **Known gap:** snapshots written by the old mock service to the `flashcards.v1` storage key are
  not auto-migrated into the real tables. They were demo/Stage A data; the Phase 9 data path is
  StudyFlash import. A one-time migration remains a decision if those cards matter.
- **Debt / deferred (Phase 9 audit):**
  - **SM-2 policy:** 261 of 320 parity inputs diverge from StudyFlash. Tobi must choose keep
    Soren's policy, port the legacy policy, or add a per-card scheduler flag. No automatic
    reconciliation was applied.
  - **`src/main/main.ts` is 452 lines** (418 before Phase 9). It passes all gates but exceeds the
    ~400-line guideline; split window creation, service boot and IPC registration in a later
    refactor.
  - **Packaging workaround:** `electron-builder` intermittently hits `EBUSY` while editing
    `win-unpacked\Soren.exe`. The audit build used `--config.win.signAndEditExecutable=false`,
    applied metadata/icon with `resedit`, then built NSIS with `--prepackaged`. The normal
    `npm run dist` path should be fixed rather than relying on this manual sequence.
  - **Dependency audit:** clean `npm ci` reported 13 vulnerabilities (11 moderate, 1 high,
    1 critical) and 4 blocked install scripts (`@google/genai`, `electron-winstaller`, `esbuild`,
    `protobufjs`). No runtime failure observed; schedule a dependency review.
  - **Formatting:** `npm run format:check` reports 159 pre-existing unformatted files; it is not
    a required gate and was not mass-reformatted.
  - **Audit probes not run:** closing the Flashcards window mid-import, 400px/ultra-wide resize
    of the review stage, storage-full during save, pasting very large card text, duplicate deck
    names, and RTL/long-word UI rendering. These are deferred manual checks, not known failures.
  - **Legacy sessions:** imported `study_sessions` rows are stored and counted but have no
    dedicated UI surface yet.

## Phase 9f - decision support and import formats

- **SM-2 policy remains open.** Phase 9f regrouped the 261 divergences by root cause in
  `docs/audit/studyflash-SM2-PARITY.md`, with two worked examples per group and a textbook
  verdict. No scheduling code changed. Recommendation: a per-card scheduler flag (imported cards
  follow legacy rules, native cards keep Soren rules); the fallback is to port the legacy policy.
  Keeping Soren's policy is valid only if the rescheduling differences are accepted.
- **Import formats:** the existing Flashcards CSV dialog now auto-detects Soren CSV
  (`front,back,tags`), StudyFlash CSV (`question,answer,topic,course,semester,year`) and Anki TSV.
  StudyFlash hierarchy columns become tags; the DB import remains the full-fidelity path. No JSON
  importer was added because StudyFlash exports only CSV and Anki TSV; `/api/snapshot` is an
  internal cache, not an export.
- **Real data: NONE.** No source path was supplied in the 9f request. The Phase 9 StudyFlash DB
  contains 0 cards/reviews/sessions, so no real import was demonstrated.
- **Verification:** imported cards keep their source `easeFactor`, `intervalDays`, `repetitions`
  and `dueAt` until a review is explicitly saved (new import manager test).
- **Packaging:** the `EBUSY` workaround from Phase 9 was reused; `release-audit/` is now
  gitignored. Fixing `npm run dist` remains debt.
- **Deferred:** packaged CSV/TSV paste, file-picker import, JSON import, and hierarchy
  reconstruction from CSV/TSV.

## Phase 10 - power tools

- **Four separate Apps:** `logs`, `launcher`, `ports` and `secrets` are registered
  Apps, not Toolbox tools, so each has its own least-privilege manifest and window.
  The Dock now overflows; verification opens overflow items by label.
- **Permissions:** `POWER_TOOL_PERMISSIONS` is the single declaration used by the
  manifests and `registerPowerToolIpc`. Registration fails when a channel needs a
  permission the tool did not declare; invocation re-checks the declared set.
  Caller identity is still not resolved per App (one trusted renderer), recorded in
  `docs/SECURITY.md`.
- **Secrets:** format rules plus entropy with allow-lists; `.gitignore`, binary,
  lockfile and size caps; masked findings only; baselines store fingerprints, not
  values; the pre-push hook is generated and shown, never installed. The clean
  fixture repo is `test/fixtures/secret-scan-clean` (added in `55be6cc`).
- **Logs:** `fs.watch` plus polling; rotation and truncation reset; UTF-8/UTF-16
  tail reads; 50 patterns with causes, next step and rule confidence; unknown lines
  say "No known pattern". `logsRuntime` stops the main watcher and every timer while
  the App is suspended. Paths are readable only after the picker selected the file
  or its parent folder.
- **Ports:** `netstat -ano` + `tasklist` with no admin; protected-process list;
  confirmation shows name/PID/path; kill re-checks name and path to defeat PID
  reuse and refuses when the path is unavailable. Tests kill only a dummy Node
  process the test spawned.
- **Launcher:** fixed read-only git arguments, missing-git and not-a-repo handling,
  editor detection through `where code`, and dev-server start through the existing
  Console run channel (12-hour timeout, same safety gates and quit cleanup).
  `FolderCard` caps card files at 4 and the page size is 4 projects.
- **Deferred:** the prompt's launcher "notes link" is not shipped. The project model
  has no notes field, and opening an arbitrary project file would need a new
  path-validated IPC channel. Target a later launcher polish pass.
- **Deferred Console chat intents:** git status/recent commits/what changed, file
  find/read/open and tool intents stay in `docs/audit/console-chat-PARITY.md` with
  Phase 11/12 targets because the Console matcher cannot reuse the main-process git
  service without a new cross-process route.
- **Debt / deferred (Phase 10 audit):**
  - `src/modules/logs/Window.tsx` (515 lines) and `src/modules/launcher/Window.tsx`
    (490 lines) exceed the ~400-line guideline; split list/explain and card/menu
    subcomponents in a later refactor.
  - `docs/FOLDER_MAP.md` is still the Stage A tree and does not list Phase 7-10
    files. It needs one regeneration pass rather than per-phase edits.
  - The packaged verification gained `SOREN_E2E_PICK_LOG_FILE` /
    `SOREN_E2E_PICK_LOG_FOLDER` so it can exercise the picker path headlessly. They
    are only read in `createLogsService` and are never set in normal launches.
