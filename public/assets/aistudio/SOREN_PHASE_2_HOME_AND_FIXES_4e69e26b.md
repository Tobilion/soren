# SOREN — Phase 2 message pack (Phase 1 fixes + Phase 2A "Brain" + Phase 2B "Home Screen")

## How to use (for Tobi, not for Gemini)
1. Paste **PART A** into the same AI Studio session. Attach image `08-Command-palette`. Wait for its report.
2. Run **Prompt 3 (Audit)** with `{{PHASE}} = 2A`. Fix what it finds.
3. Only when 2A passes: paste **PART B** (Phase 2B, Home Screen). Attach the Home reference images you generate from **PART D** (and the Qronos screenshot, labelled "mood only, copy no branding").
4. Run **Prompt 3 (Audit)** with `{{PHASE}} = 2B` and paste **PART C** underneath it.
5. On your own Windows PC, run the two checks the Phase 1 audit marked NOT RUN (its section 4: the clean `npm ci` install, and the splash on real GPU hardware) and paste the results back into the session. Gemini must not mark them verified itself.

---

# PART A — paste to Gemini now

Phase 1 audit received. Verdict accepted as PASS WITH NOTED RISKS, with the corrections below. Do these BEFORE Phase 2, in this order. Then proceed to Phase 2A.

**0. Re-verify the final state.** The run header says "Canceled", so some edits may have landed half-applied. From scratch, run `tsc --noEmit`, `eslint .`, `node scripts/check-boundaries.mjs`, `vitest run`, `npm run format:check` and `npm run build`. Paste the real output tails. If anything fails, fix it before continuing. If you cannot run a command, write NOT RUN.

**1. Hit targets are not "debt".** Hard Rule 10 requires hit targets of at least 32px. Keep the visual window-control dots at 14px, but make their interactive area at least 32px (padding or a pseudo-element). Raise TopBar buttons from 28px to 32px. Add an automated check that asserts the minimum hit area for elements marked `data-hit-target`.

**2. One canvas-inset source.** `DEFAULT_CANVAS.topInset` disagrees (40 vs 36) between WindowManager, Desktop and layoutMath. Create a single `CANVAS_INSETS` module used by WindowManager, Desktop, layoutMath, snapping and workspace restore. Add a test: save a layout at 1280x800, restore it, and assert the rectangles are identical.

**3. Lifecycle at action time.** Call `onSuspend` / `onDispose` when minimize or close is REQUESTED, not after the ~550 ms exit spring. The animation is visual only. Add a test proving no timer or subscription callback fires after a minimize request.

**4. Lockfile.** Use npm only. Generate `package-lock.json`, remove `bun.lock`, and log the decision in `docs/DECISIONS.md`. Put `npm ci` in the quick start. Do not mark the clean-install check verified; Tobi runs it on Windows.

**5. Audit honesty format (applies to every future audit).** Mark each ✅ with its method: RAN (command + output), MEASURED (observed in browser), or READ (code review only). Runtime behaviour verified only by reading code must not be written as verified. Save the headless Chromium/Playwright checks you ran as committed scripts in `scripts/e2e/` with an npm script, so they can be re-run.

**6. Two hardcoded items become Phase 2A deliverables:** the fixed Ctrl+W / Ctrl+M / Ctrl+Enter handler, and the fake notification badge "3".

## Now execute PHASE 2A

Execute **Phase 2 exactly as written in the master prompt (items 1 to 9)** and call it Phase 2A. Attach image 08. The Home Screen is NOT built in this phase. Make these additions:

- **a. Home entry in the dock.** The dock gets a Home entry (Soren glyph, first position). Add a `home.show` action ("show Home": minimizes all windows of the current workspace without losing state) with default shortcut `Alt+H` stored as data. In 2A it simply reveals the existing wallpaper.
- **b. Skills skeleton.** Create `core/skills` now: `interface AskSkill { id: string; title: string; patterns: string[]; run(input: string, ctx: SkillContext): Promise<Result<AnswerCard>> }`, a registry, and unit tests. `AppDefinition` gains an optional `skills?: AskSkill[]`. No UI yet. Define `AnswerCard` as a discriminated union: `text | list | action | table | risk-confirm`.
- **c. Added acceptance items:**
  - [ ] No key-combo literals outside the shortcut defaults data (show the grep).
  - [ ] The bell count is the real unread count from the notification store, not a constant.
  - [ ] `CANVAS_INSETS` is the only inset source (show the grep).
  - [ ] Window-control and TopBar hit areas pass the automated 32px check.
  - [ ] Minimizing stops an app's timers immediately (show the test).

