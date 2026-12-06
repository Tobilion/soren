# Mock Data & Fault Injection (Stage A, Phase 3)

## `MockStorageService` (`src/services/storage/storage.mock.ts`)
- Backed by `localStorage` under the `soren:` key prefix (with in-memory Map fallback in Node unit tests).
- Configurable in **Settings -> Developer**:
  - `slowStorageMs` (0–3000 ms)
  - `failNextSave` (rejects next `set()` with `UNKNOWN`)
  - `corruptLayoutOnNextLoad` (triggers Zod layout recovery fallback)
  - `storageFaultMode`: `'normal' | 'empty' | 'partial' | 'timeout' | 'denied' | 'malformed'`

## `MockNetworkPulseService` (`src/services/network/networkPulse.mock.ts`)
- Emits deterministic Lagos-range latency samples (`36–54 ms`, `78–92 Mbps`) every 3 seconds.
- Fault modes: `'normal' | 'slow' | 'offline' | 'denied'`.

## `MockSearchProviders` (`src/services/search/searchProviders.mock.ts`)
- Seeds >320 deterministic documents (`Notes`, `Flashcards`, `Reminders`, `Tools`, plus dynamically generated study corpus docs) alongside live Shell providers (`Apps`, `Scenes`, `Commands`) and live `notes-live` / `reminders-live` indices.
- Developer controls:
  - `slowSearchMs` (0–1500 ms artificial search delay -> shows loading shimmer)
  - `failSearchProviderId` (e.g. `'notes-mock'` throws to prove partial-index isolation without crashing other providers).

## `MockCommandService` (`src/services/command/command.mock.ts`)
- Deterministic intent matcher supporting `git status`, `npm run build`, `npm test`, `npm run lint`, `dev server for <project>`, and blocked destructive patterns (`rm -rf`, `sudo`, `format`, `mkfs`, `dd if=`, `shutdown`).
- Classifies commands into `'low' | 'medium' | 'high' | 'blocked'` risk tiers; `blocked` refuses execution; `high` requires typing the project confirmation string.
- Fault modes (`commandFaultMode`): `'normal' | 'slow' | 'timeout' | 'denied'`.

## `MockNotesService` (`src/services/notes/notes.mock.ts`) & `MockNotesQuickService`
- Seeds 6 nested folders and 8 CS student Markdown notes under `STORAGE_KEYS.NOTES` (`notes.v1`), including `[[wikilinks]]`, `#tags`, H2s, and TypeScript snippets.
- `MockNotesQuickService` also appends quick-captured notes into `notes.v1` and emits `notes.syncRequested`.
- Cross-tab sync: uses `storage.watchKey('notes.v1')` (`window` `'storage'` event) to reload clean tabs or show `[data-testid="notes-conflict-banner"]` when another tab saves while local edits are dirty.
- Developer fault modes (`notesFaultMode`): `'normal' | 'empty' | 'loading' | 'error' | 'fail-save'` (Storage full).

## `MockRemindersService` (`src/services/reminders/reminders.mock.ts`) & `MOCK_PROJECTS`
- Seeds 6 reminders under `STORAGE_KEYS.REMINDERS` (`reminders.v1`) wired to `runScene: 'study-mode'`, `openApp: 'flashcards'|'network'|'notes'`, and `runCommand: 'Open project: Oja'` (backed by `src/services/projects/projects.mock.ts`).
- Cross-tab scheduler lease: `storage.claimOnce('reminder.fire.<id>.<dueAt>', 30_000)` prevents duplicate reminder notifications across open tabs.
- Notification behavior: calls browser `window.Notification` only when `permission === 'granted'`, DND is off, and `notifyBrowser === true`; Notification Center & Settings display explicit `default` / `granted` / `denied` status states.
- Developer controls:
  - `advanceClockMs` (`+15m`, `+1h`, `+1d`, `Reset clock`) shifting `nowMs()` live across `core/scheduler`.
  - `remindersFaultMode`: `'normal' | 'empty' | 'loading' | 'error' | 'fail-save'`.

## `HomeSuggestionProvider` & Telemetry Mock Controls
- Apps & defaults feed up to 4 dynamic Home chips (`Start Study mode`, `Dev server for Oja`, `Run a speed test`, `New note`).
- **Settings -> Developer -> Home Canvas Telemetry** displays live `particleCount`, `fps`, `governorLevel`, `loopMode`, and provides the **`Throttle CPU`** toggle (`throttleCpu`) to inject `>= 34 ms` simulated frame durations and trigger the frame-time governor step-down + single toast.

## `MockFlashcardsService` (`src/services/flashcards/flashcards.mock.ts`)
- Browser-preview/test only: Electron selects `RealFlashcardsService` (typed IPC to main SQLite) whenever the preload bridge exists.
- Seeds a 4-level hierarchy (`year -> semester -> course -> topic`) with CS coursework cards (`CSC 301`, `ENG 204`) and 14 days of review logs under `STORAGE_KEYS.FLASHCARDS` (`flashcards.v1`).
- Fault modes (`flashcardsFaultMode`): `'normal' | 'empty' | 'loading' | 'error' | 'fail-save'`.

