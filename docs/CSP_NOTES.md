# Electron Content Security Policy (CSP) Notes

Stage A runs on Vite dev/preview (`index.html`). When Stage B packages Soren inside an Electron `BrowserWindow`, apply the tightest CSP possible without breaking the verified browser APIs used in `src/`.

**Baseline invariant verified across `src/`:** Zero `eval()`, zero `new Function()` (verified across `safeCalc.ts`, `calculator/logic.ts`, and `commandMatcher.ts`), zero external HTTP/CDN font or asset fetches in the runtime app (`@fontsource/*` fonts are bundled locally into `dist/assets/`).

---

## 1. Directive-by-Directive Requirements & Exact Component Inventory

| CSP Directive | Stage B Minimum Required Value | Why & Exact Components Using It | Can It Be Eliminated? |
| --- | --- | --- | --- |
| `default-src` | `'self'` | Baseline offline-first lock; no remote origins needed | Keep `'self'` |
| `script-src` | `'self'` (**NO `'unsafe-eval'`, NO `'unsafe-inline'`**) | Pure ES module bundle + bundled Web Worker (`regexWorker`) | Already safe without `'unsafe-eval'` |
| `style-src` | `'self' 'unsafe-inline'` | **1) CSS variable mutation** via `document.documentElement.style.setProperty(...)` in `ThemeEngine.ts` and `windowSettingsStore.ts`.<br>**2) React inline `style={{ ... }}` attributes** across:<br>• `src/shell/Desk/Desktop.tsx`, `WindowManager.tsx`, `WindowFrame.tsx`<br>• `src/shell/chrome/WindowChrome.tsx`<br>• `src/ui/DialGauge.tsx` (CSS `transform: rotate(...)` needle + tick transforms)<br>• `src/modules/network/{MeasureTab,LatencySparkline,UptimeHeatmap}.tsx`<br>• `src/modules/notes/{NotesListPane,NotesListRow,NotesFolderTree,NotesContextMenu}.tsx`<br>• `src/modules/flashcards/{FlashcardsLibraryPane,FlashcardsReviewStage}.tsx`<br>• `src/modules/focus/Window.tsx`, `src/modules/settings/{AppearancePage,WindowsPage}.tsx`, `src/tools/color-picker/ColorPickerTool.tsx`<br>• `src/vendor/glass-folder-cards.tsx` & `src/vendor/liquid-glass-logo-reveal.tsx` | Not without refactoring dynamic window/virtual-list positioning (`x/y/w/h`, `top` offsets) and `DialGauge` transforms to CSSOM rules or `<canvas>` |
| `img-src` | `'self' data:` | **1) SVG `data:image/svg+xml` URLs** in `src/vendor/liquid-glass-logo-reveal.tsx` (`<img>` + CSS `maskImage: url("data:image/svg+xml;charset=utf-8,...")`).<br>**2) Base64 card images** validated by `sanitizeImageDataUrl()` (`/^data:image\/(png\|jpeg\|jpg\|webp\|gif\|svg\+xml);base64,.../`) in `src/modules/flashcards/logic/session.ts` & `FlashcardsModals.tsx`.<br>**3) Playwright test helper** (`e2e` screenshots only). | Keeping `'self' data:` is recommended because both Appendix B Splash and Flashcards card attachments depend on it |
| `worker-src` | `'self'` (verify Vite output; avoid `blob:` if not inlined) | **`src/tools/regex-tester/logic.ts` line 53:** `new Worker(new URL('./regexWorker.ts', import.meta.url), { type: 'module' })` runs untrusted user RegExp patterns off the main thread with a `250ms` `worker.terminate()` timeout guard.<br>In production `vite build`, this emits `dist/assets/regexWorker-*.js` (`0.62 kB`), served from `'self'` (or custom `app://` scheme in Electron). Fallback: `executeRegexSync` catches `Worker` construction failures. | Keep `'self'` (or custom Electron protocol `'app:'`); without it, Regex Tester loses ReDoS worker isolation |
| `font-src` | `'self'` | Bundled `@fontsource/inter`, `@fontsource/fraunces`, `@fontsource/jetbrains-mono` `.woff`/`.woff2` files in `dist/assets/` | Already self-hosted |
| `connect-src` | `'self'` (add `http://127.0.0.1:11434` ONLY if Stage B enables Renderer -> Ollama directly instead of Main IPC) | Stage A makes zero runtime `fetch()` calls. If `AiService` and `NetworkService` probes execute in Electron **Main** over IPC (recommended), Renderer `connect-src` stays strictly `'self'` | Keep `'self'` |
| `object-src` | `'none'` | No plugins/embeds | Keep `'none'` |

