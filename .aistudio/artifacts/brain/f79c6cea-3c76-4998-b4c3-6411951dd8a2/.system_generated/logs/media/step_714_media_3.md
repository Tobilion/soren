# SOREN — Prompt 1 of 3: Google AI Studio (Stage A, Phases 1–5)

## How to use this file
1. Open a new AI Studio **Build** project. Paste **PART 0 (Master Brief)** into the *System instructions* field if available; otherwise paste it as the first message and say "Acknowledge in 5 lines. Do not build yet."
2. Attach the reference images named in each phase (they are in the `Reference image map`).
3. Paste **one phase prompt at a time**. Do not start the next phase until the *Accept* list is fully ticked and you have run **Prompt 3 (Audit)** on it.
4. After each phase: download the ZIP or push to GitHub as a checkpoint (`phase-1-done`, etc.). Never rely on AI Studio history as your backup.
5. Free-tier limits are unpublished. Phase 1 is the biggest prompt on purpose. Save small tweaks for after it.

---

# PART 0 — MASTER BRIEF (paste first, keep for the whole project)

You are building **Soren**: a desktop-style personal assistant and toolbox that runs as ONE app containing many "Apps" (big: Console, Network, Notes, Reminders, Flashcards, Settings) and "Tools" (small: calculator, unit converter, JSON/Base64/regex, Pomodoro, color picker). It looks like separate floating windows, but it is one application window. Offline-first, no AI required (an optional local Ollama layer comes much later and is NOT part of this stage).

## Who and why
The owner is Tobi, a CS student. He wants every App to feel like a standalone product built only for that purpose, not an afterthought. He wants to study the code later, so the code must be readable, typed, commented where the *why* is non-obvious, and logic must be separate from UI.

## Two-stage plan (so you know what this prototype is for)
- **Stage A (you, now):** a browser prototype with realistic MOCK data. Phases 1–5.
- **Stage B (later, another tool):** the code is moved to a Windows Electron app and the mock services are swapped for real ones (real ping, real shell commands, SQLite, native notifications). **This only works if you obey the service-interface rule below.** Everything you build must survive that swap without UI changes.

## Stack (fixed; do not substitute)
React 18 + TypeScript (strict) + Vite + Tailwind driven by CSS variables + Motion (framer-motion successor, package `motion`) for animation + Radix UI primitives styled by our tokens + Zod for schemas + Vitest for tests + zustand for state + `date-fns`. Fonts via `@fontsource` packages (Inter, Fraunces, JetBrains Mono), **bundled, never loaded from Google Fonts or any CDN**. No remote images, videos or scripts at runtime. No backend. If a package is unavailable in this environment, say so and propose an alternative; do not silently swap.

## Folder layout (create exactly)
```
src/
  contract/    types + zod schemas: AppDefinition, ToolDefinition, Command, SceneAction, ReminderAction, LayoutConfig, ThemeFile, service interfaces
  shell/       WindowManager, Window, Dock, TopBar, Workspace switcher, CommandPalette, NotificationCenter, Splash, theme engine, layout store
  ui/          design-system components + tokens.css + motion presets
  core/        storage (behind an interface), event bus, scheduler, search index, shortcuts, safety (types only in Stage A), paths stub
  services/    index.ts (provider) + one folder per service with: <name>.types.ts (the interface), <name>.mock.ts (the mock)
  modules/     one folder per App: manifest.ts, Window.tsx, Widget.tsx (optional), logic/ (pure functions), __tests__/
  tools/       one folder per Tool: manifest.ts, Tool.tsx, logic/ (pure), __tests__/
docs/          ARCHITECTURE.md, MODULE_CONTRACT.md, TOKENS.md, AGENTS.md, MOCK_DATA.md, DECISIONS.md, CHANGELOG.md
```

