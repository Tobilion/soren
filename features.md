# Features Map

| Feature | Owner Files | Status |
|---|---|---|
| Core contracts & Zod schemas | `src/contract/*` | stable |
| Three-layer token & theme engine | `src/ui/tokens.css`, `src/ui/themes.json`, `src/shell/theme/*` | stable |
| WCAG contrast checker | `src/shell/theme/contrast.ts` | stable |
| Mock storage & network pulse services | `src/services/*` | stable |
| App registry & EventBus | `src/core/registry.ts`, `src/core/eventBus.ts` | stable |
| WindowManager (drag, 8-resize, snap, clamp, shortcuts) | `src/shell/Desk/WindowManager.tsx`, `WindowFrame.tsx`, `layoutMath.ts`, `layoutStore.ts` | stable |
| TopBar, Dock & Splash LogoReveal | `src/shell/Desk/TopBar.tsx`, `Dock.tsx`, `src/shell/Splash/LogoReveal.tsx` | stable |
| Settings App (Appearance, Developer, About, Stubs) | `src/modules/settings/*` | stable |
| Daily & Study Apps (Notes, Reminders, Flashcards, Focus, Toolbox) | `src/modules/{notes,reminders,flashcards,focus,toolbox}/*`, `src/tools/*` | stable (Stage A) |
| Diagnostics & Console (Network, Console) | `src/modules/{network,console}/*`, `src/services/{network,console}/*` | stable (Stage A) |
| Service Swap Guide & Mock Documentation | `docs/SERVICE_SWAP_GUIDE.md`, `docs/MOCK_DATA.md` | stable |
| UI Kit Primitives & `/gallery` | `src/ui/primitives/*`, `src/ui/DialGauge.tsx`, `src/gallery/GalleryPage.tsx` | stable |