End with the standard Output protocol, then STOP.

---

# PART B — PHASE 2B: HOME SCREEN (paste only after Phase 2A has passed its audit)

**Attach:** the Home reference images from PART D. Attach the Qronos screenshot as "mood only": copy the density and the funnel feeling of the particles, copy no branding, text or layout.

## Goal
Soren gets a front door. After the launch splash, the logo's energy turns into thousands of tiny particles that swirl in a vortex, scatter like drones, and assemble into a huge word "SOREN". A greeting and an Ask bar fade in beneath it. The particles react to the mouse like sand. The Ask bar answers basic questions without AI and can talk to the Console service. It must feel like Jarvis: calm, alive, and fast. It must also be cheap on the GPU and fully switchable in Settings.

## Where it lives
- `HomeLayer` is the desktop's background layer (a Canvas 2D element behind all windows), not a window.
- The Ask bar and greeting are shell components that float above the HomeLayer, above the dock.
- `AskSkill` and `AnswerCard` come from the 2A skeleton in `core/skills`.
- The wordmark font is bundled Inter 700 (thick strokes sample into particles well). The greeting keeps the serif token.

## Build

**1. HomeLayer (Canvas 2D only; no new dependencies, no WebGL).**
- Await `document.fonts.ready`. Draw "SOREN" to an off-screen canvas: font size so the word is 84% of the canvas width, centered horizontally, vertical center at 36% of the height. Sample pixels with alpha > 128 on a grid. The step is 4 px (3 px under 400 px width), then increased until the particle count is under the density cap.
- Density caps: Low 1,200, Medium 2,500, High 4,000. Default Medium.
- Particle size 1.5 to 2.4 px. Draw in 4 colour buckets (one `fillStyle` per bucket). Colours come from tokens `--home-p1` to `--home-p4`, read once per theme change with `getComputedStyle`: Graphite and Midnight use lime and peach tints; Cream uses deep ember and brown tints. Verify contrast of the word against the background in all 3 themes.
- Canvas is DPR-aware (cap DPR at 2). Rebuild on resize (debounced 200 ms) without replaying the intro. A theme change recolours without replaying.

**2. Intro choreography (cold launch).**
1. Splash logo reveal plays (existing). Dispose its WebGL context BEFORE the HomeLayer starts (one-live-WebGL rule).
2. Vortex, 0 to 1500 ms: every particle orbits the screen center on a tilted disc. Vertical squash 0.38, radius `8 + random * 0.3 * min(W,H)`, pulsing `0.55 + 0.45 * sin(t * 0.003 + phase)`, angular speed `3.2 / (radius + 24)` radians per frame at 60 fps (frame-rate independent: scale by `dt / 16.667`).
3. Burst, at 1500 ms: each particle leaves outward along its radial direction ± 0.7 rad jitter at 3 to 10 px per frame, with damping 0.965 per frame.
4. Assemble, from 2200 ms plus a per-particle delay (`x / W * 600 ms + random 0 to 250 ms`, so the word builds left to right): spring toward the home position with stiffness 0.055 and damping 0.84 per frame.
5. Idle drift: home position wobbles by ±0.7 px (`sin(0.0012 t)`).
6. Reveal at assemble + 1500 ms: greeting and Ask bar fade in over 900 ms.
- Total intro at most 4.5 s. Any key, click or Esc skips to the final state within 150 ms.
- Intro setting: Always / Once per day / Never. Default: Once per day (first ever launch: Always). Replay lives in Settings → About.

**3. Mouse effect (the "sand" feel).**
- Modes: **Scatter** (radius 70 px, push force `5 * s^2` where `s = 1 - distance/radius`), **Follow** (radius 120 px, pull `0.7 * s`), **Off**. Default Scatter.
- Off must remove the pointer listeners entirely (prove it in the audit).
- Pointer (and touch) events attach to the HomeLayer only; windows above it capture their own events naturally.

**4. Performance governor.**
- Home mode (no visible windows): full-rate loop.
- Ambient mode (any window open): cap 30 fps, mouse effect disabled, idle drift only.
- Stopped: fullscreen window covering the canvas, hidden tab, or Animation = Off. No `requestAnimationFrame` loop may run (prove it).
- Reduced: static final word, no intro, no drift, no mouse effect. Honour OS reduced-motion.
- Frame-time governor: if the average frame time exceeds 24 ms for 2 s, step down High → Medium → Low → static. Show one toast ("Home animation reduced to keep things smooth") and an "Auto-reduced" label in Settings. Never step back up automatically in the same session.
- Developer panel shows particle count, fps and governor level, plus a "Throttle CPU" mock control to test the governor.

