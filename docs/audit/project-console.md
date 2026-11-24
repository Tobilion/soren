# Soren Stage B Intake Audit — Local Project Console

Read-only survey. All paths absolute. Evidence markers `R=` read by `read` tool, `L=` dir-listed.

## 1. Entry points & runtime

| Item | Detail |
|---|---|
| npm name / version | `local-project-console` 1.0.13 (R: package.json) |
| `bin` | `bin/cli.js` — subcommands: `init`, `launcher`, `cli`, `doctor`, `auth reset-password` |
| Server entry | `server/index.js` (Express app + `init()`); `server/boot/portBind.js` (R). Runtime Node v24.18.0 (node -e scan); engines `>=20` satisfied |
| CLI client | `server/cli-client.js` (launched by start.bat when choosing `C`) |
| Windows launcher | `start.bat` — probes ports 3000–3019 for `/api/projects`, menu `W/C/Q`, rotates server.log/.err.log → .prev |
| Desktop shell (Stage B sibling) | `desktop/main.cjs` — sets `CONSOLE_DATA_DIR=app.getPath('userData')` (L: desktop/) |
| Other starts | `npm run dev` (`tsx server/index.js`), `npm start` (`node dist/server.js`), `npm run launcher`, `scripts/daemon.mjs` |
| Port | 3000–3019 default (`server/portConfig.js` R, `server/boot/portBind.js` R); HOST 127.0.0.1 |

## 2. Dependencies & native modules

46 declared (23 deps, 21 dev, 2 optional). License scan of `node_modules/*/package.json` (node -e, VERIFIED where found): most MIT (e.g. `express 4.22.2`, `ws 8.21.1`, `pino 10.3.1`, `fuse.js 7.5.0`, `chalk 6.0.0`, `figlet 1.11.4`, `boxen 8.0.1`, `cowsay`, `archiver 7.0.1`, `chrono-node 2.10.1`, `lucide-react 0.546.0`, `motion 12.42.24`...). Dev notable: `@stryker-mutator/core` **Apache-2.0**; optional `@xenova/transformers` **Apache-2.0**, `re2` **BSD-3-Clause** (native prebuilds; see §3).

**Native modules (VERIFIED by install scripts + platform packages present):**
- `re2` — install/postinstall scripts; platform prebuilds.
- `esbuild` — `postinstall` (binary in `@esbuild/<triple>`).
- `protobufjs` 7.6.6 (devDep, noted via node_modules scan; also appears in root `allowScripts`).
- Root `package.json` `allowScripts` also allows re2/sharp/protobufjs postinstall scripts.

## 3. Data storage (exact paths)

