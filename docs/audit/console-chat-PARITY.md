# Console Chat — Phase 8h PARITY

Method: every user-facing capability named in the Phase 6.0 intake docs
(`docs/audit/project-console.md`, `docs/audit/console-PARITY.md`,
`docs/audit/netpulse.md`, `docs/audit/netpulse-PARITY.md`) plus the original Local
Project Console (LPC) and NetPulse sources is listed below. Status is one of:

- `ported` — present and working in the current Soren tree before Phase 8h.
- `will port in 8h` — implemented by this phase.
- `deferred (why)` — intentionally not in Phase 8h, with the reason stated.

Phase 8h is a Console chat UX, shell-chrome and NetPulse-chat-skills phase. It is not a
full LPC intent port. The deterministic engine implements a deliberately small command
set (dev server, tests, git status, install, build, lint, raw shell); the rest of the
LPC catalog is recorded here as deferred rather than silently dropped. The Phase 8d
battery test (`src/engines/project-console/__tests__/lpcBatteryPort.test.ts`) records
24 of 516 LPC battery rows as portable without the semantic model.

## 1. LPC — project discovery, config and workspace

| User-facing capability | Original behavior | Status | Reason / Soren home |
|---|---|---|---|
| Register a project folder | Native folder choice, canonical path stored | ported | Native picker in main; registry under Electron `userData` |
| Remove a registered project | Remove from workspace | ported | `removeProject` + Console project chips |
| List registered projects | Project list/tabs | ported | Console project chips; `getProjects` |
| Automatic discovery of `~/Desktop/Projects` | `projectDiscovery.js`, default root | deferred (native picker is the trust boundary; no auto-scan) | Auto-scanning arbitrary folders is a larger trust/permission decision |
| `console.config.json` trigger/action entries | Per-project command registry | deferred (config editor and config-driven matching are not part of 8h) | Deterministic grammar covers the command set |
| `console.tools.json` tool registry | Per-project tool definitions | deferred (Phase 11 target; tool intents are not part of 8h) | No tool-call loop in the chat yet |
| Project attributes: docs, entry points, codebase index, memory | `projectMemory.js`, `codebaseIndexer.js` | deferred (knowledge/index pipeline is not ported) | Chat answers do not claim project knowledge |
| Active project, tabs, display name | `tabWorkspaces`, `set_display_name` | deferred (Soren uses window/project chips, not LPC tabs) | No LPC workspace model in Soren |
| Project context handoff from AskBar | "Open in Console" | ported | `console.openCommand` event + `getLastConsoleHandoff` |

## 2. LPC — command intents

### 2.1 Intents Soren implements

| Intent | LPC equivalent | Status | Notes |
|---|---|---|---|
| Run dev server / site | `run_project` | ported | `dev_server`, real registered cwd, streaming output |
| Run tests | `run_tests` | ported | `run_tests` |
| Git status | `system.chit_chat.git_status` | ported | `git_status` |
| Install dependencies | `npm_run` (generic) | ported | Soren-specific `install_deps` intent |
| Build project | `npm_run` (generic) | ported | Soren-specific `build_project` intent |
| Lint / typecheck | `npm_run` (generic) | ported | Soren-specific `lint_project` intent |
| Direct shell command | executor | ported | Argv-safe, `shell: false`, safety engine |
| Ambiguous project choice | did-you-mean / disambiguation | ported | Candidate buttons in Console |
| No-match suggestions | did-you-mean chips | ported | Static suggestions; no semantic ranking |

### 2.2 Deferred LPC intent families

Every family below is user-visible in LPC. None is silently dropped; none is required
for the 8h chat contract.