**5. Greeting and suggestion chips (data-driven, nothing hardcoded in components).**
- Greeting templates live in a data file by time of day (morning, afternoon, evening, late night). The default second line is "What would you like to do today?". The name comes from the `profile.displayName` setting (default "there"). Never hardcode a person's name in code.
- Up to 4 chips from `HomeSuggestionProvider`s that Apps register (next reminder, cards due, network state, last project). Each chip opens an App or runs a skill. Empty state: 4 static default suggestions.

**6. Ask bar.**
- Focus with `/` (when no input is focused) or by clicking. Shortcut stored as data.
- Routing, in this order:
  1. Starts with `>`: send to the mock `CommandService` (same pipeline as the palette `>`), show the shared risk-confirm card, then a streaming-output card with an "Open in Console" action.
  2. Starts with `?`: list available skills.
  3. Otherwise: score deterministic skill patterns; if several match, show a list; if one, run it.
  4. If none match: search the global index (Apps, Notes, Cards, Reminders, Tools).
  5. If still nothing: a NoMatch card ("I can't do that yet", 3 suggestions). If `AiService` is available show an "Ask local AI" action; otherwise hide it and show an "Offline, deterministic mode" chip.
- Answer cards render TEXT, never HTML. Show at most 3 stacked cards. Each has actions (Open, Copy, Dismiss). Cards are announced via `aria-live="polite"`.
- Query history: last 20, Up/Down arrows to recall, stored through `StorageService`, clearable in Settings → Home.
- Starter skills (at least 8), all deterministic and unit-tested:
  1. time and date,
  2. safe calculator (`12*8`, `(3+4)/2`; write a small parser, **no `eval`, no `new Function`**),
  3. open an App by name,
  4. run a Scene by name,
  5. "how's my network" (reads `NetworkService`),
  6. "what's due" (reads the reminders search provider),
  7. "new note <text>" (mock Notes service),
  8. "dev server for <project>" (goes to the `CommandService` mock and shows the risk dialog).
- States: idle (rotating example placeholders from data), loading (shimmer skeleton), results, no-match, error (with Retry), offline-deterministic chip.

**7. Console connection (Stage A mock, real in Stage B).**
- The Ask bar uses only the `CommandService` interface. It never imports the Console module (modules do not import each other; use the registry and event bus).
- Blocked commands show a "Blocked" card with the reason. High-risk commands always require confirmation. There is no auto-approve.

**8. Settings → Appearance → Home (all live, all persisted, all data):** Home layer (Particles / Static / Off), Mouse effect (Scatter / Follow / Off), Density (Low / Medium / High), Idle motion (on/off), Intro (Always / Once per day / Never), Display name, plus the "Auto-reduced" indicator.

**9. Edge cases to handle explicitly:** fonts not ready or failing (fallback face, logged), Canvas unsupported (static CSS wordmark), viewport under 400 px and over 2560 px (cap the count, scale the step), tab hidden, window opened during the intro (intro continues), "show Home" while a window is mid-animation, 10 rapid replays (no leaked loops), resize during the intro, theme change during the intro.

## Not in this phase
AI, voice, the real Console, the 3D metric-card carousel (Phase 5H stays later and becomes an optional "Home cards" row below the Ask bar), any video or remote asset, WebGL particles, more than 4,000 particles, new npm dependencies.

## Accept
- [ ] Cold launch: splash, vortex, burst, SOREN, greeting and Ask bar in at most 4.5 s (give the measured number). Skip works in under 150 ms. All 3 Intro modes honoured.
- [ ] Scatter, Follow and Off are visibly different. With Off, the pointer listeners are removed (show how you checked).
- [ ] Particle count never exceeds the cap (show the count per density). The governor steps down under the Throttle CPU control and shows its toast once.
- [ ] Splash WebGL context is disposed before the Home canvas starts; only one WebGL context is ever alive.
- [ ] Windows open means ambient at 30 fps; a fullscreen window or hidden tab means no `requestAnimationFrame` loop is running.
- [ ] Reduced and Off produce a static word with no motion; OS reduced-motion honoured.
- [ ] At least 8 skills answer correctly, with unit tests. The routing order is tested. No `eval`. `>` reaches the mock Console with the risk dialog. Blocked commands are blocked. History works.
- [ ] a11y: an sr-only `h1` "Soren"; the canvas is `aria-hidden`; the full flow works with keyboard only; visible focus rings; answers announced; greeting and chips contrast at least 4.5:1 in all 3 themes.
- [ ] A theme switch recolours the particles without replaying the intro; the word is legible in Cream, Graphite and Midnight.
- [ ] No network calls and no new dependency. No file over 400 lines. No raw colours outside tokens.
- [ ] Docs updated: `ARCHITECTURE.md`, `MODULE_CONTRACT.md` (skill interface), `DECISIONS.md`, `MOCK_DATA.md`.

