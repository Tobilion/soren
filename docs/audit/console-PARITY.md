# Local Project Console — PARITY MATRIX (Soren Stage B, Phase 8)

Method: every row filled. Status ∈ `ported` / `adapted` / `redesigned` / `dropped-with-approval`.
Reusable units + verdicts: `docs/audit/project-console.md`.

## 1. Natural-language command patterns & aliases

Calibrated live (2026-08-04/18) from `server/scripts/batteries/matcherBatteries.js` + `server/test/matcher.test.js`. Format: `Trigger phrase(s) → intent/action [→ params]`.

### 1.1 Command entries (config-driven, highest priority in matching)
| Project | Triggers → action |
|---|---|
| (NetPulse) | `start flask server` / `run locally` / `start netpulse` → `python main.py serve` |
| | `run one measurement` / `run a single measurement` / `run once` / `run one cycle` → `python main.py once` |
| | `export data` / `export to csv` / `export the data` → `python main.py export` |
| | `seed demo data` / `load demo data` / `demo mode` / `fill with fake data` → `python main.py demo` |
| | `watch network` / `track network speed` / `monitor network` / `watch network at interval` / `run network speed test on a loop` / `keep checking the network` / `measure network` / `check network` → `python main.py watch --interval {interval}` |
| | `run tests` / `test project` → `python -m pytest` |
| | `what is the app` / `describe project` → answer card |

### 1.2 Builtin intents (dispatch via `BUILTIN_INTENTS`, ADR 0001)
| Phrase cluster → intent | Notes |
|---|---|
| `run the site` / `run the server` / `run this project` / `run your idea` → `run_project` | execute in project |
| `run the numbers` → `project.knowledge.commands` | |
| `run the calculation` → `system.chit_chat.calculate` | safe-calc builtin |
| `how do I run this` → `project.knowledge.how_to_run` | |
| `run the tests` / `run pytest` / `run the test suite` → `run_tests` | |
| `check git status` → `system.chit_chat.git_status` (+ `how_do_i` close second) | |
| `help` → `system.chit_chat.help` | |
| `overview` → `project.knowledge.overview` | |
| `what is the link` → `project.context.dev_server_status` (+ `project.action.open_site`) | |
| `where is main.py` / `find the config file` → `file_find` | |
| `how do i export this chat` / `how do i schedule a command` etc. → `system.chit_chat.how_do_i` | 6 clusters |
| `git fetch` → `git_fetch`; `am I behind origin` → `git_ahead_behind`; `list tags` → `git_tag` | |
| `make a checkpoint` → `project.workflow.checkpoint` | |
| `what changed recently` → `system.chit_chat.git_status` | |
| `turn on ai mode` / `ask the ai` → `system.chit_chat.needs_ai_mode` | |
| `list stashes` / `show the stash` → `git_stash_list` | |

### 1.3 Triggers = prompts (interactive questions, not auto-executed)
Pending in original; Soren keeps the concept via `run` confirmations + `params` in `console.config.json`.

## 2. Project discovery & config

| Capability | Original behavior | Soren home | Status |
|---|---|---|---|
| Project discovery | `server/boot/projectDiscovery.js` (R), default root `os.homedir()\Desktop\Projects` (`server/state.js`) | Ported (§server/boot) | ported |
| Project config | `console.config.json` + `console.tools.json` per project (examples in survey); entries → triggers/actions/params/risky | Ported (`configInitializer.js`, `consoleCommandDocs.js`) | ported |
| Project attributes | id/name/path, docs (CLAUDE.md), entry points, codebaseIndex, memory | Ported (`projectMemory.js`, `codebaseIndexer.js`) | ported |
| Active project | `state.currentScanDirectory`, tabs (`tabWorkspaces`) | Ported (`wsHandlers` + `state.js`) | ported |
| Display name | WS `set_display_name` (auth-user aware since 2026-09-09) | Ported | ported |

## 3. How the original Chat works (conversational behavior — port to Soren Chat)