## HARD RULES (violating any of these is a failed phase)
1. **Service-interface rule.** UI components never call `localStorage`, `fetch`, `setInterval` for data, `Math.random` for data, or any browser API for system data directly. They call a typed service from `src/services`. Stage A provides `*.mock.ts`; Stage B will provide real implementations of the SAME interface. Every service method returns Promises or subscribable streams and can fail (`Result<T, ServiceError>`), because real services are slow and fail.
2. **Mock data must include failures.** Every mock must be able to produce: slow responses (500–3000 ms), empty results, partial data, timeouts, permission-denied, and malformed data. Each mock has a visible dev switch (a "Mock controls" panel in Settings → Developer) to force these. A prototype that only shows happy paths is a failed prototype.
3. **No hardcoded colors, sizes, radii, durations, z-indexes or font names inside components.** Only token variables (`var(--...)`) or Tailwind classes mapped to tokens. A grep for `#[0-9a-fA-F]{3,8}` or `rgb(` in `src/modules`, `src/tools`, `src/shell` must return nothing. Raw values live ONLY in `src/ui/tokens.css` and theme JSON. **One exemption:** the two vendored third-party files in `src/vendor/` (see Appendix B) are excluded from this grep and must stay unmodified; Soren wraps them instead.
4. **Everything customizable is data.** Windows, panels and widgets are rendered from a `LayoutConfig` (JSON) and a widget registry, never from hardcoded JSX positions. Themes are JSON. Shortcuts are data. Scenes are data. Workspaces are data. This is what lets a free-form layout editor be added later without rewrites.
5. **Modules never import each other.** Cross-module communication uses the shell event bus and registered commands only. Add an ESLint rule (`no-restricted-imports` patterns) that fails on `src/modules/*` ↔ `src/modules/*` and `src/tools/*` ↔ `src/modules/*` imports.
6. **Every App and Tool ships four states:** empty, loading (skeleton), error (with retry + details), and populated. Plus an offline/degraded state where relevant.
7. **A minimized or hidden window suspends itself.** Lifecycle: `onActivate`, `onSuspend`, `onResume`, `onDispose`. Suspended = no timers, no polling, no animation, no subscriptions.
8. **Animate only `transform` and `opacity`.** Never animate width/height/top/left/box-shadow/filter blur values. Only ONE blur-heavy surface may animate at a time. Respect `prefers-reduced-motion` and the in-app Animation setting (Full / Reduced / Off).
9. **Glass ladder:** Tier 0 solid surfaces; Tier 1 frosted (backdrop-filter blur + tint that guarantees 4.5:1 text contrast); Tier 2 refraction (SVG filter in backdrop-filter, Chromium only) allowed ONLY on the dock, command palette and splash logo, and only when the user picks "Liquid". Provide a "Reduce transparency" setting. Glass must never reduce readability. The vendored `GlassFolder` (frosted `backdrop-filter` per folder) and `GlassReveal21st` (WebGL2) obey the same budget: at most 4 folders in view at once, at most ONE live WebGL context at a time.
10. **Accessibility baseline:** every control keyboard-reachable, visible focus ring from `--accent`, ARIA roles for windows/dialogs/menus (use Radix), text contrast ≥ 4.5:1 in ALL themes, hit targets ≥ 32px.
11. **Do not copy Apple branding.** The reference images look like macOS. Keep the *feel* (floating rounded windows, dock, soft shadows) but: no Apple logo, no macOS menu bar, no San Francisco font. Window controls are Soren's own: three small round controls whose colors come from tokens (`--win-close`, `--win-min`, `--win-max`), with distinct icons on hover.
12. **Honesty protocol.** Never claim a test passed unless you actually ran it and saw it pass. If you cannot run something in this environment, write "NOT RUN" and why. Never invent an API, package export or file you have not created. If a requirement is ambiguous, state your assumption in one line in `docs/DECISIONS.md` and continue; do not ask more than 3 questions per phase.
13. **Scope guard.** Build ONLY what the current phase lists. If you are tempted to add something from a later phase, don't; add it to `docs/DECISIONS.md` under "Deferred" instead.
14. **No placeholder lorem ipsum, no "TODO: implement" in shipped paths.** Placeholder *data* is fine if realistic (Nigerian student context is a good default: course names, NGN data bundles, Lagos latency numbers).

## Core contracts (create these in `src/contract/` in Phase 1; keep the shapes)
```ts
type Permission = 'storage' | 'notifications' | 'process.spawn' | 'fs.read' | 'fs.write' | 'network.probe' | 'clipboard';

interface AppDefinition {
  id: string;                         // 'network'
  manifest: { name: string; icon: IconId; version: string; accentHue: number;
              minSize: Size; defaultSize: Size; permissions: Permission[];
              identity: { signatureWidget?: string; headerStyle: 'plain'|'serif'|'tabs'; surface: 'default'|'paper'|'terminal' } };
  settingsSchema?: ZodTypeAny;        // shell renders this in Settings automatically
  commands?: Command[];               // appear in Ctrl+K
  sceneActions?: SceneActionDef[];    // what Scenes may call
  reminderActions?: ActionDef[];      // what a Reminder may trigger
  Window: React.ComponentType<WindowProps>;
  Widget?: React.ComponentType<WidgetProps>;
  lifecycle: { onActivate(ctx): void; onSuspend(): void; onResume(): void; onDispose(): void };
}
interface ToolDefinition { id: string; manifest: { name: string; icon: IconId; keywords: string[] }; Tool: React.ComponentType<ToolProps>; commands?: Command[]; }

type Result<T, E = ServiceError> = { ok: true; value: T } | { ok: false; error: E };
interface ServiceError { code: 'TIMEOUT'|'DENIED'|'NOT_FOUND'|'INVALID'|'OFFLINE'|'UNKNOWN'; message: string; retryable: boolean }
```
Window state is plain JSON: `{ id, appId, x, y, w, h, z, mode: 'normal'|'compact'|'fullscreen'|'snapped-left'|'snapped-right'|..., minimized, workspaceId }`.

## Design tokens (names are fixed; values are starting points)
Three layers: **primitives** (raw palette) → **semantic** (`--bg --surface --surface-2 --border --text --text-muted --heading --accent --accent-contrast --ok --warn --danger --focus`) → **component** (`--win-radius --dock-bg --btn-radius ...`). Also tokens for `--radius-{sm,md,lg,xl,pill}` (8/12/16/24/999), `--space-*` on a 4px grid, `--dur-{fast,base,slow,hero}` (120/200/320/520ms), `--ease-{out,spring}`, `--font-{ui,serif,mono}`, `--density`, `--glass-{blur,tint,edge}`, `--shadow-{sm,md,lg}`, z-index scale.