End with the standard Output protocol (including the READ / RAN / MEASURED method on every ✅). Then STOP.

---

# PART C — Audit add-on for Phase 2B (paste under Prompt 3, with `{{PHASE}} = 2B`)

**P2B Home deep checks:**
- Measure the intro with `performance.now()` logs: time to the first particle assembled, to the word complete, and to the Ask bar visible. Report the numbers.
- Count `requestAnimationFrame` loops in each state (Home, ambient, fullscreen, hidden tab, Animation Off, Reduced). Only Home and ambient may have one running.
- With the mouse effect Off, prove no pointer listeners remain on the canvas.
- Count particles per density; force the Throttle CPU control and confirm the governor steps down once and shows one toast.
- Count live WebGL contexts during and after the splash (must be at most 1 at any time, and 0 after the splash).
- Try to break it: replay the intro 10 times rapidly (no leaked loops); resize during the intro; switch theme during the intro; open and minimize windows during the intro; type 10,000 characters into the Ask bar; paste emoji and right-to-left text; enter `<img src=x onerror=alert(1)>` and confirm it renders as text; enter `1/0` and `((((` and confirm calm errors.
- Grep for `eval(` and `new Function` (must be zero hits). Grep `src/shell` and `src/core/skills` for raw hex and for direct `fetch` / `localStorage`.
- Idle memory: leave Home running for 60 seconds and report whether memory grows (use `performance.memory` or a heap snapshot if available, otherwise write NOT RUN).
- Check that the Ask bar imports nothing from `src/modules/*`.

---

# PART D — Image prompts for the Home Screen (use in Gemini or ChatGPT; generate each in a fresh chat)

Attach the Qronos screenshot ONLY as a density reference for the particle funnel. Say: "Do not copy any text, logo, layout or branding."

**D1 — Home, Graphite (the main reference)**
```
Flat front-on UI screenshot, 16:10, no device frame, no perspective. The home screen of a desktop assistant app called "Soren", matte black background (#0E0E10). The word "SOREN" fills the upper-center of the screen in huge, bold sans-serif letters made entirely of thousands of tiny square particles in lime (#B8E64A) and warm peach (#F2C9A0), like sand or nano-drones. Along the left edge of a few letters, particles are drifting loose. Near the letter "R", a small circular area where the particles have been pushed apart as if a mouse pointer disturbed them. Behind the word, a faint, wide swirl of dotted particle trails, as if a vortex has just dispersed. Below the word, a calm serif line in warm cream: "What would you like to do today?". Then a pill-shaped input with the placeholder "Ask Soren, or type a command" and four small rounded chips: "Start Study mode", "Dev server for Oja", "Run a speed test", "New note". At the bottom center, a floating frosted-glass dock with 8 simple line icons. A thin top status bar: "Soren" at left; clock, a green dot with "42 ms", and a bell with "3" at right. Calm, premium, Apple-meets-Linear restraint. No people, no stock photos, no sparkle or AI icons, no neon glow blobs, no tiny illegible text, keep all text short and large.
```

**D2 — Home, Cream**
```
Same composition as D1, but on a warm cream paper background (#F4EFE6). The word "SOREN" is made of thousands of tiny square particles in deep ember orange (#E8572A) and dark warm brown. Greeting in dark warm brown serif. White-cream pill input with a hairline border. Cream frosted dock. Same layout, same short text, same restraint. No people, no stock photos, no sparkle icons.
```

**D3 — Intro mid-frame (the vortex moment)**
```
Flat front-on screenshot, 16:10, matte black (#0E0E10) screen. Thousands of tiny lime (#B8E64A) and peach (#F2C9A0) square particles forming a flat spinning vortex disc in the center of the screen, spiralling inward with fine particle trails, a few particles flying outward like drones. No word yet, no input, no dock, no text. Clean, high contrast, a lot of empty black space around the swirl.
```

**What to attach in Phase 2B:** D1 (required), D2 and D3 (optional but helpful), the Qronos screenshot (mood only).
