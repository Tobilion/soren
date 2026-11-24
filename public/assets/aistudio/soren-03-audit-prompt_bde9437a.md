# SOREN — Prompt 3 of 3: PHASE AUDIT (reusable)

## How to use
Run this **at the end of every phase**, in the **same session/tool** that built the phase (AI Studio or OpenCode). Replace `{{PHASE}}` with the phase number. Paste everything between the lines. Do not let it add features; it may only **fix defects it finds** and report.

---------------- COPY FROM HERE ----------------

# AUDIT — Phase {{PHASE}} of Soren

You are now an adversarial reviewer of **your own work** for Phase {{PHASE}}. Your goal is to find what is wrong, fake, fragile or missing, not to defend what you built. You are not allowed to add new features or start the next phase. You MAY fix defects you find, one at a time, listing each fix.

## Rules
1. **Evidence over claims.** For every item, give proof: a command + its actual output summary, a file path + line range you actually opened now, or a manual step with the observed result. "Should work" or "I believe" counts as ❌.
2. If you cannot run something here, mark `NOT RUN` and state exactly what Tobi must run and what output means pass/fail.
3. Re-open files before judging them; do not rely on memory of what you wrote.
4. Never weaken, skip or delete a test to make it pass. Never edit the acceptance list.
5. Report problems you find even if they embarrass the earlier work.

## Step 1 — Inventory (no judgment yet)
List every file created/changed in this phase (use `git diff --stat <phase-start-tag>..HEAD` or list the tree). State line counts for the 5 largest. Flag files > 400 lines as split candidates.

## Step 2 — Re-run the phase's acceptance list
Copy the phase's **Accept** checklist from the original prompt verbatim. For each item: ✅ verified / ⚠️ partial / ❌ failed / NOT RUN, with evidence.

## Step 3 — Universal gates (all phases)
Run and report:
- [ ] Install from clean (`rm -rf node_modules && npm ci` or equivalent) succeeds.
- [ ] `tsc --noEmit` strict: 0 errors. `eslint`: 0 errors (warnings listed). Import-boundary rule present and passing (and prove it fails when you add a forbidden import, then remove it).
- [ ] Unit tests: total/passed/failed/skipped. List any skipped and why. Coverage of `logic/` folders if tooling exists.
- [ ] **Hardcoded values scan:** grep for `#[0-9a-fA-F]{3,8}`, `rgb(`, `hsl(`, `font-family`, `z-index:`, `px` literals in animation durations, and `ms` literals outside tokens/theme JSON. Show the command and results; every hit must be justified or fixed.
- [ ] **Forbidden APIs scan in UI:** `localStorage|sessionStorage|fetch\(|XMLHttpRequest|setInterval|Math.random|Date.now` used for data inside `src/modules`, `src/tools`, `src/shell` (outside services/core). Each hit justified or fixed.
- [ ] **Vendored components:** `src/vendor/*` are byte-identical to the originals except the single logged export line (show `diff`/hash). No more than 4 `GlassFolder` mounted and no more than 1 WebGL canvas alive at a time (show how you counted). `GlassReveal21st` always has `loop={false}` except where documented. `cn` util exists and the app builds with TypeScript ≥ 5.7.
- [ ] **Runtime errors:** open the app, exercise every feature of the phase, report console errors/warnings (none allowed; list exceptions).
- [ ] All 3 themes × (Cream/Graphite/Midnight) work on every screen of the phase; screenshot or describe observed text-contrast issues.
- [ ] Animation: Full/Reduced/Off each behave; OS reduced-motion honored; list any animated property that is not `transform`/`opacity`.
- [ ] Every App/Tool in scope has empty/loading/error/populated states reachable via Mock controls (Stage A) or real fault injection (Stage B); open each and confirm.
- [ ] Minimize/suspend: confirm no timers/polling/subscriptions/animations run while suspended (show how you checked).
- [ ] Keyboard-only path for the phase's main flows; visible focus rings; no focus traps (except modals) and focus restored after modals.
- [ ] Docs match code for this phase (list each doc claim you spot-checked).

