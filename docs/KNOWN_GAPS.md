# Stage A Known Gaps, Unverified Items & Added Scope

This file records every Stage A simulation/fake, every unverified or `NOT RUN` check, discrepancies found across Stage A docs, and scope added beyond the original Stage A plan alongside CPU cost and switch-off paths.

---

## 1. Everything Faked or Simulated in Stage A

| Area | Stage A Simulation (`src/`) | Why It Is Fake | Stage B Replacement |
| --- | --- | --- | --- |
| Persistence | `MockStorageService` (`localStorage` under `soren:*`) | Browser-only storage; 5–10 MB quota, no WAL or OS file locking | Main-process SQLite + atomic `.tmp -> rename` JSON IPC |
| Multi-tab locks & sync | `window` `storage` event + best-effort `claimOnce` | Race-prone across separate Electron renderers if left in localStorage | Single-instance Electron main scheduler + OS mutex |
| Clock & sleep drift | `src/core/clock.ts` (`Date.now() + clockOffsetMs`) | Simulated Developer clock offset (`+15m`, `+1h`, `+1d`) | OS monotonic clock + Electron `powerMonitor` suspend/resume |
| Native notifications | Browser `window.Notification` (`RemindersWindow`, `dispatchReminder.ts`) | Requires browser page permission; suppressed in headless Chromium | Native Electron `Notification` with click/action callbacks |
| Network probes & speed test | `MockNetworkService` (`lagosSampleForTime`, `speedTestRunner.ts`) | Deterministic mathematical sine/diurnal Lagos generator (`5–90 Mbps`, `30–250 ms`, `0–8%` loss); no real packets sent | Multi-target ICMP/HTTP probe worker + HTTP throughput stream |
| Console PTY & checkpoints | `MockConsoleService`, `MockCommandService`, `MOCK_PROJECTS` | Hardcoded 5 projects (`oja`, `covenant-portal`, `netpulse`, `dream-kick`, `studyflash`), scripted stdout lines, synthetic checkpoint IDs | `node-pty` child process runner, real folder script scanner, `git stash` / FS checkpoints |
| Search corpus | `createMockSearchProviders` (`searchProviders.mock.ts`) | 300+ synthetic study docs mixed with live Notes/Reminders/Tools | SQLite FTS5 / vault index across real user data |
| Flashcards StudyFlash parity | `RATING_TO_QUALITY` in `src/engines/studyflash/sm2.ts` | Phase 9 measured 261/320 divergent inputs against the verbatim legacy engine; Soren's scheduling policy was deliberately not changed | Tobi to choose: keep Soren's policy, port the legacy policy, or add a per-card scheduler flag (`docs/audit/studyflash-SM2-PARITY.md`) |
| Local AI (`Settings -> AI`) | `<StubPage title="Local AI" phase={5} ... />`; `services.ai = undefined` | Intentionally disabled in Stage A; Console shows disabled `"AI helper (not configured)"` | Optional Stage B Ollama HTTP adapter implementing `AiService` |
| Desktop wallpaper image | `STORAGE_KEYS.WALLPAPER_IMAGE` (`'wallpaper.image.v1'`) | Unused key in `src/core/storage.ts`; desktop uses CSS gradients + optional canvas particles | Custom image wallpaper picker or remove key |
| OS outer window chrome | `WindowChrome` inside Soren's React windows | `windows.style` (`auto \| mac \| windows \| minimal`) themes only internal app window titlebars | Electron frameless `BrowserWindow` outer OS frame integration |

---

## 2. Explicit Unverified Stage A Items (`NOT RUN` or Unit-Only)

All items below remain **NOT RUN** in a live interactive browser at Stage A freeze (either unit-tested in Node without mounted DOM, never automated in Chromium, or stale after later edits):

1. **Keyboard-only end-to-end flows for Flashcards, Calendar, and Focus:**
   - Flashcards: pure logic (`sm2`, `treeStats`, `csv`) **RAN** in Vitest; `Space` flip / `1`–`4` rating / `Esc` close flow in `FlashcardsReviewStage.tsx` is **READ** only (`NOT RUN` in Chromium).
   - Focus: timer/midnight/DND/linkable unit tests **RAN** in Vitest; keyboard-only navigation across `FocusWindow` & `FocusScreenOverlay` (`Esc`) is **READ** only (`NOT RUN` in Chromium).
   - Calendar: grid keyboard math/handlers exist in `CalendarViews.tsx` (`role="grid"`, `Arrow*`, `PageUp`/`PageDown`, `T`, `Enter`), **READ** only (`NOT RUN` in Chromium).