## `MockFocusService` (`src/services/focus/focus.mock.ts`) & `MockMockControls`
- Seeds recent work/break sessions under `STORAGE_KEYS.FOCUS` (`focus.v1`) and Focus settings under `STORAGE_KEYS.FOCUS_SETTINGS`.
- All elapsed durations compute strictly from timestamps (`startedAt`, `pausedMs`, `endedAt`); survives reloads and simulated clock jumps (`clockOffsetMs`) with `"Session ended while you were away"` / 12-hour recovery prompts.
- Fault modes: `focusFaultMode` (`'normal' | 'empty' | 'loading' | 'error' | 'fail-save'`) and `toolboxFaultMode` (`'normal' | 'empty' | 'loading' | 'error'`).

## `MockNetworkService` (`src/services/network/network.mock.ts`, `networkSeed.ts`, `speedTestRunner.ts`, `outageTracker.ts`)
- Single source of truth registered as both `services.network` and `services.networkPulse`, backing TopBar latency indicator, NetworkWidget, Home `"how's my network"` / `"run a speed test"` skills, and `NetworkWindow`.
- **Lagos diurnal baseline (`lagosSampleForTime`):** Generates realistic Lagos-style throughput (`5–90 Mbps`), latency (`30–250 ms`), and occasional packet loss (`0.5–8%`), with lower daytime/evening peak throughput (18:00–23:00).
- **Separated failure states:**
  - **Outage (`outageTracker.ts`):** Pure state machine opening after `2` consecutive failed probe ticks across `>= 2` targets (`cloudflare-1.1.1.1`, `google-8.8.8.8`, `lagos-ixp`), closing after `2`-tick hysteresis, and ignoring sleep/clock gaps (`> 60_000 ms`) so system sleep never invents false outages. Stored in `STORAGE_KEYS.NETWORK_DATA` (`outages`, `cause: 'unknown'`) and logged as `outage`.
  - **Failed / Partial Speed Tests (`speedTestRunner.ts`):** Failed speed tests record `status: 'failed'` (`speedtest-failed`) without creating an outage; partial upload failures (`partial-upload`) preserve measured download Mbps & latency honestly while reporting `upMbps: null`.
- **Developer controls (`Settings -> Developer -> Network & Console Fault Controls`):**
  - **`Break the network`** toggle (`breakNetwork`): Fails all probe targets, turns TopBar & Home Offline, opens an outage after 2 probe cycles, and aborts speed tests cleanly.
  - **`networkTestFault`**: `'normal' | 'partial-upload' | 'fail-test' | 'empty' | 'loading' | 'error'`.

## `MockConsoleService` (`src/services/console/console.mock.ts`) & Shared Matcher/Safety (`src/core/commandMatcher.ts`, `src/core/safety.ts`)
- Shares the exact `MOCK_PROJECTS` registry (`oja`, `covenant-portal`, `netpulse`, `dream-kick`, `studyflash`) and `classifyCommandRisk` engine with `MockCommandService` (Home AskBar).
- **Deterministic matcher (`logic/matcher.ts`):** Matches intents (`dev_server`, `run_tests`, `git_status`, `install_deps`, `build_project`, `lint_project`), extracts project slots with Levenshtein fuzzy tolerance, prompts for project choice on ambiguity, and shows helpful suggestions + disabled `"AI helper (not configured)"` on unknown inputs.
- **Risk gates & `blocked` invariant (`logic/risk.ts`):** `low` (inline Run), `medium` (confirm Dialog), `high` (amber checkpoint card + typing project name), `blocked` (red card, zero Run button, hard `DENIED` return inside `run()` even on forged inputs). Guards obfuscated `rm -rf`, outside-root deletes, `git reset --hard`, `npm publish`, force push, and `curl ... | sh`.
- **Output & redaction (`logic/redact.ts`, `logic/ansi.ts`):** Parses ANSI SGR codes via CSS tokens, streams long-running dev commands with `Stop` cancellation, persists command history (`STORAGE_KEYS.CONSOLE_HISTORY`), and `redact()` strips AWS keys, GitHub tokens, JWTs, `.env` secrets/URL credentials, and private keys while preserving git commit SHAs and UUIDs.
- **Developer fault mode (`consoleFaultMode`):** `'normal' | 'empty' | 'loading' | 'error' | 'stream-fail'`.

## Stage B Replacement Summary (Phase 3–5)
| Stage A Simulation | Module / File | Stage B Replacement |
| --- | --- | --- |
| `localStorage` (`soren:notes.v1`, `reminders.v1`, `flashcards.v1`, `focus.v1`, `dock.v1`, `network.*`, `console.*`) | `src/services/storage/storage.mock.ts` | Electron main-process SQLite/JSON atomic IPC storage |
| `clockOffsetMs` (`nowMs()`) | `src/core/clock.ts` | Native OS monotonic clock + `powerMonitor` resume check |
| `claimOnce` localStorage lease & `storage` event | `src/services/storage/storage.mock.ts`, `notesSyncHelpers.ts` | Single-instance Electron main scheduler + IPC file lock |
| Browser `window.Notification` | `src/core/scheduler/dispatchReminder.ts` | Native Electron `Notification` with action callbacks |
| `MOCK_PROJECTS` dev server & PTY stream | `src/services/projects/projects.mock.ts`, `src/services/console/console.mock.ts` | Real `node-pty` child-process runner + git stash checkpoints |
| Lagos diurnal probe/speed-test generator | `src/services/network/network.mock.ts` | Multi-target ICMP/HTTP probe worker & speed-test runner |
| Simulated StudyFlash SM-2 mapping | `src/engines/studyflash/sm2.ts` (single shared engine; old `src/modules/flashcards/logic/sm2.ts` path removed) | Real engine in Phase 9; legacy parity measured in `docs/audit/studyflash-SM2-PARITY.md` |
