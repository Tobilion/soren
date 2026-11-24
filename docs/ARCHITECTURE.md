# Soren — Architecture (Stage A Complete: Phases 0–5)

Soren is a single-window, offline-first personal desktop workspace and modular toolbox built with React 19, TypeScript (`strict: true`), Vite 8, Tailwind CSS v4, Motion (`motion@12`), Radix UI, Zustand 5, and Zod 4. Stage A runs purely in the browser against typed mock services under `src/services/`; Stage B swaps those services for Electron IPC / SQLite / `node-pty` / native OS probes without modifying UI modules.

## Quick Start

```powershell
cd C:\Users\tobil\Desktop\Projects\soren
npm ci
npm run dev
```

Node requirement (`package.json` `engines`): `^20.19.0 || >=22.12.0` (`esbuild` pinned to `^0.28.0` for plain `npm ci` without `--legacy-peer-deps`).

Verification commands:

```powershell
npm run lint          # tsc --noEmit && eslint . && node scripts/check-boundaries.mjs
npm test              # Vitest pure logic & contract suite
npm run format:check  # Prettier formatting check
npm run build         # Production Vite bundle -> dist/
npm run e2e           # Headless Chromium suite (scripts/e2e/verify-soren.mjs; requires dev server on :3000)
```

## Runtime Layers

1. **Contract (`src/contract/`):** Zero-dependency TypeScript interfaces and Zod schemas (`AppDefinition`, `ToolDefinition`, `WindowChromeStyle`, `LayoutConfig`, `WorkspaceSnapshot`, `AppearanceSettings`, `StorageService`, `CommandService`, `NetworkPulseService`, `NotesQuickService`, `PlatformService`, `AiService`, `Result<T, ServiceError>`).
2. **Services (`src/services/`):** Dependency-injection container (`getServices()`, `setServices()`, `resetServices()`). Stage A registers 11 active `SorenServices` entries (`network` and `networkPulse` share one `MockNetworkService` singleton) plus `ai: undefined` and `useMockControlsStore` fault injection.
3. **Core (`src/core/`):** Framework-agnostic singletons and pure logic:
   - Registries & bridges: `registry.ts` (`appRegistry`, `toolRegistry`), `commands.ts`, `eventBus.ts`, `study/studyStatsProvider.ts`, `study/linkableEntities.ts`, `windowCloseGuard.ts`.
   - Search & commands: `search/searchIndex.ts`, `safety.ts` (`classifyCommandRisk`), `commandMatcher.ts`, `projectSlotResolver.ts`.
   - Ask, Scenes, Shortcuts, Scheduler, Clock: `skills/*`, `scenes/sceneStore.ts`, `shortcutDefaults.ts`, `storage.ts`, `clock.ts`, `scheduler/*`.
4. **UI Kit (`src/ui/`):** Three-layer CSS token system (`tokens.css` + `themes.json`), motion presets (`motion.ts`), semantic icons (`icons.tsx`), `DialGauge.tsx`, vendored folder card wrapper (`FolderCard.tsx`), and 16 Radix/token primitives under `src/ui/primitives/`.
5. **Shell (`src/shell/`):** Desktop environment:
   - `Desk/`: `Desktop.tsx`, `TopBar.tsx`, `Dock.tsx`, `dockStore.ts`, `dockKeyboard.ts`, `WindowManager.tsx`, `WindowFrame.tsx`.
   - `chrome/`: `WindowChrome.tsx` + `ChromeCaptionButtons.tsx` + `chromeStyles.ts` + `windowSettingsStore.ts` (`auto | mac | windows | minimal`).
   - `layout/`: `canvasInsets.ts` (single `CANVAS_INSETS` source), `layoutMath.ts`, `layoutStore.ts`, `workspaceSeeds.ts`, `workspaceActions.ts`, `workspaceMutations.ts`, `workspacePersistence.ts`.
   - `Home/`: Canvas 2D wordmark & particle loop (`HomeLayer.tsx`, `useHomeParticleLoop.ts`, `particleEngine.ts`, `homeCanvasHelpers.ts`), `AskBar.tsx`, `AnswerCardList.tsx`, `RiskConfirmCard.tsx`, `homeTelemetryStore.ts`.
   - `CommandPalette/`, `Notifications/`, `shortcuts/`, `Splash/` (`LogoReveal.tsx`), `theme/` (`ThemeEngine.ts`, `themeStore.ts`, `contrast.ts`).