| Theme | bg | surface | text | notes |
|---|---|---|---|---|
| Cream (light) | #F4EFE6 | #FBF8F2 | #1C1A17 | warm paper; heading color a deep warm brown |
| Graphite (matte dark) | #0E0E10 | #17171A | #F2F1EE | heading color a warm peach/cream (see images 02, 03, 07) |
| Midnight (blue) | #0A1224 | #101B33 | #E8EEFB | cool; heading soft ice-blue |

Accent packs (one active at a time): ember #E8572A, lime #B8E64A, violet #8B7CF6, rose, teal, gold. Choose rose/teal/gold values yourself and verify contrast of `--accent-contrast` on each. Console surface is ALWAYS dark + mono regardless of theme. Notes feels like warm paper. Themes can be exported/imported as JSON; the Settings editor shows a live contrast checker (WCAG ratio) for text/surface and accent/surface.

Typography: Inter (UI, tabular numerals for metrics), Fraunces (serif; ONLY big numerals, headings, empty states), JetBrains Mono (console, logs, code).

## Motion language
Windows grow from their dock icon (transform-origin = icon center) and minimize back into it; lists stagger in (max 8 items staggered, 30ms apart); numbers count up (rAF, 520ms); loading uses skeleton shimmer (transform-based); hover = ease-out 120ms. Spring for open/close, snap, and card flip.

