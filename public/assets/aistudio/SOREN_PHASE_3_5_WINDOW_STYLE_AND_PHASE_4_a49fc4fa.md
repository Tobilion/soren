# SOREN — Phase 3 follow-ups + Phase 3.5 (Window Style) + Phase 4 go

## How to use (for Tobi, not for Gemini)
1. **Do the Windows check yourself first (about 15 minutes).** It has been "NOT RUN" in three audits in a row, and it doubles as your full-screen test.
   - In AI Studio, download the project (ZIP or GitHub export). Unzip it to a folder such as `C:\Users\tobil\Desktop\Projects\soren`.
   - In PowerShell: `node --version` (Vite 8 needs Node 20.19 or newer, or 22.12 or newer). Then `cd` into the folder and run `npm ci --legacy-peer-deps`, `npm test`, `npm run build`, `npm run dev`.
   - Open the localhost address in Chrome and press **F11**. That is a much closer preview of the real app than the AI Studio frame, which also spends space on its own header bar.
   - Paste any error you get into the AI Studio session.
2. Paste **PART A** (Phase 3 follow-ups + Phase 3.5 Window Style) into the same AI Studio session.
3. Run **Prompt 3 (Audit)** with `{{PHASE}} = 3.5`, and paste **PART B** underneath it.
4. Only when it passes: paste **PART C** (Phase 4). Attach images 07 and 10.

---

# PART A — paste to Gemini (Phase 3 follow-ups + Phase 3.5)

Phase 3 audit received: PASS WITH NOTED RISKS accepted. Before Phase 4, do the follow-ups in 1 and then build Phase 3.5 in 2. Follow the Output protocol. Mark every ✅ in the audit with its method: RAN, MEASURED or READ.

## 1. Follow-ups from the Phase 3 audit

**F1. Reminders must not hardcode tool ids.** `ReminderFormPane.tsx` hardcodes `PHASE4_TOOLS` and `dispatchReminder.ts` handles `openTool` with a stub toast. Fix:
- Action choices for `openApp`, `openTool` and `runScene` come from the App registry, Tool registry and Scene store. No id literals in components.
- `dispatchReminder` runs actions through the shared action registry.
- If the target is missing when a reminder fires, show a clear "unavailable" toast and a notification-center entry. Never fail silently.
- Add a migration that remaps any saved reminder that references the old ids (`json-formatter`, `regex-tester`, `color-contrast`, `timer`) to the real ids once the tools exist. Unknown ids degrade gracefully.
- Test: register a fake tool at runtime. It appears in the form and fires from a reminder.

**F2. Stale placeholder text.** Settings → Windows still says "Coming in Phase 2". Grep all user-visible strings for `Coming in Phase`. Every Settings page is either real or names the correct phase. Add a check to the conventions script that fails on this text outside an allow-list. The Windows page becomes real in Phase 3.5.

**F3. Install hygiene.** Plain `npm ci` must work.
- Identify the exact conflicting package and range. From the npm registry, Vite 8.3.x lists `esbuild` as an OPTIONAL peer with the range `^0.27.0 || ^0.28.0`, so a transitive tool is probably pulling an esbuild version outside that range.
- Fix it with a compatible pinned `esbuild` devDependency or an `overrides` entry. If that is truly impossible, document the exact conflict and why.
- Add the `engines` field (Node `^20.19.0 || >=22.12.0`) and the Node requirement to the README quick start.
- Note: the next audit must not say the clean install passed unless Tobi has reported running it.

**F4. Viewport matrix.** Run the E2E smoke (Home, 3 windows, one fullscreen, one snapped) at 1920×880, 1366×768, 1280×720, 2560×1080 and 1024×768. Print a table of: clipped controls, windows outside the canvas, dock and TopBar clearance, Ask bar vs dock overlap. 1920×880 is what the AI Studio full-screen preview gives.

**F5. Files near the ceiling.** Five files are at 376 to 391 lines. Do not refactor now. Log them in `docs/DECISIONS.md` with the natural split seams, so the next edit splits them first.

## 2. PHASE 3.5 — WINDOW STYLE

**Goal.** The user can choose how Soren's windows look and behave: Mac style, Windows style, or Minimal. This is about the windows INSIDE Soren, not the outer OS window (that frame is a Stage B decision; keep the normal OS frame for now). Do it now, before more Apps exist, because the title-bar height affects every App's content area.

**Settings.** `windows.style` is one of `auto | mac | windows | minimal`. Default: `mac` (it matches the approved mockups). `auto` (labelled "Match my system") maps Windows to `windows`, macOS to `mac`, anything else to `minimal`, via a new `PlatformService.getOS()` (the mock reads the user agent; Stage B uses `process.platform` through the preload). The setting is part of the settings schema, persists, and is included in Backup export/import. It is NOT part of a theme file.