- Base resolver: **`server/dataPath.js`** (R) — `getDataDir()` = `process.env.CONSOLE_DATA_DIR` or `path.resolve('data')`; ~35 modules call `resolveData(...)`.
- Live dirs: `C:\Users\tobil\Desktop\Projects\Project console\data\` — `backups/`, `conversations/`, `distillations/`, `general-workspace/`, `near-misses/`, `review-candidates/`, `telemetry/`, `users/`, `workspace-exports/` (L); files incl. `auto-start.json`, `clipboard-history.json`, `learned-intents.json`, `match-stats.jsonl`, `notification-history.json`, `notifications.json`, `schedules.json`, `snippets.json`, `tuning.json`, `users.json` (paths inferred from resolver greps; L).
- Session store: `server/conversationStore.js` (R) — per-session NDJSON + meta JSON; `data/conversations/index.json` (sessionIndex); project-scoped `<project>/.console/sessions/` (see FOLDER_MAP/FOLDER note).
- Embedding model cache: `.cache/` — `config.json`, `tokenizer.json`, `model_quantized.onnx` (L).
- Other: `server/workspaceExports.js` → `data/workspace-exports/`; `server/intentVectorCache.js` → `.cache/intent-vectors.json` (from grep).
- Repo-root logs (L): `server.log`, `server.err.log`, `server.pid` (+ `.prev`).

## 4. Config & env

- `console.config.json` = `{ "workspaceType": "dev" }` (R). `console.tools.json` (R, partial): tool registry (`open_in_vscode`, `count_loc`, `find_todos`, `check_disk_usage`, `git_quick_log`...).
- Env vars (grep `process.env.\w+`): `PORT`/`HOST` (server/portConfig.js), `CONSOLE_DATA_DIR`, `OLLAMA_HOST`, `OLLAMA_NUM_CTX`, `NODE_ENV`, `PROJECTS_DIR` (server/state.js — default `os.homedir()\Desktop\Projects`), `DEV_URLS_FILE`, `CLIPBOARD_HISTORY_FILE`, `EDITORS_FILE`, `WATCH_RULES_FILE`, `LOG_LEVEL`, `DISABLE_REPLAY_SCHEDULER`. No `.env` files found (glob `**/.env*` → none).

## 5. Tests

| Suite | File | Runs via | Content |
|---|---|---|---|
| 1 | `server/test/matcher.test.js` (R, 35 lines) | `npm test` | node:test; embedding model load (cold ~60–120s/comment); battery files (`server/scripts/batteries/matcherBatteries.js`) |
| 2 | `server/test/safetyExtras.test.js` (R, 61) | same | gitSafety checkpoints, toolGate, commandRisk, typedCommand |
| 3 | `server/test/fuzzSafety.test.js` (R, 45) | same | fast-check property tests (bounded) |
| 4 | `scripts/checkWsMessageCases.ts` (R, 60) | same | WS case tables + CLI parity assertion |

Total: 4 suites / 4 files. **Not run** per audit rules. Characterization: matcher tests read as legitimate; safety tests use `os.tmpdir()` repos via execSync — safe-looking; not executed.

## 6. Reusable units → `src/engines/project-console/`

| File | Purpose | Verdict |
|---|---|---|
| `server/matcher.js` + `server/semanticMatcher*.js` + `intentVectorCache.js` + `nlpEngine.js` + `intentRegistry.js` + `consoleCommandDocs.js` | Full matching pipeline: semanticMatcher embedding-cosine (optional `@xenova/transformers`), nlpEngine nlp.js, intentRegistry dispatch | Core → `engines/project-console/matching/` |
| `server/aiGuardrails.js` | Write-path safety: `syntaxCheck` (TS parse), `validateToolCall` (simulate + journal pre-image), `withFileLock`, `restorePreImage` | Core → `engines/project-console/safety/` |
| `server/commandRisk.ts` | `isDestructiveCommand()` (git push/reset/rebase/checkout, `rm -rf`, `npm publish`, ...) | Core (shared via `core/safety` per Phase 8d plan) |
| `server/dangerousPatterns.ts` | `isCommandBlocked` — hard blocklist | Core → `core/safety` |
| `server/toolGate.ts` + `toolAllow.ts` + `executorSandbox.ts` | Gated tools + allowlisted executable gate | Core |
| `server/executor.js` + `executorConstants/*` | Command execution core (`shell: true` — risk point, mitigated upstream) | Adapt (add argv-safe spawn where possible — Phase 8d) |
| `server/gitSafety.js` | Checkpoints: `createCheckpoint`, `performUndo`, `pushCommandWithUpstream` | Core → `engines/project-console/safety/` |
| `server/conversationStore.js` | Session persistence (`listSessions`, `appendMessage`, `shareSession`, ...) | Copy-as-is → console conversation store |
| `server/ollama.js` + `aiModePrompts.js` + `promptRenderers.js` | Ollama client (spawn, `/api/tags`, `/api/show`, `/api/chat`) + cloud model list | Adapt → Soren optional AI layer (deferred, not Stage B) |
| `server/wsServer.js` + `server/wsHandlers/` (~45 files) | WebSocket protocol + handlers on `/stream` | Adapt → typed preload bridge (Phase 8b) |
| `server/routes/*.js` (~24 files) | REST endpoints (`/api/projects`, `/api/sessions`, `/api/calculate`, backups, tools...) | Adapt → typed IPC |
| `src/hooks/wsMessageCases.ts` | Client message table | Adapt (parity tests — see Stage B) |

## 7. Dangers

- **Shell injection risk**: `server/executor.js:162–167` uses `spawn(finalCommand, { shell: true, ... })`. Mitigations upstream: blocklist (`dangerousPatterns`), risk gate (`commandRisk`), `toolGate`, `executorSandbox`. Non-destructive spawns already use argv arrays.
- **Hardcoded paths** (docs/hints): `C:\Users\you\...` in `server/consoleCommandDocs.js:41,70`; `C:\Users\tobil\...` in `server/scripts/batteries/matcherBatteries.js:21,857–861` + `scripts/checkMatcherCoverage.js:31` (tests).
- **Secrets in repo**: none found (scan for token-like strings). Auth data in `data/users.json` is persistent (gitignored presumably — `start.bat` mentions "gitignored").
- **Data-dir note (known gotcha)**: `server/state.js` default `os.homedir()\Desktop\Projects` — cosmetic drift vs `C:\Users\tobil\...` used elsewhere.
- **Duplicated logic**: entry scripts (`bin/cli.js`, `start.bat`, `scripts/daemon.mjs`) share `server/portConfig.js` (intended). `server/wsHandlers/` has ~45 files — size flag for Phase 8a.

## 8. Web UI screens (React 19 + Vite, ~55 components + hooks; `src/`)

- Shell: `App.tsx`, `AppMainView.tsx`, `AppHeader/Footer`, `BentoGrid.tsx`, `ProjectTabs.tsx`.
- Tools grid: `CalculatorPanel`, `FileToolsPanel`, `NotesPanel`, `NotificationsPanel`, `RemindersPanel`, `PdfToolsPanel`, `SpreadsheetPanel`, `FolderExplorerPanel`, `DiagnosticsPanel`, `BackupPanel`, `RepoMapPanel`, `DocumentsPanel`, `ClipboardPanel`, `ToolHistoryPanel`.
- Chat: `ChatWorkspace.tsx` + `ChatHistoryOverlay.tsx` + `src/hooks/useConsole*.ts`, `wsCtx.ts`, `wsMessageCases.ts` (456 lines).
- Modals/overlays: `LoginScreen`, `FirstRunSetup`, `BootScreen`, `ConfirmCardsOverlay`, `Screensaver.tsx`, etc.

## 9. WS message types (summary)

Inbound (`/stream`, `server/wsHandlers/connectionRoutes.js` switch — R): `set_display_name`, `execute`, `confirm_response`, `cancel`, `abort_ai`, `stop_process`, `did_you_mean_pick`, `tool_call`, `execute_tool`, `approve_task`, `ai_toggle`, `ai_set_model`, `client_info`, `workspace_set`, `learning_review`, `learning_approve`, `memory_suggestion_respond`. Outgoing: `answer`, `start`, `end`, `output`, `suggestions`, `did_you_mean`, `clear_console`, `confirm_prompt`, `error_output`, `tool_start`, `tool_confirm_prompt`, `ai_status`, `ai_start`, `thinking`, `tool_result`, `workspace_updated`, `server_url`, `copy_to_clipboard`, `dashboard_update`, `processes_update`, `notification_fired`, plus streaming trio `stream_start/stream_token/stream_end` (per `src/hooks/wsMessageCases.ts` line ~417).

## Files read (evidence)

`package.json`, `start.bat`, `bin/cli.js` (486 lines R), `server/index.js` (R), `server/dataPath.js` (R), `server/state.js` (R), `server/portConfig.js` (R), `server/boot/portBind.js` (R), `server/wsServer.js` (R), `server/wsHandlers/connection.js|connectionRoutes.js|connectionExecute.js|connectionLifecycle.js` (R), `server/wsHandlers/builtinHelpers.js` (grep), `src/hooks/wsMessageCases.ts` (R), `src/App.tsx` (R), `src/components/AppMainView.tsx` (R), `server/ollama.js` (R), `server/matcher.js` (R), `server/aiGuardrails.js` (R), `server/commandRisk.ts` (R), `server/conversationStore.js` (R, 370 lines), `server/gitSafety.js` (R), `server/executor.js` (R), `server/test/matcher.test.js`, `server/test/safetyExtras.test.js`, `server/test/fuzzSafety.test.js`, `scripts/checkWsMessageCases.ts` (R), `console.config.json` (R), `console.tools.json` (R), `CLAUDE.md` (R).

**Grep scans:** `process.env.*` (server/), `resolveData\(...\)` (server/), `shell: true`, `.type` in wsHandlers, hardcoded `C:\\Users` paths.
**Node license scan:** `node_modules/<pkg>/package.json` (and dist-info METADATA where present).
**Report only** — nothing modified.

## 10. Phase 8 porting notes

- Target: `src/engines/project-console/` (engine first, adapters behind `ConsoleServiceAdapter`, utility process, typed IPC).
- Matcher batteries `server/scripts/batteries/matcherBatteries.js` are reusable as characterization tests (resolve parity in Phase 8).
- LPC tests ported to Vitest (`server/test/matcher.test.js`, `safetyExtras.test.js`, `fuzzSafety.test.js` → `src/engines/project-console/__tests__/`).