| Family | Intents included | Status | Reason |
|---|---|---|---|
| Project knowledge | overview, how to run, commands, readme, architecture, ask documents | deferred (knowledge/index pipeline not ported) | Requires project docs parsing and codebase indexing |
| Project context | dev-server status, test context, entry point, config, structure, file count, recent activity, running processes, scan servers, file relations | deferred (context queries are not part of the 8h command set) | Some overlap with Network/git status, but no LPC context engine |
| File tools | find, read, create, append, open file, copy path, reveal, open in Explorer/Terminal/VSCode/Cursor, open with | deferred (Phase 11 target; file-mutation and open flows are outside 8h) | Needs the LPC tool gate and editor integration |
| Code search | semantic code search | deferred (no embedding model in Soren) | Semantic matcher is intentionally absent |
| Git read helpers | fetch, ahead/behind, list/create tags, list stashes, remote info, recent commits, what changed | deferred (Phase 11 target; Phase 10 launcher reads branch/dirty/ahead-behind/last commit, but the Console chat has no route to those services) | Only `git status` is in the deterministic chat set; extending it needs a Console-to-main git route |
| Git write helpers | add, commit, commit+push, pull, push, init, remote add, ignore add | deferred (high-risk git mutations are not part of 8h) | Checkpoint/confirm UX exists, but the intents are not wired |
| Checkpoint | `project.workflow.checkpoint` | ported | Main creates a checkpoint before high-risk runs; manual checkpoint service exists |
| Open site / HTML / GitHub page | `project.action.*` | deferred (browser-open actions are not in 8h) | No URL-safety flow in the chat |
| Notes intents | create/list/search/delete/trash | deferred (Notes app exists; not a Console intent) | Scope guard: separate App |
| Reminder intents | create/list/cancel | deferred (Reminders app exists; not a Console intent) | Scope guard: separate App |
| Calculator / time / date | `system.chit_chat.calculate/date/time` | deferred (not part of the 8h chat contract) | AskBar/Calculator cover this outside Console |
| Clipboard / snippets | show/copy/clear/save/delete | deferred (no clipboard panel in Console) | Separate tool surface |
| CSV tools | sum/average/count/filter | deferred (no spreadsheet panel in Console) | Separate tool surface |
| PDF tools | merge/split/extract text/pages/watermark | deferred (no PDF panel in Console) | Separate tool surface |
| Backup | create/list | deferred (no backup panel in Console) | Separate tool surface |
| Notifications / documents / marketplace / repo map / folder explorer / file tools menu | panel openers | deferred (Soren has its own apps; no LPC panels) | Scope guard |
| Small talk / help / how-to / troubleshoot / deploy / needs-AI / yes-no / clarify / correction / greeting / gratitude / farewell / empathy | `system.chit_chat.*` | deferred (no conversational NLP layer in 8h) | Deterministic-first chat; AI slot stays off |
| Multi-intent phrases | A-15 multi dispatch | deferred (single-intent plans only) | Needs a planner, not a matcher tweak |
| German locale | i18n POC | deferred (Soren UI is English) | No locale system for Console |
| Command reference | `list_commands`, browsable docs | deferred (no command catalog screen in 8h) | Static suggestions only |

## 3. LPC — chat, conversation and UI behavior

| Capability | Original behavior | Status | Reason / Soren home |
|---|---|---|---|
| Conversational turn structure | user → plan/answer → stream → done | ported | Chat thread replaces the terminal layout |
| Streaming output | `stream_start/token/end` | ported | `ConsoleService.run` events; moves into an output message card |
| Plan card with command + risk + reasons | risk/confirm cards | ported | `RiskPlanCard`; 8h shows real cwd and real command |
| Run / Explain / Cancel | confirm gates | ported | Plan card buttons; blocked plans have no Run |
| Answer cards | `answer` message | ported | Assistant message cards |
| Error cards | `error_output` | ported | Plain-language error message type |
| Copy output | `copy_to_clipboard` | ported | Copy / Copy redacted |
| Stop running process | `stop_process` / cancel | ported | Stop button + run manager cancel |
| New conversation | `clear_console` / new session | ported | Sidebar "New conversation" |
| Rename conversation | session meta | ported | Sidebar rename |
| Delete conversation | session delete | ported | Sidebar delete |
| Filter conversations | history search | ported | Sidebar filter |
| Pin history | `togglePinHistory` | ported | Service method exists; sidebar keeps the affordance |
| Clear history | `clear_console` | ported | `clearHistory` |
| Conversation persistence | session JSON/NDJSON | ported | Existing `StorageService`; retention cap |
| Import LPC sessions | 8e data continuity | deferred (no import flow or decision yet) | Originals stay untouched; not required by 8h |
| Share/export session | `shareSession` | deferred (no share surface in Soren) | Not in 8h |
| Did-you-mean chips | semantic near-miss | deferred (no semantic ranking) | Static no-match suggestions remain |
| Tool start/result cards | tool loop | deferred (no tool loop) | AI slot is off |
| AI thinking / streamed answer | Ollama | deferred (explicitly not wired) | Optional AI slot stays off and labeled |
| Command reference screen | docs catalog | deferred (not in 8h) | — |
| Process dock / live process tree | ProcessDock | adapted | Streaming output card + Stop; no separate process tree |
| Keyboard path | Enter send, Shift+Enter newline | ported | Composer requirement |
| Empty / loading / error states | — | ported | Chat states |
| Reduced / Off motion | — | ported | Honor motion setting |
| Minimize/suspend runs nothing | — | ported | Cancel active run on suspend |

