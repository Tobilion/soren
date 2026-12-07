# Agent Rules & Extension Guide for Soren

Any future coding agent modifying Soren must read this document and `docs/MODULE_CONTRACT.md` before writing code.

---

## 1. The 14 Hard Rules

1. **Service-interface rule:** UI calls `getServices()`, never `localStorage`, `child_process`, or OS APIs directly (the only direct browser API exceptions in Stage A are `window.Notification` permission checks inside `RemindersWindow` / `NotificationsPage` and WebAudio chime synthesis inside `timersRuntime`).
2. **Mock failures:** Every Stage A mock service must expose fault injection controls in **Settings -> Developer** (`useMockControlsStore`).
3. **Zero raw colors/sizes/fonts in components:** Only semantic `var(--...)` tokens inside `src/modules/`, `src/tools/`, and `src/shell/` (outside `chrome/` token calibration). Raw hex colors belong only in `src/ui/themes.json` and `src/ui/tokens.css`.
4. **Data-driven customization:** Themes, shortcuts, scenes, layouts, dock items, and chrome styles are persisted JSON data validated with Zod.
5. **Strict architectural boundaries (enforced by BOTH `eslint.config.mjs` AND `scripts/check-boundaries.mjs`):**
   - `src/modules/*` never import sibling `src/modules/*`.
   - Non-settings modules and `src/tools/*` never import `@/shell/chrome/*`.
   - `src/tools/*` never import `src/modules/*`.
   - `src/ui/*` never imports `src/shell/*`, `src/modules/*`, or `src/tools/*`.
   - Keep every non-vendor `.ts`/`.tsx` file modular and under `~400` lines (`DECISIONS.md` #25).
6. **Four UI states:** Every App and Tool must render `empty`, `loading` (`Skeleton`), `error` (`ErrorState` with retry + details), and populated states.
7. **Window suspension:** Minimized/closed/hidden windows stop intervals, polling (`subscribePulse` -> `suspendNetworkModule()`), and `requestAnimationFrame` loops immediately when `onSuspend`/`onDispose` fires.
8. **Compositor-only motion:** Animate only `transform` and `opacity`; honor `Full | Reduced | Off` and `prefers-reduced-motion`.
9. **Glass ladder:** Tier 0 solid, Tier 1 frosted, Tier 2 liquid (Dock, Command Palette, Splash/Folder overlays only; never arbitrary buttons/cards).
10. **Accessibility:** Full keyboard navigation, visible `--focus` rings, Radix ARIA roles, WCAG AA `>= 4.5:1` text contrast (`>= 3.0:1` UI chrome/glyphs), and `>= 32x32` CSS px hit targets (`data-hit-target`).
11. **Own branding:** Soren geometric mark (`src/shell/brand/soren-mark.svg.ts`) and wordmark; zero third-party OS logos.
12. **Honesty & verification:** Never claim a command, metric, or test passed unless you actually ran it; distinguish `RAN`, `MEASURED`, `READ`, and `NOT RUN`. Report discrepancies rather than hiding them.
13. **Scope guard:** Build only what the current task/phase specifies without adding unrequested features.
14. **Realistic context:** Use realistic Nigerian CS student data (Covenant University courses, Lagos networking, real local project names like `Oja`, `NetPulse`, `StudyFlash`, `Dream Kick`), never lorem ipsum.

---

## 2. Folder Map Summary

See `docs/FOLDER_MAP.md` for the full tree:
- `src/contract/` — Pure interfaces & Zod schemas.
- `src/core/` — Registries, safety/risk classifier, command matcher, scheduler, clock, search, skills, scenes, study bridges.
- `src/services/` — Service locator (`index.ts`), `*.types.ts`, `*.mock.ts`, and `mockControls/`.
- `src/ui/` — Tokens, motion, icons, `DialGauge`, `FolderCard`, 16 primitives.
- `src/shell/` — `Desk/`, `chrome/`, `layout/`, `Home/`, `CommandPalette/`, `Notifications/`, `shortcuts/`, `Splash/`, `theme/`.
- `src/modules/` — 12 isolated Apps (`notes`, `reminders`, `network`, `console`, `flashcards`, `toolbox`, `focus`, `settings`, `logs`, `launcher`, `ports`, `secrets`).
- `src/tools/` — 8 standalone Toolbox utilities (`calculator`, `unit-converter`, `json-tool`, `base64-url`, `regex-tester`, `color-picker`, `pomodoro`, `timer`).
- `src/vendor/` — Vendored Appendix B components.

---

## 3. Vendored File Rules (`src/vendor/`)

- **Do NOT edit, reformat, or lint-fix files inside `src/vendor/`.** (`eslint.config.mjs` explicitly ignores `src/vendor/**`.)
- Current exact status:
  - `src/vendor/glass-folder-cards.tsx` — **100% unmodified** (consumed via `src/ui/FolderCard.tsx`).
  - `src/vendor/liquid-glass-logo-reveal.tsx` — **Unmodified except for 1 logged export line at line 1119:** `export { GlassIconReveal };` (consumed via `src/shell/Splash/LogoReveal.tsx` and `src/gallery/GalleryPage.tsx`).
- Any color/style adaptation must be passed via React props (`tone`, `look`, `colors`) or a wrapper in `src/ui/` / `src/shell/`.

---

## 4. How to Add a New App or Tool

### Adding an App (`src/modules/<id>/`)
1. Pick an icon in `IconIdSchema` (`src/contract/app.ts`) and ensure `AppIcon` (`src/ui/icons.tsx`) renders it (or add a new Lucide mapping to both if introducing a new icon ID).
2. Create `src/modules/<id>/manifest.ts` exporting `AppManifest`.
3. Create `src/modules/<id>/Window.tsx` (props: `WindowProps`, obeying the 4 UI states) and optional `Widget.tsx`. Keep pure logic in `src/modules/<id>/logic/`.
4. Register the App inside `registerAllApps()` in `src/modules/registerAll.ts` via `registerApp({ id, manifest, Window, Widget?, commands?, lifecycle })`. **Note:** `registerApp` does NOT auto-register `AskSkill` or `HomeSuggestionProvider` items—register those explicitly in `src/modules/registerAll.ts` if needed.
5. **Required boundary config updates:** Add `<id>` to `moduleIds` in `eslint.config.mjs` AND `MODULE_IDS` in `scripts/check-boundaries.mjs`. (Missing this skips cross-module isolation enforcement for the new App!)
6. Check `dockStore.ts` (`DEFAULT_DOCK_ENTRIES`): newly registered Apps automatically append to the Dock tail on hydrate if not already listed (`computeDockLayout`).

### Adding a Tool (`src/tools/<id>/`)
1. Ensure its `icon` exists in `IconIdSchema` (`src/contract/app.ts`) and `AppIcon` (`src/ui/icons.tsx`).
2. Create `src/tools/<id>/logic.ts` (pure logic + unit tests) and `src/tools/<id>/<Name>Tool.tsx` accepting `ToolProps` (`{ toolId, isPoppedOut }`), optionally persisting history via `useToolHistory(toolId)` (`STORAGE_KEYS.TOOL_HISTORY`, max 20 items).
3. Add a `ToolDefinition` entry to `STARTER_TOOLS` in `src/tools/registerTools.ts` with `defaultSize`, `minSize`, and `pinnable: true`. `ToolboxWindow`, Dock pinning (`toolboxStore`), `ReminderFormPane` tool pickers, and `SearchIndex` discover it dynamically from `getAllTools()`.

---

## 5. Discrepancy Found vs Prior `docs/AGENTS.md`

- Prior `docs/AGENTS.md` mentioned only `eslint.config.mjs` for module isolation and omitted: (a) `scripts/check-boundaries.mjs` (which must also be updated when adding Apps and enforces `apps -> shell/chrome`, `tools -> modules`, `ui -> shell/modules/tools`, and stale `"Coming in Phase"` guards), (b) the exact `src/vendor/` export-line exception, and (c) instructions for adding Apps/Tools (`IconIdSchema` + `registerTools.ts`).