**Turn structure (AI mode):**
1. Client sends WS `execute` with raw input.
2. Trigger-mode first: `matchInput()` pipeline → builtin/config entry. If a match → `handleBuiltinIntent`/`handleExecute` → answer card + stream + done. If no match → AI fallback (if enabled): `handleAIQuery`.
3. AI turn: `ai_start` ("Thinking... (model)") → `stream_start` → streamed `answer`/`output` tokens → `stream_end` → final `answer` → `end`.
4. Tool loop inside AI turn: model emits `<tool_call>{json}</tool_call>` → server `runToolCall` (with gates) → `tool_start`/`tool_confirm_prompt` → `tool_result` → next stream. A-14: reason mode raises `num_predict`.
5. Cancel: WS `cancel` → abort in-flight fetch + kill turn's processes; `end` sent by abort branch.

**Context window sent to Ollama (`ollamaContext.js`, `aiQueryContext.js`):**
- Static prefix (byte-identical across turns, KV-cache friendly):
  - System prompt = `buildSystemPrompt(project, mode, workspaceProjects, targetSlice)`: MODE_INSTRUCTIONS[mode] + natural voice prompt + tool defs (`BUILTIN_TOOL_DEFS` + plugin tools from `console.tools.json`) + project context (README/CLAUDE.md) + codebase index (or targeted file slice) + cross-session memory + tool rules.
  - Caps (per PROJECT-CONSOLE-MASTER-EXECUTION-PROMPT: A-2): 6000-char project doc + 6000-char repo map + 4000-char memory + 16k history.
- Dynamic suffix: last **10 session messages** (`getSession(currentSessionId)` — `.messages.slice(-10)`, role `bot→assistant`, `user`) + enriched user input (`contextInjector` adds "Relevant project context").
- History trimming: `pruneHistory` (contextPruner) — HISTORY_MAX_CHARS 16000, MIDDLE_SUMMARY_CHARS 1200, LAST_TURNS_KEPT 3 (last 3 turns verbatim; middle compressed to bullets).
- Model default: `qwen2.5-coder:7b` (aiQueryContext.js:64); host default `http://localhost:11434` (`ollama.js:6`); NUM_CTX default 16384 via `OLLAMA_NUM_CTX` or tuningStore.

**Chat storage (original):** `<project>/.console/sessions/<id>.json` (meta) + `<id>.ndjson` (message log); `data/conversations/index.json` fast lookup (`conversationStore.js` — read). New format kept in Soren (same layout preferred; superset allowed).

**Chat UI parity (Soren Chat button + share features):** copy, new conversation, clear history (`clear_console`), pinned history (`togglePinHistory`), "Open in Console" buttons, streaming output, risk cards inline.

## 4. Safety layers & order (ADR 0002 — fixed order, each later layer can only add restriction)

1. Hard blocklist — `server/dangerousPatterns.js` (`isCommandBlocked`)
2. Command-risk classifier — `server/commandRisk.js` (`isDestructiveCommand`)
3. Confirm gates — `server/toolGate.js` + `connectionConfirm.js` (`ALWAYS_CONFIRM_TOOLS`, `GATED_TOOLS`, `CUSTOM_RISKY_TOOLS`); model cannot self-approve
4. Git checkpoints — `server/gitSafety.js` (`createCheckpoint` — `git add -A` + commit `console-checkpoint: before "<trigger>"` via `-F` tempfile, per-project mutex; non-git repos return `success:false` + message)
5. Sandboxing — `server/executorSandbox.js` + `toolSandbox.js` (after approval)
6. SSRF guards — `server/urlSafety.js` (reject private/loopback)

## 5. Checkpoint behavior (`server/gitSafety.js`, `project.workflow.checkpoint`)

- Trigger: confirmed mutations run after checkpoint commit.
- Format: `console-checkpoint: before "<trigger>"` via `git commit -F <tmpfile>`; trigger text out-of-band (no shell parsing).
- Concurrency: per-project mutex (`checkpointMutexes`, lowercased on win32).
- Not-a-git-repo: `{ success: false, message: 'Project is not a git repository. Skipping git checkpoint.' }`.
- Enforced in: `runProject` (executorDevServer), npm install, deploy/push confirms.