---

## 2. Graphics, SVG & Audio APIs Needed (Allowed Under `'self'`)

These do not require weakening `script-src`, but Electron Chromium flags / permissions / headless GPU configs matter:

1. **WebGL2 (`canvas.getContext('webgl2')` + GLSL `gl.createShader` / `gl.compileShader`):**
   - Used by `src/shell/Splash/LogoReveal.tsx` (`hasWebGL2Support()` probe) and `src/vendor/liquid-glass-logo-reveal.tsx` (`createRenderer` multi-pass shader pipeline).
   - If WebGL2 context creation fails or is disabled by a restrictive GPU policy, `LogoReveal` falls back cleanly to a CSS/Motion DOM mark reveal. Ensure Stage B disposes the WebGL2 context on splash completion (`webglContextsAlive -> 0`).
2. **HTML5 2D Canvas (`canvas.getContext('2d')`):**
   - `src/shell/Home/HomeLayer.tsx` + `homeCanvasHelpers.ts` (wordmark glyph alpha sampling + particle animation loop).
   - `src/vendor/glass-folder-cards.tsx` (noise texture generation via `putImageData` + `drawImage`).
   - `src/vendor/liquid-glass-logo-reveal.tsx` (offscreen SVG alpha bitmap rasterization; calls `getImageData`).
   - **Caution (`canvas` fingerprinting blockers):** Any Electron privacy hardening that blocks/taints `getImageData` will break `HomeLayer` wordmark sampling and `GlassIconReveal` shape masks. Ensure `'self'` same-origin 2D canvas readback works cleanly.
3. **Inline SVG + SVG Filter + `dangerouslySetInnerHTML`:**
   - `src/shell/Desk/Desktop.tsx` mounts `#soren-liquid-glass` (`<filter>` with `<feTurbulence>` + `<feDisplacementMap>`).
   - `src/shell/Desk/Dock.tsx` & `src/shell/Splash/LogoReveal.tsx` inject the static bundled `SOREN_MARK_SVG` via `dangerouslySetInnerHTML`.
   - `src/modules/notes/NotesEditorPane.tsx` renders Markdown HTML sanitized through `DOMPurify` (and `src/modules/flashcards/FlashcardsReviewStage.tsx` renders escaped inline Markdown via `renderFlashcardMarkdown`).
4. **WebAudio (`AudioContext` / `webkitAudioContext`):**
   - `src/services/focus/timersRuntime.ts` plays synthesized sine chimes for expired countdown timers (`catch` silently handles locked/headless audio contexts).

---

## 3. Recommended Stage B Electron CSP Header

```http
default-src 'self';
script-src 'self';
style-src 'self' 'unsafe-inline';
img-src 'self' data:;
font-src 'self' data:;
worker-src 'self';
connect-src 'self';
object-src 'none';
base-uri 'self';
frame-ancestors 'none';
```

`frame-ancestors` is only effective when delivered as an HTTP header — Chromium
ignores it in a `<meta>` CSP, so the meta policy in `index.html` omits it.


Note: In Stage B (`BrowserWindow` with `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`), use a custom Electron protocol (e.g. `app://soren` registered as standard + secure) so `worker-src 'self'` and `new URL('./regexWorker.ts', import.meta.url)` resolve identically to Vite's localhost origin.