## Step 4 — Hallucination & fakery hunt
- **Invented things:** for every import, confirm the module exists in `package.json`/`node_modules` and the named export exists. For every IPC channel, service method and manifest field referenced, confirm a definition exists. List any dangling references.
- **Fake functionality:** find any UI control that does nothing, any "TODO"/"placeholder"/"lorem"/hardcoded sample data in a shipped path, any function that returns constant data where a real computation was promised. In Stage A, mock behavior is allowed **only** inside `*.mock.ts` and must be listed in `MOCK_DATA.md`; anything fake outside mocks is a defect.
- **Silent failure:** find `catch {}` / swallowed errors / `as any` / `@ts-ignore` / non-null `!` on external data. Each must be justified or fixed.
- **Race & edge probes (try to break it):** rapid double-clicks; closing a window mid-operation; resizing the browser to 400px width and to ultra-wide; 10k-item lists; empty strings, emoji, RTL text, very long words; clock changes; storage full; duplicate names; paste of huge text. Report what happened for each probe.
- **Security (Stage B or any phase touching IPC/FS/process):** list every IPC channel with its schema and permission; attempt: path traversal (`..\`, UNC, junction), oversized payloads, wrong types, calling a channel the App didn't declare; shell metacharacters in any command argument; confirm secrets never appear in logs/IPC (grep logs for fake secrets you planted).

## Step 5 — Phase-specific deep checks
Run only the block for Phase {{PHASE}}:

**P1 Desk:** splash ≤ ~2.2 s, skippable, skipped when Animation Off/Glass Off, WebGL2-unavailable fallback (simulate by forcing `getContext('webgl2')` to return null); theme `--bg` passed correctly in all three themes (no visible backdrop seam); Settings → About replay works; WebGL context released after splash; drag a window beyond every edge and at 6 simultaneous windows; rapid min/restore ×20 (z-order & leak check); corrupt saved layout (edit storage by hand) → safe fallback; theme export/import round-trip; contrast table for 3 themes × 6 accents (print ratios); splash skippable and skipped in Off mode.
**P2 Brain:** search timing on ≥ 300 docs (print ms for 10 queries); Scene with a missing App; shortcut conflict (same combo twice, reserved combo); workspace restore with an App no longer registered; Do-not-disturb suppression; palette focus return.
**P3 Daily:** Folders overview shows ≤ 4 folders, no layout thrash when hovering, Animation Off kills folder transitions; reminder-time table test (past, now, midnight rollover, month-end repeat, leap day, snooze chain, missed batch); rename note with 50 inbound links; link to deleted note; markdown XSS attempt (`<img onerror>`, `javascript:` links) is sanitized; autosave failure handling; unsaved-close prompt.
**P4 Study/Toolbox:** print the SM-2 case table with expected vs actual; EF floor; leech threshold; CSV import with malformed rows/quotes/UTF-8 BOM/CRLF; calculator edge cases (`0.1+0.2`, `1/0`, huge exponents, unary minus, locale decimal) and proof there is no `eval`/`Function`; regex tester with `(a+)+$` on a long string; Pomodoro across reload and sleep gap.
**P5H Home (if built):** no `http` URLs in Home; four-state cards; autoplay stops when minimized; Reduced vs Off differ; **P5 Network/Console:** break-network flow; failed test vs outage separation; unit boundaries; matcher table (≥ 40 phrases) results; each risk level's UI reached; prove `blocked` can't execute (test + code path); redaction false-positive/negative tests; stub-swap proof (UI unchanged when service swapped).
**P6 Wrap:** renderer isolation (`require`/`process` undefined, navigation blocked, CSP header present); network-on-launch check; kill-during-write crash test; migration test with backup; native notification observed; second-instance behavior; installer without admin + uninstall; list all IPC channels.
**P7 Network:** ping parser against 8+ sample outputs; no-admin proof; suspend/resume gap; captive portal/VPN/blocked ICMP behavior; no orphan processes after quit; outage hysteresis test.
**P8 Console:** deterministic-before-AI test; obfuscated dangerous commands (`rm  -rf`, mixed case, `&&`, env expansion, PowerShell aliases); `cwd` escape tests; no listening ports; checkpoint + restore on a throwaway repo; ported legacy test pass/fail counts; children killed on quit.
**P9 Flashcards:** source DB hash before/after; counts & review totals; idempotent re-import; SM-2 parity results on ≥ 200 inputs with every divergence listed; grep proving a single SM-2 implementation; 10k-card start time.
**P10 Power tools:** scanner true/false-positive table on test repo + planted keys; masked-output proof; port-kill protections and PID-reuse re-check; log watcher rotation/truncation/huge file; pattern tests; permissions enforcement.
**P11 Map/Editor:** fixture project with known cycles/unresolved imports vs output; 1,000-file timing & memory; invalid/malicious layout JSON; undo/redo depth; unreachable-window prevention.
**P12 Ship:** keyboard-only 10-task run; adaptive glass trigger/recover; backup→wipe→restore hash equality; CI run link/log; docs-vs-code discrepancy list; perf numbers (cold start, idle RAM/CPU).

## Step 6 — Fix pass (defects only)
For each ❌/⚠️: root cause → minimal fix → re-run the exact check that failed → show new result. If a fix would exceed the phase scope or needs a decision from Tobi, do **not** fix; log it under "Needs decision".

## Step 7 — Report (exact format)
1. **Verdict:** `PASS` (all Accept ✅ and all universal gates ✅/justified) or `FAIL` or `PASS WITH NOTED RISKS`.
2. **Scorecard table:** item | status | evidence (one line).
3. **Defects found** (severity: blocker/major/minor) and which were fixed.
4. **NOT RUN list** with exact commands/steps for Tobi to run manually.
5. **Faked/mocked inventory:** every place behavior is simulated, and what replaces it later.
6. **Debt & deferred items** appended to `docs/DECISIONS.md` (confirm you appended).
7. **Ready for next phase?** yes/no + the single most likely way the next phase will break because of something in this one.
8. **Study guide:** the 3 files Tobi should read to understand this phase, and 3 questions he should be able to answer after reading them.

Then STOP. Do not start the next phase.

---------------- COPY TO HERE ----------------

## Optional quick audit (when you're low on tokens)
Paste: "Run Audit Step 2 (acceptance list with evidence), Step 3 gates for `tsc`, `eslint`, tests, hardcoded-values scan, and Step 4 'Fake functionality' only. Report in the Step 7 format, shortened. Fix only blockers."

## When the auditor says FAIL
1. Don't start the next phase.
2. Paste the **Defects found** section back and say: "Fix only these defects, then re-run Audit Steps 2, 3 and the failing items. Stop."
3. If it fails the same item twice, bring the evidence to a fresh Claude chat for a second opinion rather than looping.