## 4. LPC — safety, checkpoints and storage

| Capability | Original behavior | Status | Notes |
|---|---|---|---|
| Hard blocklist | `dangerousPatterns.isCommandBlocked` | ported | `classifyCommandRisk` blocked level |
| Risk classifier | `commandRisk.isDestructiveCommand` | ported | Low/medium/high/blocked |
| Confirm gates | tool gate + confirm cards | ported | Plan card; model cannot self-approve |
| Checkpoint before mutations | `gitSafety.createCheckpoint` | ported | Main refuses high-risk runs if checkpoint fails |
| Non-git project refusal | `success:false` + message | ported | No auto `git init` |
| Sandboxing | executor sandbox | adapted | Argv-safe `shell:false`, sanitized env, output cap, tree cancel |
| SSRF guards | `urlSafety` | deferred (no URL-open intent) | Not reachable from the 8h command set |
| Nothing runs without a click | confirm gates | ported | Chat plan card Run click |
| Blocked command has no Run | blocklist | ported | Blocked card only offers Dismiss |
| Real cwd shown, no fake `cd ~/...` | — | ported | Observed-bug fix |
| Signed exit codes + plain language | — | ported | Observed-bug fix |
| npm preflight / subfolder package.json | — | ported | Observed-bug fix |
| Project session files in `<project>/.console` | session JSON/NDJSON | deferred (Soren stores under `userData`) | Avoids writing into user projects |
| `data/conversations/index.json` | fast lookup | deferred (Soren storage layout) | Existing `StorageService` instead |
| History preview | last output preview | ported | `ConsoleHistoryEntry.outputPreview` |
| Retention cap | — | ported | 30 conversations / 120 messages / 400 output lines |

## 5. LPC — CLI, web UI and protocol

| Capability | Original | Status | Reason |
|---|---|---|---|
| CLI `init/launcher/cli/doctor/auth` | `bin/cli.js` | deferred (Soren is a desktop app) | No LPC CLI surface |
| `start.bat` menu / port probing | 3000–3019 | deferred (Electron app) | Not applicable |
| Flask/Express dashboard | web UI | deferred (Soren has its own shell) | Not applicable |
| WebSocket protocol | `/stream` | deferred (replaced by typed IPC) | Soren uses preload/IPC |
| REST routes | `/api/*` | deferred (replaced by typed IPC) | Soren uses preload/IPC |
| Auth / login / users | LPC auth | deferred (single-user desktop) | Not in 8h |
| Workspace tabs / exports | LPC workspace model | deferred (Soren windows) | Not in 8h |
| Tour / screensaver / boot overlays | LPC overlays | deferred (Soren shell owns onboarding) | Not in 8h |

## 6. NetPulse — measurement and diagnostics