6. **Modules (`src/modules/`):** 8 independent Apps (`notes`, `reminders`, `network`, `console`, `flashcards`, `toolbox`, `focus`, `settings`) wired via `registerAllApps()` and `startDailyAppSchedulers()`.
7. **Tools (`src/tools/`):** 8 standalone tools (`calculator`, `unit-converter`, `json-tool`, `base64-url`, `regex-tester` with `regexWorker.ts`, `color-picker`, `pomodoro`, `timer`) registered via `registerAllTools()`, usable inside Toolbox or pinned to the Dock as independent windows.
8. **Vendor (`src/vendor/`) & Gallery (`src/gallery/`):** Two Appendix B UI references (`glass-folder-cards.tsx`, `liquid-glass-logo-reveal.tsx`) showcased at `/gallery`.

## Enforced Architectural Boundaries

Enforced at lint time by `eslint.config.mjs` and `scripts/check-boundaries.mjs`:

1. **Service-interface rule:** UI components and core stores call `getServices()`, never `localStorage`, `child_process`, or OS APIs directly (exception: `RemindersWindow` and `NotificationsPage` read/request `window.Notification.permission` explicitly for browser notification opt-in).
2. **Module isolation:** `src/modules/<id>/*` may never import from sibling `src/modules/<other>/*`. Cross-app coordination goes through `eventBus`, `src/core/`, or `src/services/`.
3. **Chrome boundary:** Only `src/shell/` and `src/modules/settings/` may import `@/shell/chrome/*`. Other Apps and `src/tools/*` are blocked.
4. **Tools & UI isolation:** `src/tools/*` never imports `src/modules/*` or `src/shell/chrome/*`; `src/ui/*` never imports `src/shell/*`, `src/modules/*`, or `src/tools/*`; `Home` and `CommandPalette` never import `src/modules/*`.
5. **Single source constants:** Canvas top/bottom insets live in `src/shell/layout/canvasInsets.ts` (`36px` TopBar, `88px` Dock); default shortcuts in `src/core/shortcutDefaults.ts`; raw palette hex values in `src/ui/themes.json` and `src/ui/tokens.css`.
6. **One-live-WebGL rule:** `LogoReveal` explicitly disposes its WebGL2 context (`webglContextsAlive -> 0`) before `HomeLayer` mounts Canvas 2D.
7. **Outer rect invariance:** Changing `windows.style` changes `--chrome-height` (`36px` Mac/Minimal, `32px` Windows) and `--win-radius` without mutating persisted window `{ x, y, w, h }`.

## Discrepancies Found vs Prior `docs/ARCHITECTURE.md`

- **Prior header & install notes stale:** Prior doc still read `Phase 4` and instructed `npm ci --legacy-peer-deps`; `esbuild@^0.28.0` and `engines` are already fixed in `package.json`, and Phase 5 (`network`, `console`, `DialGauge`, shared `safety.ts` / `commandMatcher.ts`) was missing.
- **Registry claim vs actual `registerApp()`:** Prior doc stated `registry.ts` handles App registration `"with optional skills & suggestions"`. In actual code, `AppDefinition` has `skills?: AskSkill[]` (no `homeSuggestions` field), and `registerApp()` only validates `AppManifestSchema` and stores the App—it does not register `skills` or suggestions. Registration happens explicitly via `registerStarterSkills()` and `registerDefaultMockSuggestions()` in `src/modules/registerAll.ts`.
- **Unused storage key:** `STORAGE_KEYS.WALLPAPER_IMAGE` (`'wallpaper.image.v1'`) is declared in `src/core/storage.ts` but has zero callers in `src/`.
- **Stub AI section:** `SettingsWindow` (`src/modules/settings/Window.tsx`) still renders `<StubPage title="Local AI" phase={5} ... />` and `SorenServices.ai` defaults to `undefined`.
- **E2E script inventory:** Prior doc listed only `scripts/e2e/verify-soren.mjs`; `scripts/e2e/` actually contains 8 `.mjs` files (`_chromeHelper.mjs`, 5 `chrome-*.mjs` scripts, `verify-soren.mjs`).