## Output protocol (every phase, every time)
End every phase response with exactly these sections:
1. **What I built** (files created/changed, grouped)
2. **How to run/demo it** (numbered, click-by-click)
3. **Acceptance checklist** (copy the phase's list; mark each ✅ verified / ⚠️ partially / ❌ not done, with one line of evidence each; "NOT RUN" where you could not execute)
4. **Known gaps & assumptions**
5. **Study notes** (3 bullets: which files hold the core logic worth reading later)
Then STOP. Do not start the next phase.

Reply to this master brief with "READY" and a 5-line summary of the hard rules you will enforce. Do not write code yet.

---

# REFERENCE IMAGE MAP (attach by phase)
These are AI-generated mood/layout references; their text is partly garbled (e.g. "henldown", "twest") — **ignore text errors, copy layout, spacing, hierarchy and mood.** Do not copy the Apple logo, macOS menu bar or traffic-light colors.

| File | Use in phase | What to take from it |
|---|---|---|
| 01-Desktop-Cream | 1 | Warm paper wallpaper with subtle gradient; large Notes window with serif title + mono body; smaller Reminders and Network windows overlapping with long soft shadows; top bar: wordmark left, clock + green latency dot + bell count right; floating dock with a highlighted active icon; ember accent used sparingly (one dot, one number). |
| 02-Desktop-Graphite | 1 | Matte-black base with soft teal/amber blurred blobs so frosted windows visibly blur what's behind; lime accent for active states and sparkline; peach/cream serif headings and big numerals; dock as a glass pill with inner highlight; window rows like Inbox/Ideas/Journal sidebar. |
| 09-Settings-and-theme-editor | 1 | Three-column Settings: left nav, middle live miniature preview, right controls (theme cards, accent swatches with check, Glass segmented Off/Frosted/Liquid, Radius & Density sliders, Animation segmented Full/Reduced/Off, contrast badge). |
| 08-Command-palette | 2 | Centered palette over heavily blurred+dimmed desktop; search with accent caret; grouped results (Apps, Scenes, Notes, Cards, Reminders) with serif group labels; first row highlighted; key-hint footer. |
| 05-Reminders-App | 3 | Left list grouped Today/Tomorrow/Later with round checkboxes and right-aligned times; completed row struck through; right "New reminder" form (title, date-time, Repeat dropdown, accent "Open project: Oja" action field with external-link icon, System notification toggle, primary Create + secondary Cancel); small toast top-right with an action link. |
| 06-Notes-App | 3 | Three panes + right backlinks: folders, note list with search, editor with serif title and serif H2, accent-colored list item and keyword highlights, code block on a slightly darker paper tile, "Linked from (n)" with tag chips and backlink cards. |
| 07-Flashcards-App | 4 | Dark window; stacked tilted cards with serif question; four rating pills each with next interval (Again <1m / Hard 2d / Good 4d / Easy 9d), "Good" filled in accent; right column: progress bar 12/40, streak tile with big serif number, activity heatmap. |
| 10-States-sheet | 4–5 | Three states of the same window: empty (serif heading, line-art dial, primary CTA), error (red-tinted card with Retry/Details), loading (grey skeleton shapes with shimmer). Use as the pattern for EVERY App's states. |
| 03-Network-App | 5 | Tabs (Measure, Trends, Outages, Log, Settings); big tick-mark dial with needle and serif numerals; three stat tiles (Upload, Latency, Loss) in peach serif; right column Health ring, plan-progress bar, category dots (Gaming, Streaming); bottom latency sparkline with gradient fill, 30-day uptime heatmap, outage timeline with red ticks. |
| 04-Console-App | 5 | Dark mono surface; History sidebar; result cards with command, project, Risk badge (green Low / amber High), Run/Explain buttons; amber-tinted confirmation card "A checkpoint will be created first" with Cancel / Checkpoint & run; bottom input with caret; status "Offline · deterministic mode". |

---

# PHASE 1 — THE DESK (attach 01, 02, 09)

**Goal:** the shell. After this phase, adding an App is "write a manifest + a Window component", nothing else.

**Build:**
1. Project scaffold per the folder layout, ESLint (with the import-boundary rule), Prettier, Vitest, strict TS, path alias `@/`.
2. `src/contract/*` exactly as in the Master Brief, with Zod schemas for `LayoutConfig`, `ThemeFile`, `WindowState`.
3. **Token system:** `tokens.css` with the three themes via `[data-theme]`, six accent packs via `[data-accent]`, glass levels via `[data-glass]`, density and radius via CSS variables set from settings. A `ThemeEngine` that applies a `ThemeFile` JSON and persists it through the `storage` service. Contrast utility (`wcagRatio(fg,bg)`) with unit tests.
4. **Splash (liquid-glass logo reveal):** use the vendored `GlassReveal21st`/`GlassIconReveal` from Appendix B, wrapped in `src/shell/Splash/LogoReveal.tsx`. Design a **Soren mark** (`src/shell/brand/soren-mark.svg.ts` exporting SVG markup): one solid filled shape, `currentColor` only, no gradients, no strokes thinner than ~8% of the mark width (the shader uses the shape's signed distance field; hairlines refract badly). Wrapper rules: `loop={false}`; read the active theme's `--bg` and `--accent` at mount and pass them as hex (`background`, `logoColor`, `plateColor`); `look="light"` for Cream, `look="dark"` for Graphite/Midnight; `tuning={{ present: 1.0, glide: 1.2 }}` so the whole reveal is ≈ 2 s (defaults take ≈ 3.5 s); full-viewport overlay with a solid background equal to `--bg` (the component paints its own opaque backdrop, so it cannot be glass over the wallpaper), fade out via opacity; any key/click skips; skip entirely when Animation = Off or Glass = Off. If WebGL2 is unavailable the component's own static-logo fallback shows; show it ≈ 600 ms then continue. The same component replays on click in **Settings → About** (that is the one place `loop` stays false and `onClick` replays). Never mount more than one at a time and unmount it when done so the WebGL context is released.
5. **Desk:** wallpaper layer (token color/gradient; image option reads from storage), `TopBar` (wordmark, clock, network pulse placeholder subscribed to a `network.pulse` mock stream, reminder count, quick-capture button that does nothing yet but is wired to an event), `Dock` (icons from registered Apps, running-indicator dot, hover magnify via transform only, tooltips).
6. **WindowManager:** drag, resize (8 handles), z-order (focus brings to front), snap to left/right halves and thirds with a preview ghost, minimize-to-dock animation, fullscreen-within-canvas, compact mode (small fixed layout, App renders its `Widget` if present), cascade placement for new windows, **clamp so a window can never be fully off-canvas** (title bar always reachable), restore on window resize of the browser, keyboard: `Alt+F4`-style close is NOT used; use `Ctrl+W` close, `Ctrl+M` minimize, `F11`-like `Ctrl+Enter` fullscreen.
7. **Persistence:** layout (all windows, modes, z, workspace) saved via storage service (mock = localStorage inside `storage.mock.ts` ONLY) debounced 300 ms; reload restores exactly. A corrupt/invalid saved layout must fall back to default with a toast, not crash (validate with Zod).
8. **Registry + loader:** `registerApp(def)` validates the manifest with Zod, rejects duplicates, and exposes apps to Dock/palette/settings. Register **placeholder Apps** (Notes, Reminders, Network, Console, Flashcards, Settings) whose Windows show a proper EmptyState for now. **Settings is real this phase** (Appearance page per image 09: theme cards, accent swatches, glass Off/Frosted, radius, density, animation, contrast badge, live miniature preview that re-renders from the same tokens). Layout/Windows/Shortcuts/Notifications/AI/Backup pages exist as nav items with "Coming in phase N" states, not blank.
9. **UI kit (minimum):** Button, IconButton, Input, Toggle, Segmented, Slider, Tabs, Tooltip, Dialog, Menu, Badge, Kbd, Skeleton, EmptyState, ErrorState, Toast (Radix-based, token-styled). Each has a tiny usage example in a dev-only `/gallery` route listing all states.
10. Mock controls panel (Settings → Developer): "slow storage", "fail next save", "corrupt layout".
11. Docs: ARCHITECTURE.md, MODULE_CONTRACT.md, TOKENS.md, AGENTS.md (rules for any future AI agent: the 14 hard rules, folder map, how to add an App), MOCK_DATA.md, DECISIONS.md.

**Not in this phase:** Liquid glass tier, real Apps' content, command palette, scenes, workspaces UI, reminders/notes logic, tools.

**Accept:**
- [ ] Windows cannot be lost off-canvas (test: drag a window far past every edge; title bar stays reachable).
- [ ] Stacking order correct after focusing, minimizing and restoring 6 windows.
- [ ] All 3 themes × 6 accents meet 4.5:1 for body text and for accent-on-surface (unit test enumerates them).
- [ ] Glass Off and Frosted both work; Frosted text stays ≥ 4.5:1 over the busiest wallpaper blob.
- [ ] 6 open windows drag smoothly (no layout-property animation; verify in code review and say so).
- [ ] Animation Full/Reduced/Off each visibly different; OS reduced-motion honored.
- [ ] Reload restores layout; corrupt saved layout falls back safely.
- [ ] `grep` for raw colors in modules/shell returns nothing; import-boundary lint passes.
- [ ] Adding a new placeholder App needs only a manifest + Window (demonstrate by adding one in the docs).

---

# PHASE 2 — THE BRAIN (attach 08)

**Goal:** the shell becomes navigable and automatable. Apps register commands and Scene actions instead of building navigation.

**Build:**
1. **Command palette (Ctrl+K):** per image 08. Grouped results (Apps, Scenes, Commands, Notes, Cards, Reminders, Tools), fuzzy match with highlighted characters, recent items, arrow/Enter/Tab/Esc, `>` prefix for commands only, `?` for help. Tier-2 glass allowed here only when Glass = Liquid.
2. **Search index:** `core/search` with an in-memory index over all registered providers (`SearchProvider` interface: `index(): AsyncIterable<SearchDoc>`). Mock providers for notes/cards/reminders using realistic mock data (≥ 300 docs total). Requirement: **< 100 ms** for queries on that corpus (measure with `performance.now`, show timing in the Developer panel).
3. **Command registry** (from `AppDefinition.commands`) and **event bus** (typed events: `window.open`, `reminder.fired`, `scene.run`, …).
4. **Scenes:** data model `{ id, name, icon, actions: SceneAction[] }`; actions: open App, open Tool, set theme, start timer (mock), run command, wait N s, show toast. Scenes UI inside Settings → Layout page (create, edit, reorder, delete, duplicate, run) plus palette entries. Seed "Study mode" (opens Flashcards + Notes, starts a 25-min timer, silences toasts) and "Dev mode".
5. **Workspaces:** save/restore named window layouts ("Study", "Dev"); switch with `Ctrl+1..9`; top-bar switcher. Workspace data = a `LayoutConfig` snapshot.
6. **Shortcut manager:** all shortcuts are data with defaults; rebinding UI with conflict detection (warn + refuse silent overwrite); reserved combos list; reset-to-default.
7. **Toasts + Notification Center:** toast queue with priorities, actions, auto-dismiss, hover-pause; notification center panel from the bell with unread count, mark-read, clear, "Do not disturb" (used by Study mode).
8. **Browser-notification demo:** a "Send test notification" button using the Notification API with permission-denied handled gracefully (UI state for denied/default/granted).
9. Mock controls: "slow search", "index failure for provider X".

**Not in this phase:** real data, Notes/Reminders logic, system (native) notifications, tools.

**Accept:**
- [ ] Search < 100 ms on the 300+ doc corpus (state measured numbers).
- [ ] "stu" → run "Study mode" from the palette → two windows open and a timer starts; Undo-free but safe if an app in the scene is missing (graceful toast, scene continues).
- [ ] Workspaces save/restore; invalid workspace data falls back safely.
- [ ] Rebinding detects conflicts and refuses duplicates; reserved keys blocked.
- [ ] Toasts stack, dedupe identical messages, respect Do-not-disturb; notification center persists across reload.
- [ ] Palette fully keyboard-operable; focus returns to the previous window on close.

---

# PHASE 3 — DAILY APPS (attach 05, 06)

**Goal:** Notes and Reminders that feel like finished products, backed by mock services with real-world behavior.

**Build:**
**Notes** (surface = warm paper; serif titles; per image 06)
- Folder tree (nested, create/rename/delete/move by drag), note list with search + sort, Markdown editor with live preview toggle (use a vetted MD library, sanitize output), `[[wikilinks]]` with autocomplete, backlinks panel ("Linked from (n)") that **updates on rename** (rewrite links atomically), `#tags` with tag chips and tag filter, pinned notes, word count, autosave (debounced, with "Saved/Saving/Failed" indicator), trash with restore (30-day mock), keyboard shortcuts (`Ctrl+N`, `Ctrl+B/I`, `Ctrl+K` stays global—use `Ctrl+L` for link), export note to `.md` (download). Pure logic in `logic/`: `parseWikilinks`, `renameNoteAndFixLinks`, `extractTags`, `buildBacklinkIndex` with unit tests.
- Edge cases: duplicate titles (auto-suffix), rename to existing title, deleting a note that others link to (links become "broken" style, not removed), very long notes (virtualize/limit preview), unsaved changes on window close (confirm), storage-full simulation.
- **Folders overview (vendored `GlassFolder`, Appendix B):** a view toggle in Notes (List | Folders) shows each note folder as a `GlassFolder` (label = folder name, files = its 3–4 most recent notes, `art="none"` or a preset chosen from the folder's accent, `action="more"` with a menu wired to rename/delete, `onFileSelect` opens the note). Max 4 folders rendered at once, paginate beyond that; hover/open states must not trigger layout work in the Notes list. Wrap it in `src/ui/FolderCard.tsx` which maps Soren tokens (`tone` from theme, Animation=Off → `appear={false}` and adds `data-motion="off"` so global CSS can zero its transitions).
**Reminders** (per image 05)
- Create/edit/delete/complete; groups Today/Tomorrow/Later/Overdue/Completed; natural quick-add ("tomorrow 9am pay data bundle") via a small deterministic parser (`logic/parseWhen`) with tests; repeat rules (daily, weekdays, weekly, monthly, custom interval); snooze (5/15/60 min, tomorrow); priority; **Action field:** what happens when it fires — open App, open Tool, run Scene, run saved command ("Open project: Oja" is a mock project registry entry for now), or none.
- **Scheduler** (`core/scheduler`, pure + injectable clock): computes next occurrence, handles DST-free local time, **reminders set in the past** (fire immediately as "missed" with a clear label, never silently dropped), reminders missed while the app was closed (on load: list missed, offer "Mark done / Snooze / Run action"), de-duplication, timer drift correction. Unit tests with a fake clock for: past time, repeat across month end, snooze then complete, missed batch on reload.
- Firing = in-app toast + notification center entry + optional browser notification (honor permission state) + run action via the event bus.
- Mock controls: "advance clock by X", "fail save", "slow load".

**Not in this phase:** SQLite, native OS notifications, tray, real projects, calendar import.

**Accept:**
- [ ] Notes search returns as you type (< 50 ms on 500 mock notes).
- [ ] Renaming a note updates all backlinks/wikilinks; broken links render distinctly.
- [ ] Reminder in the past → "missed" flow; repeat rules correct across month boundaries (tests pass or "NOT RUN").
- [ ] Reminder action "Open Flashcards" and "Run Study mode" work from a fired reminder.
- [ ] Both Apps: empty / loading / error / populated verified via Mock controls.
- [ ] Closing the Notes window with unsaved text prompts; autosave indicator reflects failure.
- [ ] No hardcoded colors; Notes keeps "paper" feel in all three themes without breaking contrast.

---

# PHASE 4 — STUDY & TOOLBOX (attach 07, 10)

**Goal:** Flashcards with a correct spaced-repetition engine, plus the light Tool contract.

**Build:**
**Flashcards** (per image 07; surface = dark card table in Graphite, tokenized in others)
- Decks (create/rename/delete), cards (front/back Markdown, tags, images as data URLs only), review session with flip animation (transform, spring), **four ratings with the next interval displayed** on each button, keyboard (Space flip, 1–4 rate), undo last rating, progress bar, session summary.
- **SM-2 engine as ONE pure module** `modules/flashcards/logic/sm2.ts` (ease factor, interval, repetitions, lapses; minimum EF 1.3; learning steps for "Again"). **Leech detection** (lapses ≥ 8, configurable) with flag + suspend option. Fuzz the interval ±5% only if toggled (default off, deterministic by default). Unit tests with a table of inputs → expected outputs written out in the test file, plus property tests (interval never decreases on Good/Easy; EF never < 1.3).
- Stats: streak, 26-week heatmap (computed from review log), retention %, due forecast. Import/Export CSV (front,back,tags) with validation report (row numbers of bad rows).
- Document in `docs/` the exact SM-2 variant implemented and say: **"must match StudyFlash's existing results on the same inputs — to be verified in Stage B against the real code."** Do not claim parity now.
**Toolbox (light Tool contract)**
- `ToolDefinition` already exists; build the **Toolbox** App: searchable grid of tools, "pop out" any tool into its own floating window, recent tools, favorites.
- Starter tools, each with history (last 20, persisted), copy buttons, keyboard-friendly, error states, pure logic + tests:
  1. **Calculator** (standard / scientific / programmer; expression parser, NOT `eval`; history tape; bases; bit-width).
  2. **Unit converter** (length, mass, temp, data (incl. kB vs KiB), speed, time, currency table static with a "rates are offline snapshot" label).
  3. **JSON tool** (format, minify, validate with line/column errors, tree view).
  4. **Base64/URL encode-decode** (unicode-safe, invalid input errors).
  5. **Regex tester** (flags, match highlighting, capture groups, catastrophic-backtracking guard with a timeout via Worker).
  6. **Pomodoro** (focus/break cycles, long break, persists across reload via timestamps, not ticking counters; connects to Study mode scene).
  7. **Color picker** (HEX/RGB/HSL, contrast checker, copy; EyeDropper API behind a capability check with fallback state).
- Use the **States sheet pattern (image 10)** for every Tool/App: empty (serif heading + line-art + CTA), error (tinted card + Retry/Details), loading (skeleton shimmer).

**Not in this phase:** importing real StudyFlash data, other tools from the catalog, OCR, file tools.

**Accept:**
- [ ] SM-2 tests pass or are labeled NOT RUN with reason; table of cases included.
- [ ] Leeches flagged after threshold; suspending removes from queue.
- [ ] CSV import rejects bad rows with row numbers and imports the rest only if the user confirms.
- [ ] Every starter tool: history, copy, empty/error states, keyboard path, tests for pure logic.
- [ ] Calculator never uses `eval`/`Function`; 0.1+0.2 displays sanely; divide by zero shows an error state, not NaN.
- [ ] A tool can be popped out as a floating window and persists in layout.
- [ ] Regex tester survives a catastrophic pattern without freezing the UI.

---

# PHASE 5 — NETWORK & CONSOLE (attach 03, 04)

**Goal:** the two signature Apps, UI-complete against mock services that mirror the real ones.

**Build:**
**Network** (per image 03)
- Service interface `NetworkService`: `subscribePulse()`, `runSpeedTest(): Result<SpeedResult>` with progress events, `getHistory(range)`, `getOutages(range)`, `getSettings()/setSettings()`. Mock generator produces realistic Lagos-style values (e.g. 5–90 Mbps, 30–250 ms, occasional 0.5–8% loss), diurnal patterns, outages, failed tests, and a **"Break the network" switch**.
- UI: Measure tab (tick-mark dial gauge with travelling needle, **units auto-adapt kbps/Mbps/Gbps**, stat tiles Upload/Latency/Loss, Health score ring with an explainable breakdown popover, plan-progress bar using a user-entered plan speed, Gaming/Streaming suitability dots with rules shown), Trends (range 24h/7d/30d, line + sparkline with gradient fill, p50/p95), Outages (timeline with red ticks, list with start/end/duration, cause "unknown"), Log (filterable test log), Settings (probe interval, plan speed, thresholds, data caps).
- **A failed speed test and an outage are different states** with different copy, icons and storage. Partial results (download ok, upload failed) displayed honestly.
- Dial gauge is an SVG component in `ui/` reusable elsewhere; needle animates via transform only; reduced motion = jump.
- Minimized/hidden → subscription ends (assert via a test double).
**Console** (per image 04; always-dark mono surface)
- Service interface `ConsoleService`: `interpret(text): Result<Interpretation>` (deterministic matcher), `run(commandPlan)`, `createCheckpoint(project)`, `history`. Mock projects list (oja, covenant-portal, netpulse) with plausible scripts.
- **Deterministic matcher first** (`logic/matcher.ts`): intent patterns ("start the dev server for X", "run tests in X", "git status", "install deps", "build X") with slot extraction, fuzzy project matching, ambiguity handling (ask which project), unknown input → helpful "no match" state (AI fallback exists only as a disabled "AI helper (not configured)" affordance).
- **Risk engine types + mock rules** (`logic/risk.ts`): levels `low | medium | high | blocked` with reasons. `git reset --hard`, `rm -rf`, `npm publish`, force-push, deleting outside the project root, piping curl to shell → high/blocked. **Every level has a distinct confirmation UI**: low = inline Run; medium = confirm dialog; high = amber card with "A checkpoint will be created first" + typed confirmation of the project name; blocked = red, no run button, explains why. Mock "checkpoint created" result.
- Output panel with streaming mock stdout/stderr (mono, ANSI colors mapped to tokens, copy, clear, collapse), exit codes, long-running commands with Stop, history sidebar (search, re-run, pin), status text "Offline · deterministic mode".
- **Secret redaction preview:** a `redact(text)` pure function with patterns (AWS keys, GitHub tokens, JWTs, `.env` KEY=VALUE secrets, private key blocks) + tests + a "copy redacted" button. (STUDY piece: keep it clean and well-tested.)

**Not in this phase:** anything real: no real ping, no real shell, no filesystem, no Electron, no AI.

**Accept:**
- [ ] "Break the network" → dial shows failed-test state; after 2 failed probes an outage opens; restoring closes it; the log shows both distinctly.
- [ ] Units switch correctly at boundaries (999 kbps → 1.0 Mbps; 999 Mbps → 1.0 Gbps).
- [ ] Each risk level shows its distinct UI; `blocked` has no execution path in code (assert in tests).
- [ ] Matcher test table ≥ 40 phrases incl. misspellings and ambiguity; unknown input handled.
- [ ] Redaction tests include false-positive cases (git SHAs, UUIDs not redacted).
- [ ] No animation, timers or subscriptions while Network/Console windows are minimized.
- [ ] Services only accessed via `src/services`; swapping a mock for a stub implementation requires zero UI edits (demonstrate with a 20-line `NetworkService` test stub).

---

# PHASE 5H — HOME DASHBOARD (optional, after Phase 5 is accepted; adapts your 3D metric-card carousel)

**Goal:** a Home App whose hero is the 3D carousel of four live metric cards, built from the original carousel spec (Appendix A) but offline and wired to Soren's services.

**Build:** a `Home` App (`modules/home`) with the carousel geometry, drag/click/keyboard logic, autoplay timing (HOLD 2300 ms, TURN 950 ms, SIDE_ROT 125°) and ambient `--glow` blending exactly as the spec, with these **mandatory adaptations**:
1. **No Google Fonts, no remote videos/posters.** Fonts = bundled Inter (use Inter instead of Inter Tight, or add `@fontsource/inter-tight`). Card backgrounds = the spec's fallback gradient colors turned into tokens (`--card-1-bg … --card-4-bg`) plus an animated gradient layer made of 2–3 large blurred radial blobs moved with `transform` only (no filter animation).
2. **Card content is live data from services, not marketing copy:** Card 1 (dial) = Network download/health from `NetworkService` (reuse the shared dial component); Card 2 (ruler) = reminders due this week; Card 3 (slider) = flashcard retention %; Card 4 (ghost numbers + chips) = Notes/Console activity count. Each card shows the four states (loading skeleton, empty, error, populated) and clicking a focused card opens its App.
3. **Design pixels (`--u`) stay**, but every other color in the spec's card styling is moved into tokens (these are card identities, not theme colors: keep them identical across themes, verify text contrast ≥ 4.5:1 on each).
4. Carousel autoplay pauses when the Home window is minimized/unfocused or Animation ≠ Full; Reduced = no autoplay + instant steps; Off = static grid of four cards. Keyboard: Left/Right steps; cards expose proper ARIA.
5. The edge-lens `backdrop-filter` is Tier-1 glass: disabled when Glass = Off.
**Not in this phase:** videos, remote assets, the beside.com page or sigil.so page (website material; see Appendix C).
**Accept:** [ ] works fully offline (grep: no `http` URLs in Home) · [ ] each card has four states · [ ] autoplay stops when suspended · [ ] Reduced/Off modes differ · [ ] no hex outside tokens · [ ] drag, click-zones and arrow keys all work.

---

# END OF STAGE A — HANDOFF PACK (ask AI Studio to produce, as a final prompt)
> "Stage A is complete. Produce the handoff pack in `docs/`: (1) `ARCHITECTURE.md` updated to match the code, (2) `MODULE_CONTRACT.md` with every service interface and the exact mock behaviors that real services must replicate (latency, error codes, ordering), (3) `SERVICE_SWAP_GUIDE.md` listing every `*.mock.ts` and what real implementation Stage B must provide, (4) `FOLDER_MAP.md`, (5) `AGENTS.md` (rules for OpenCode), (6) `KNOWN_GAPS.md` (honest list of everything faked). Verify each doc against the actual code and list any discrepancy. Do not change code."

---

# APPENDIX A — Carousel spec (adapted in Phase 5H)
The original prompt is long and exact (fonts, four card specs, glows, lens, responsive rules, animation constants, input handling). **Save it unchanged as `reference/carousel-spec.txt` and attach it with Phase 5H.** Tell AI Studio: "Follow its geometry, math and input logic exactly; apply only the four adaptations in the phase prompt." Do not paste its Google Fonts link or CloudFront URLs into the app.

# APPENDIX B — Vendored components (attach as files, do not retype)
Save your two component sources **exactly as given** and attach them to the Phase 1 message:
- `glass-folder-cards.tsx` → project path `src/vendor/glass-folder-cards.tsx` (default export `GlassFolder`)
- `liquid-glass-logo-reveal.tsx` → project path `src/vendor/liquid-glass-logo-reveal.tsx` (exports `GlassReveal21st`, default `GlassReveal21st`; the `GlassIconReveal` internals are not exported, so the wrapper must add `export { GlassIconReveal }` or a tiny new export line at the bottom: that is the ONLY permitted edit, logged in `docs/DECISIONS.md`)

**Instruction to paste with them:**
> These two files are third-party/vendored. Place them in `src/vendor/` UNMODIFIED (except the single export line noted). Do not refactor them, do not "fix" their hardcoded colors, do not rewrite the shader. Build Soren wrappers instead. Create `src/lib/utils.ts` exporting `cn` using `clsx` + `tailwind-merge` (the logo component imports `@/lib/utils`). Ensure the `@/` alias resolves. Pin TypeScript ≥ 5.7 (the folder file uses `Uint8ClampedArray<ArrayBuffer>`). Add `THIRD_PARTY_NOTICES.md` crediting: the logo reveal shader and spring timeline are ported from zanwei/glass-icon-reveal (MIT) per the file header; copy the MIT license text of that project when you have it (state if you do not and leave a TODO for Tobi). Exclude `src/vendor/**` from the hardcoded-color grep and from import-boundary lint. Add a dev-only `/gallery` entry showing: GlassFolder in light and dark tone with 4 files, and GlassReveal21st with `loop={false}`.

**Facts about these components that the build must respect (verified by reading the code):**
1. *GlassFolder:* React-only, no network, no assets. It injects its own `<style>` per instance, generates its artwork on a canvas in ~7 ms/frame slices and caches by recipe, uses `backdrop-filter` (GPU cost), has its own `prefers-reduced-motion` handling but **does not know Soren's Animation/Glass settings** → the wrapper handles that. Fixed design size 340 px scaled via `width`. Do not render more than 4 at once.
2. *GlassReveal21st / GlassIconReveal:* needs **WebGL2**; one canvas per instance; plays once if `loop={false}` (default `loop` is **true**, always override); `time` freezes it for scroll-driven use; clicking replays; paints an opaque `background`, so pass the real theme `--bg` as hex. Default logo is the 21st.dev mark: it must be replaced with the Soren mark via `GlassIconReveal` (`logo` = SVG markup). It stops requesting frames when finished and when off-screen.
3. *Electron/CSP note for Stage B (put in `docs/KNOWN_GAPS.md`):* both components need `style-src 'unsafe-inline'` (inline `<style>` tags) and `img-src data:` (the logo loads from a `data:` SVG). OpenCode must account for this in the strict CSP.
4. *Where each is used:* GlassReveal21st = launch splash + Settings → About replay (Phase 1). GlassFolder = Notes folder overview (Phase 3), later project launcher and file shelf (Stage B, Phase 10).

# APPENDIX C — Remaining design prompts: what is borrowed
- **beside.com landing prompt (reference only):** borrow the *tick-mark dial arc with a travelling dot that leaves a fading trail* for the Network gauge, the light-weight serif/sans headline feel, hairline borders, and the "checklist rows that tick off in sequence then highlight the last row" animation pattern for onboarding/first-run. Do not build the page.
- **sigil.so manifesto prompt (reference only):** keep for a future Soren website. Possible later borrow: the connecting glowing line-draw animation for the Console "action plan" view. Do not build it in Stage A.