| User-facing capability | Original behavior | Status | Soren home / reason |
|---|---|---|---|
| Live speed test | Ookla CLI + fallbacks | ported | `NetworkService.runSpeedTest`; 8h adds a chat action card, never auto-run |
| Download/upload/ping/jitter/loss | Ookla JSONL parser | ported | `SpeedResult` |
| Loaded/idle latency | Ookla phases | ported | Engine/result fields |
| Server labels | Ookla server name/location | deferred (not in `SpeedResult` contract) | Numeric result is ported; labels are not surfaced |
| Unit auto-scale | kbps/Mbps/Gbps | ported | `formatSpeedMbps` |
| Partial results | `PartialTestError` | ported | `SpeedResult.status='partial'` + banner |
| Failed test vs outage | distinct states | ported | Separate banners and log kinds |
| Outage rule (N consecutive failures) | `classify_outage` | ported | Outage tracker |
| Sleep/resume guard | >60 s gap ignored | ported | Power/suspend handling |
| Outage types (local/ISP/DNS) | evidence-based classification | deferred (`NetworkOutage.cause` is `unknown`) | Evidence not in the current contract |
| Recovery hysteresis | N pass ticks | ported | Outage tracker |
| Health score + bands/weights | `insights.py` | ported | Measure tab health ring |
| Category suitability (gaming/streaming) | compatibility table | ported | Measure tab |
| Plan-speed progress | `plan_speed_mbps` | ported | Measure tab |
| Samples storage | SQLite measurements | ported | `netpulse_samples` |
| Outages storage | SQLite outages | ported | `netpulse_outages`; 8h reads it for chat skills |
| Failed-test storage | SQLite failed_tests | ported | Storage engine |
| Settings | settings table | ported | Settings tab/service |
| Retention/downsample | new in Soren | ported | `applyRetention` |
| Skipped-cycle surface | UI addition | deferred (not shown in Soren) | Table exists; no surface |
| Internal-error details | UI addition | deferred (not shown in Soren) | Log exists; no surface |
| Loss/jitter time series | UI addition | deferred (Trends shows latency only) | Not in 8h |
| Custom date range | UI addition | deferred (fixed 24h/7d/30d) | Not in 8h |
| Banner variants (rate-limit/skipped) | UI addition | deferred (basic banners only) | Not in 8h |
| CLI `once/watch/export/demo/serve` | Python CLI | deferred (Soren scheduler calls the service) | Not a user-facing Soren command |
| `/api/settings` | Flask route | adapted | Typed service |
| Watchdog / rate-limit / backoff | engine behavior | ported | Engine |
| Log query/filter | `log_query.py` | ported | Log tab |
| CSV export | `log_query.py` | deferred (no export action in Soren) | Not in 8h |

## 7. NetPulse — chat skills (Phase 8h)

All skills use only the `NetworkService` interface from `getServices().network`. No
Network module internals are imported.

| Skill phrase | Behavior | Status | Notes |
|---|---|---|---|
| "am I online" / "how's my internet" | Latest ping + status + engine label | ported | `getLatest()`; no speed test |
| "last outage" | Most recent outage from `netpulse_outages` | ported | `getOutages()`; plain-language duration |
| "show outages today" | Outages overlapping the local day | ported | `getOutages('24h')` filtered to today |
| "run a speed test" | Action card with Run button | ported | Never auto-runs |
| Speed-test consent | Existing consent dialog + metered note | ported | Reuses `getConsent`/`setConsent`; no license flags without stored consent |
| Speed-test progress/result | Progress + result card | ported | `runSpeedTest(onProgress)` |
| Consent absent | Fallback/latency-only choice | ported | Test covers consent-absent path |
| Metered-connection warning | Consent dialog copy | ported | Shown before any transfer |

## 8. Phase 8h acceptance rows (explicit)