## 6. CLI entry points & flags (`bin/cli.js` R, subcommands)

- `init`, `launcher`, `cli`, `doctor` (+`--fix`, `--json`), `auth reset-password`
- `start.bat` menu (W = Web UI, C = CLI Chat, Q = Quit)
- Server binds 3000–3019 (`server/portConfig.js`, `boot/portBind.js`)

## 7. Web UI screens (Soren reskin — keep behavior)

| Screen | What it does (original) |
|---|---|
| Dashboard | project list, chat, answer cards, status, docs links |
| CommandReference (console docs) | browsable command catalog (`consoleCommandDocs.js`) |
| ToolsPanel + panels | commandDeck, dashboard, fileTools, folderExplorer, notifications, pdfTools, profile, reminders, spreadsheet, terminal, ui (all `src/components/*`) |
| Terminal / ProcessDock | live process tree, output, search overlay |
| ChatWorkspace (+ChatHistoryOverlay, copy, pin) | AI-mode chat |
| Overlays | LoginScreen, FirstRunSetup, BootScreen, UserProfileModal, ConfirmCardsOverlay, TerminalConfirmCards, TourOverlay, Screensaver, WelcomeScreen |

## 8. WS message types (inbound: `server/wsHandlers/connectionRoutes.js` — R; outgoing: `wsReply.js` + handlers)

Inbound: `set_display_name`, `execute`, `confirm_response`, `cancel`, `abort_ai`, `stop_process`, `did_you_mean_pick`, `tool_call`, `execute_tool`, `approve_task`, `ai_toggle`, `ai_set_model`, `client_info`, `workspace_set`, `learning_review`, `learning_approve`, `memory_suggestion_respond`.
Outgoing: `display_name_set`, `answer` (+`toast`, `openPanel` opts), `end`, `output`, `suggestions`, `did_you_mean`, `clear_console`, `confirm_prompt`, `error_output`, `tool_start`, `tool_confirm_prompt`, `ai_status`, `ai_start`, `thinking`, `tool_result`, `workspace_updated`, `server_url`, `copy_to_clipboard`, `dashboard_update`, `processes_update`, `notification_fired`, + streaming trio (`stream_start`, `stream_token`, `stream_end` — see `src/hooks/wsMessageCases.ts`).

## 9. Stored files & formats

- `data/` (via `server/dataPath.js`): backups/, conversations/, telemetry/, users/, workspace-exports/, auto-start.json, clipboard-history.json, dev-urls.json, learned-intents.json, notifications.json, schedules.json, tuning.json, users.json, .cache/
- `<project>/.console/`: sessions/<id>.{json,ndjson}, prompts/
- `console.config.json` — trigger/action/params registry (see §1.1).

## 10. Error messages (original vocabulary — port 1:1)

From `server/executor.js`, `aiQuery.js:29/44`, `commandRisk.ts`, `connectionRoutes.js` — e.g. `Ollama is not running. Open Ollama from your system tray (or start it), then try again.`, confirm card texts, `isCommandBlocked` reasons (disk wipe, etc.).

## 11. Phase 8 porting notes

- 8a: copy `server/` (JS, 336 files) + 7 `.ts` files to `src/engines/project-console/`; drop Express/WebSocket/CLI glue; keep behavior.
- LPC tests: `server/test/matcher.test.js`, `safetyExtras.test.js`, `fuzzSafety.test.js` → Vitest in Phase 8a.
- 8b Chat button: Ctrl+Shift+Space (default), TopBar + Dock, shares conversation store.
- Data continuity (8e): import from LPC's `data/` + `<project>/.console/sessions/`.

## 12. Phase 8a notes

Engine port is the riskiest step (child_process → spawn in utility process). Order: 8a engine port + tests green → 8b chat button → 8c Console App.