**The three styles (all values are data, not three hardcoded components):**

| | Mac | Windows | Minimal |
|---|---|---|---|
| Controls side | left | right | right |
| Control order | close, minimize, zoom | minimize, maximize/restore, close | minimize, maximize/restore, close |
| Control look | 14 px round dots, glyph on hover | 46×32 px rectangular caption buttons, thin SVG glyphs, red tint on close hover | 28 px rounded-square monochrome icon buttons |
| Title | centred | left, with 16 px app icon | left, no icon |
| Title bar height | 36 px | 32 px | 36 px |
| Default corner radius | 16 px | 8 px | 12 px |
| Double-click title bar | zoom (fill canvas) | maximize | maximize |

- The user's global Radius slider still overrides the style default. Precedence: user setting, then style default, then theme default.
- Draw all glyphs as SVG. Do not use platform fonts (Segoe or SF symbols).
- Dot and close-hover colours are tokens per theme: `--chrome-close`, `--chrome-min`, `--chrome-zoom`, `--chrome-hover`, `--chrome-close-hover`. Control glyphs must reach at least 3:1 contrast against the title bar, and title text at least 4.5:1.

**Build:**
1. `WindowChromeStyle` type + zod schema in `contract/`, with the three styles as data in `src/shell/chrome/`.
2. One `WindowChrome` component that renders from the style data. It replaces the current hardcoded title bar in `WindowFrame`.
3. Window geometry uses the chrome height token everywhere: `CANVAS_INSETS`, min sizes, clamping, snapping, fullscreen restore. Switching style at runtime keeps every window's OUTER rectangle unchanged; only the body height changes.
4. Preserve the existing extra title-bar actions (the two icons at the right of the current bar). In Windows and Minimal they sit to the left of the caption buttons, separated by a 1 px divider. Apps cannot draw in the chrome.
5. Behaviour is identical in all three styles: the same actions, the same shortcuts (Ctrl+W, Ctrl+M, Ctrl+Enter), the same lifecycle calls.
6. Accessibility: DOM order equals visual order, so tab order follows what you see; labels are "Close window", "Minimize window", "Maximize window" and "Restore window" (the label and glyph swap with state); visible focus rings; every control has a hit area of at least 32×32 (`data-hit-target`); tooltips; mirror sides when `dir="rtl"`; support `@media (forced-colors: active)`.
7. Inactive windows: Mac dots turn neutral grey; Windows and Minimal dim the title and glyphs.
8. **Settings → Windows becomes real** (replaces the stub):
   - a **Window style** radio group of 4 cards (Match my system, Mac, Windows, Minimal), each showing a LIVE preview rendered by the real `WindowChrome`, not an image;
   - **Snap** on/off + tolerance (default 24 px, range 8 to 64);
   - **Default launch size** Compact / Comfortable / Large (multiplier 0.85 / 1 / 1.2 of the App's default size, clamped to the canvas);
   - **Reset window settings** with confirm.
   - Everything applies live and persists.
9. Developer panel: show the active style id and the resolved platform.
10. Narrow windows: below 320 px the title truncates with an ellipsis and extra actions collapse into an overflow menu.

**Edge cases to handle explicitly:** unknown or corrupt style value in storage (fall back to default, one toast); platform detection unavailable (use `mac`); style change while dragging, resizing or mid-animation; style change with a fullscreen, a snapped and a minimized window; long titles; emoji or RTL titles; reduced motion (no hover transitions).

**Not in this phase:** the Windows 11 snap-layouts flyout, the native OS frame, user-created or editable chrome styles, per-window style, the window menu (Alt+Space), the "focus behaviour" option that the old stub mentioned (log it as deferred).

**Accept:**
- [ ] All 4 choices work live with 3 windows open (one fullscreen, one snapped, one minimized). Outer rectangles are unchanged; nothing overflows the canvas.
- [ ] Control order, side, shape and title alignment match the table (screenshot each style in Cream and Graphite).
- [ ] Double-click title bar behaves per the table.
- [ ] Tab order matches visual order in every style, including with `dir="rtl"`.
- [ ] Every control passes the 32 px hit-area check; every glyph and title passes contrast in all 3 themes × 3 styles (print the 9-row table).
- [ ] `auto` resolves correctly for `Win32`, `MacIntel`, `Linux x86_64` and an unknown value (unit-tested).
- [ ] The style persists across reload, is included in export/import, and a corrupt value falls back safely.
- [ ] Geometry unit tests: clamp, snap, fullscreen restore and min size with chrome heights 32 and 36 (table of cases).
- [ ] Forced-colors mode shows every control with a visible border.
- [ ] No raw colours or pixel literals for chrome outside tokens and the style data file; no file over 400 lines; no new dependencies.
- [ ] Docs updated: `TOKENS.md`, `ARCHITECTURE.md`, `DECISIONS.md` (including why the default is `mac`, and that the outer OS frame is deferred to Stage B).

End with the Output protocol, then STOP.

---

# PART B — Audit add-on for Phase 3.5 (paste under Prompt 3, `{{PHASE}} = 3.5`)

**P3.5 deep checks:**
- Verify that F1 to F5 were each done, with evidence (grep output, test output, table).
- Plain `npm ci` check: state whether you could run it. If not, write NOT RUN. Do not claim it.
- Style matrix: 3 styles × 3 themes. Print contrast for glyph vs title bar and title text vs title bar.
- With 4 windows (one fullscreen, one snapped, one minimized, one normal), switch through all 4 choices. Record each window's outer rectangle before and after. Any change is a defect.
- Drag a window while switching style via keyboard or telemetry. Resize mid-switch. Rapid-switch the style 20 times and check for leaked listeners and for style flicker.
- Keyboard-only: reach, activate and leave every control in every style. Test with `dir="rtl"` on `<html>`.
- Corrupt `windows.style` by hand in storage (`"banana"`, `null`, a number). The fallback is the default and one toast is shown.
- Narrow window test at 300 px: title truncation and overflow menu in each style.
- Grep chrome code for raw hex, `px` literals and `z-index` literals.
- Confirm Apps still import nothing from `shell/chrome`.

---

# PART C — Phase 4 go (paste only after Phase 3.5 passes its audit; attach images 07 and 10)

Execute **Phase 4 (Study & Toolbox) exactly as written in the master prompt**, with the following corrections. They exist because the master prompt was written before we reviewed Tobi's existing StudyFlash app. Anything not listed here stays as written.

1. **Data model.** Do NOT use flat "decks". Use a hierarchical collection tree: nodes with `id`, `parentId`, `kind` (`year | semester | course | topic`) and a `name`. Cards belong to a `topic`. Tobi can use only some levels (for example just topics). The UI shows breadcrumbs and supports create, rename, delete and move at every level. Reason: Stage B will import his StudyFlash data, and a flat model would lose its structure.
2. **Ratings.** Keep the 4 buttons Again / Hard / Good / Easy. Internally they are 0 to 3 (StudyFlash's `POST /review/:cardId` takes 0 to 3). Put the mapping to SM-2 quality in ONE constant table `RATING_TO_QUALITY`, marked `RECONCILE_WITH_STUDYFLASH`. Do not claim parity.
3. **Leech threshold default is 5** failed reviews ("Again" count), configurable. This overrides the "8" in the master prompt; StudyFlash flags at 5.
4. **Mastery.** A card is mastered at 3 or more successful repetitions and an interval of at least 21 days. Show mastery bars per course.
5. **Session builder.** Scope by year, semester, course or topic; a size cap; **cram mode** (ignore due dates, persist nothing); **leeches only**. The interval preview on each rating button is computed without persisting, identically online, offline and in cram mode.
6. **Streak and heatmap.** A day counts toward the streak if reviews ≥ 1 OR focus minutes ≥ 10. Pomodoro sessions are logged as study sessions (`{ courseId?, durationMin, kind: work | break }`). The heatmap has 26 weeks, and each day's level (0 to 4) is `reviews + focusMinutes / 25`, bucketed.
7. **Export.** CSV plus Anki-importable TSV (Front, Back, tab-separated).
8. **One SM-2 implementation** in one pure module, with a table of at least 20 input/output cases and the property tests from the master prompt.
9. **Tool ids.** Register the 7 tools with stable ids (`calculator`, `unit-converter`, `json-tool`, `base64-url`, `regex-tester`, `pomodoro`, `color-picker`). The reminder migration from F1 maps the old ids to these.
10. **Keep mocks simple.** Mocks are scaffolding that Stage B replaces. Do not add cross-tab leases, conflict banners or other multi-instance machinery to anything new.

End with the Output protocol, then STOP.

---

# PART D — Optional image prompt (window styles comparison)

Generate in a fresh chat. It is only a reference; the live previews in Settings are the real thing.

```
Flat front-on UI screenshot, 16:9. Three identical small "Notes" app windows side by side on a warm cream desktop (#F4EFE6), each showing the title "Study plan, week 3" and two lines of text, differing only in their window frame style. Left: Mac style, three round dots at the top left (red, yellow, green), centred title, 16px rounded corners. Middle: Windows style, title left-aligned with a tiny app icon, three flat rectangular caption buttons at the top right (minimize, maximize, close), 8px corners. Right: Minimal style, left-aligned title, three small rounded-square monochrome icon buttons at the top right, 12px corners. Under each window a short label: "Mac", "Windows", "Minimal". Clean, restrained, hairline borders, soft shadows. No people, no logos, no sparkle icons.
```