| Requirement | Status |
|---|---|
| Parity table saved before code changes | ported (this document) |
| Signed exit codes + plain-language mapping | ported |
| Real cwd and real command in plan cards | ported |
| npm preflight: missing root `package.json` refuses with message | ported |
| npm preflight: subfolder `package.json` offers a run button scoped to that subfolder | ported |
| Tests for exit mapping, real cwd/command, preflight | ported |
| Chat layout merged into app tokens/themes (no hard-coded colors) | ported |
| Sidebar: new / rename / delete / filter conversations | ported |
| Composer: Enter sends, Shift+Enter newline, keyboard path | ported |
| Empty / loading / error states | ported |
| Reduced / Off motion honored | ported |
| Minimize/suspend runs nothing | ported |
| Message types: user, plan, streaming output, result summary, error | ported |
| Deterministic matcher first; AI off by default in labeled slot | ported |
| Blocked commands explain why and have no Run | ported |
| Nothing executes without a user Run click | ported |
| Conversations persisted via existing storage with retention cap | ported |
| NetPulse chat skills use only the `NetworkService` interface | ported |
| Speed-test consent absent opens the dialog; Run never auto-starts | ported |
| Native title bar merged with Soren top bar (`hidden` + overlay + drag region) | ported |
| Dock setting Always / Auto-hide / Hidden, default Always | ported |
| Auto-hide reveals on hover at bottom edge and keyboard focus | ported |
| Maximized windows use full usable area and never sit under visible dock | ported |
| Console fake mac traffic-light duplication reviewed/removed or justified | ported (justified: Console has no traffic-light code; shared `WindowChrome` caption buttons are in-app window chrome, not a second OS title bar) |
| No changes to `src/vendor` | ported (no `src/vendor` edits in 8h) |
| All three themes keep working | ported |
| Packaged verification extended (chat run, Stop, title bar, dock, child cleanup, no listeners) | ported (isolated throwaway `userData`; verified chat plan, Run, streaming, Stop, title-bar geometry, dock modes, maximize inset, no listeners after quit) |

## 9. Deferred summary (explicit, no silent drops)

Deferred items fall into five groups:

1. **Full LPC intent catalog** (knowledge/context/file/git-write/tool/notes/reminders/
   PDF/CSV/clipboard/backup/open-in-editor/small-talk/multi-intent/i18n). Reason: 8h
   ships a deterministic chat over the existing command set, not the semantic LPC
   planner.
2. **Semantic matcher and Ollama AI.** Reason: AI is off by default and the 8h contract
   explicitly keeps it in a labeled, optional slot without wiring Ollama.
3. **LPC web/CLI/protocol surfaces.** Reason: Soren is an Electron desktop app with
   typed IPC; those surfaces have no Soren home.
4. **LPC session import/share and project-local session files.** Reason: Soren persists
   through `StorageService`; import/share are separate product decisions.
5. **NetPulse UI additions** (server labels, outage cause typing, skipped cycles,
   internal-error details, loss/jitter charts, custom ranges, CSV export). Reason: not
   required for the chat skills; the underlying data exists where noted.

### 9.1 Phase 10 addendum (deferred chat intents)

Phase 10 reviewed the deferred chat intents against its new services. None was added:
the Console engine runs behind its own utility-process route, while the Phase 10 git
runner (`src/engines/launcher/gitStatus.ts`) and editor launcher are main-process-only.
Wiring them into chat would add a new engine-to-main route rather than reuse the existing
Console safety path, so they stay deferred with explicit targets:

| Intent group | Target | Reuse condition |
|---|---|---|
| Git status, recent commits, what changed | Phase 11 | Add one read-only Console-to-main route over `readGitStatus`; no shell and no write commands. |
| File find/read/open and open-in-editor | Phase 11 | Reuse the launcher editor probe plus the existing tool gate; file mutation needs its own confirmation design. |
| Tool intents / `console.tools.json` | Phase 12 | Requires a tool-call loop and per-tool permission declaration, not a matcher tweak. |

## 10. Verification references

- LPC intake: `docs/audit/project-console.md`, `docs/audit/console-PARITY.md`.
- NetPulse intake: `docs/audit/netpulse.md`, `docs/audit/netpulse-PARITY.md`.
- Deterministic battery port: `src/engines/project-console/__tests__/lpcBatteryPort.test.ts`.
- Phase 8 verdict and NOT RUN items: `docs/AUTONOMOUS_LOG.md`.