2. **Calendar drag-reschedule with Undo in a browser:** Pure `moveReminderToDay` helper **RAN** in `calendar.test.ts` (Vitest), but HTML5 drag-drop onto Month/Week cells + clicking Undo toast in a live browser is **NOT RUN**.
3. **Calendar Week and Agenda views in a browser:** Pure `rangeForWeek` and `rangeForAgenda` **RAN** in `calendar.test.ts` (Vitest); mounted rendering and interaction of `CalendarWeekView` and `CalendarAgendaView` in Chromium is **NOT RUN**.
4. **5,000-reminder mounted Month render time:** `calendar.test.ts` measured `29.34 ms` in Node for pure `buildMonthGrid + occurrencesInRange + bucketByDay`, NOT mounted React DOM render time of `RemindersCalendarWorkspace`. Mounted 5,000-reminder render time is **NOT RUN** / unmeasured.
5. **10,000-card list scroll smoothness:** `treeStats.test.ts` measured `16 ms` to start a session over 10,000 cards in Node (`82px`/`48px` row virtualization is **READ** in `FlashcardsLibraryPane.tsx`), but real Chromium scroll FPS across 10,000 cards is **NOT RUN**.
6. **Popped-out calculator surviving reload:** Toolbox unit tests (`tools.test.ts`) and workspace persistence **RAN** in Node, and `dockStore` defaults `calculator` to pinned, but popping out Calculator, reloading the page in Chromium, and verifying its restored standalone window rect & content is **NOT RUN**.
7. **Backup JSON round-trip:** `BackupPage.tsx` export/import UI was **READ**; full export -> clear storage -> import -> verify all stores in a browser is **NOT RUN**.
8. **Graphite & Midnight screenshots of later Apps (Phases 4A–4D & 5):** No visual Chromium screenshot regression audit was captured across Flashcards, Toolbox, Focus, Calendar, Network, and Console in Graphite and Midnight themes (**NOT RUN**; Stage A verification ran `chrome-phase5-stub-swap.mjs` only on Phase 5 Network/Console at default theme).
9. **Hardware-GPU Splash (`LogoReveal`):** Headless Chromium in this container uses SwiftShader / software WebGL or fallback DOM animation (`webgl` console warnings are ignored in `_chromeHelper.mjs`); real hardware-GPU desktop shader appearance & frame pacing is **NOT RUN**.
10. **Windows clean `npm ci`:** `npm ci --dry-run` passed in the Linux container after fixing `esbuild@^0.28.0` and adding `engines`, but a real clean `npm ci` + `npm run dev` on Tobi's Windows 11 PowerShell environment (`C:\Users\tobil\Desktop\Projects\soren`) is **NOT RUN**.
11. **`chrome-styles.mjs` & Phase 3.5 Chromium matrix (`chrome-viewport-matrix.mjs`, `chrome-hitarea-narrow.mjs`, `chrome-interactions-rtl.mjs`, `chrome-corrupt-storage.mjs`):** Previously run earlier in Phase 3.5/4, **NOT RUN** after Phase 5 & Fixes A/B changes, so current post-freeze browser pass status is **NOT RUN** (only `chrome-phase5-stub-swap.mjs` ran after Fixes A/B). Also `verify-soren.mjs` (full Phase 2B E2E) was **NOT RUN** after Phase 5 edits.
12. **OS IME (`compositionstart`/`compositionend`) & `forced-colors` OS high-contrast mode:** Headless container cannot exercise Windows/macOS CJK IME candidates (**NOT RUN**); `@media (forced-colors: active)` CSS rules are **READ** in `index.css`.

---

## 3. Scope Added Beyond the Original Plan (Cost & Switch-Off Paths)

| Added Feature | Files | Runtime CPU / GPU Cost | How to Switch Off (User & Code) |
| --- | --- | --- | --- |
| **1. Home Particle Wordmark + Adaptive Governor** | `src/shell/Home/{HomeLayer,useHomeParticleLoop,particleEngine,homeCanvasHelpers,homeTelemetryStore}.ts*` | Canvas 2D `requestAnimationFrame` animating up to `1200 / 2500 / 4000` particles (`~1.5–4 ms/frame` at 60 Hz on Home; throttled to `30 fps` ambient with windows open; `0` RAF when minimized/hidden/fullscreen; `0` mouse listeners when Mouse Effect is `Off`). Auto-governor steps down if frame avg `>24 ms` for `~2s`. | **User UI:** **Settings -> Appearance -> Home layer -> Static** (frozen single draw, `0` RAF) or **Off** (unmounts canvas completely), or **Animation -> Reduced / Off**. **Code:** default `homeLayer: 'off'` in `src/shell/theme/themeStore.ts`. |
| **2. Home `AskBar`, Starter Skills & Telemetry Strip** | `src/shell/Home/{AskBar,AnswerCardList,RiskConfirmCard}.tsx`, `src/core/skills/*` | **Idle CPU: `0`** (event/submit-driven only; unmounts/hides whenever any window is visible on the active workspace). Note: `"12*8"` math & `SearchIndex` mirror Command Palette (`Ctrl+K`). | **User UI:** Open any window (AskBar hides automatically). **Code:** Remove `<AskBar />` in `src/shell/Desk/Desktop.tsx` (lines 304–307); `Ctrl+K` Palette already provides `>`, `?`, and search. |
| **3. Multi-style Window Chrome (`auto \| mac \| windows \| minimal`) & Window Settings Page** | `src/shell/chrome/{WindowChrome,ChromeCaptionButtons,chromeStyles,windowSettingsStore}.ts*`, `src/modules/settings/WindowsPage.tsx` | **Idle CPU: `0`** (pure CSS variable update `--chrome-height`, `--win-radius`, button flex order; no extra loops or observers). | **User UI:** **Settings -> Windows -> Mac** keeps static default. **Code:** hardcode `'mac'` in `windowSettingsStore.ts` (`resolveWindowChromeStyle`). |
| **4. Interactive Dock Editor & 9-Icon Overflow Popover** | `src/shell/Desk/{Dock,dockStore,dockKeyboard}.ts*`, `src/modules/settings/DockEditorSection.tsx` | **Idle CPU: `0`** (pure `useMemo` computation over <=16 entries when Dock/windows change; `useDockStore` persisted JSON). | **User UI:** **Settings -> Layout -> Dock Order -> Reset Dock** or hide unwanted entries. **Code:** simplify `computeDockLayout` in `dockStore.ts`. |
| **5. Focus Sessions App, Timers Engine & Focus Screen** | `src/modules/focus/*`, `src/services/focus/{focusRuntime,timersRuntime,focusMath}.ts`, `src/tools/{pomodoro,timer}/*` | **Idle CPU: `0`** when no session/timer is active. Active Countdown Timers schedule one-shot `setTimeout` alarms (`0` polling ticks while window closed/minimized). Only an open, unpaused `FocusWindow` or `FocusScreenOverlay` runs a 1 Hz display `setInterval`. Audio chime runs <= `30s` at `2s` intervals until dismissed. | **User UI:** Keep no active Focus session or toggle **DND during Focus** off in **Settings -> Focus**. **Code:** remove `<FocusScreenOverlay />` in `Desktop.tsx` & Focus/Timers scheduler calls in `registerAll.ts`. |
| **6. Reminders Multi-View Calendar (Month / Week / 30d Agenda)** | `src/modules/reminders/{CalendarViews,CalendarWeekAgenda,CalendarDayPanel}.tsx`, `src/modules/reminders/logic/calendar.ts` | **Idle CPU: `0`** (computes 6x7 grid & max 500 `occurrencesInRange` inside React `useMemo` only while Calendar tab is mounted and `viewMode !== 'list'`). | **User UI:** Leave Reminders on **List** view (`viewMode: 'list'`). **Code:** remove Month/Week/Agenda segmented tabs in `src/modules/reminders/Window.tsx`. |

---

## 4. Discrepancies Found in Existing `docs/`

These discrepancies were discovered during our Stage A audit against actual code and are recorded transparently rather than hidden:

1. `docs/MOCK_DATA.md` (not rewritten as part of the 8 handoff docs, documented here instead):
   - Header says `(Stage A, Phase 3)` despite containing Phase 3–5 entries.
   - Line 49 names `STORAGE_KEYS.FOCUS` (`focus.v1`) — does not exist in `src/core/storage.ts`; actual keys are `FOCUS_SESSIONS` (`focus.sessions.v1`), `FOCUS_SETTINGS` (`focus.settings.v1`), and `TIMERS` (`timers.v1`).
   - Line 45 states `MockFlashcardsService` seeds `7 days` of logs; `src/services/flashcards/flashcards.mock.ts` actually seeds **14 days** (`d = 13` down to `0`).
   - Line 12 states `MockNetworkPulseService` emits `"36–54 ms, 78–92 Mbps"`; `MockNetworkPulseService` inherits `MockNetworkService` (`lagosSampleForTime`), which ranges `5–90 Mbps`, `30–250 ms`, `0–8%` loss across off-peak/day/evening hours.
2. `docs/ARCHITECTURE.md` (updated): Previously omitted Phase 5, still recommended `npm ci --legacy-peer-deps`, omitted 7 of 8 `scripts/e2e/` scripts, and wrongly claimed `registerApp()` registers `skills` and `homeSuggestions`.
3. `docs/MODULE_CONTRACT.md` (updated): Previously had outdated `AnswerCard` types, wrongly claimed `registerApp()` auto-registers skills/suggestions, and lacked all 11 active service TypeScript signatures + mock latency/error/event contracts. Note also `MockFocusService.loadAll` silently resets corrupt payloads to defaults whereas Notes/Reminders/Flashcards return `err({ code: 'INVALID' })`.
4. `docs/SERVICE_SWAP_GUIDE.md` (updated): Previously omitted 4 of the 14 `*.mock.ts` files (`networkPulse.mock.ts`, `projects.mock.ts`, `searchProviders.mock.ts`, `homeSuggestions.mock.ts`), lacked Electron Process & Permissions columns, and its example `NetworkService` wrapper swallowed errors into `ok(...)`.
5. `docs/AGENTS.md` (updated): Previously omitted `scripts/check-boundaries.mjs` from the boundary enforcement rule and lacked explicit App/Tool addition & `src/vendor/` export-line rules.
