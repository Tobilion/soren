# Soren

Soren is a calm, offline-first personal desktop workspace built with React 19, TypeScript, Vite, Tailwind CSS v4, Radix UI, Motion, Zustand, and Zod.

## Requirements

- **Node.js**: `^20.19.0 || >=22.12.0` (matches Vite 8 engine constraint)
- **npm**: `>=10.0.0`

## Setup (Windows PowerShell)

```powershell
cd C:\Users\tobil\Desktop\Projects\soren
npm ci
npm run dev
```

Open `http://localhost:3000`.

## Scripts

```powershell
npm run lint          # tsc --noEmit + eslint + architectural boundary checks
npm test              # Vitest pure logic & contract suites
npm run format:check  # Prettier formatting check
npm run build         # Production Vite bundle
npm run dist          # Vite + main/preload bundles + unsigned NSIS installer in release\
npm run test:perf     # Serial timing-sensitive benchmarks (one worker)
npm run e2e           # Headless Chromium verification (requires running dev server on port 3000)
```

## Windows launchers (no admin required)

All launchers quote paths with spaces, write one line to `logs\launcher.log`, and
`pause` on failure so an error is visible when double-clicked.

| File | What it does |
|---|---|
| `start-soren.bat` | Opens the desktop app. Uses `release\win-unpacked\Soren.exe` when present; otherwise checks Node, runs `npm ci` only if `node_modules` is missing, then `npm run electron`. |
| `start-soren-web.bat` | Starts Vite (`npm run dev`) and opens `http://localhost:3000` once the port answers. |
| `build-soren.bat` | `npm ci` → `npm run lint` → `npm test` → `npm run build` → `npm run dist`. |
| `scripts\make-shortcut.ps1` | Creates a Desktop shortcut to the packaged app (run with `powershell -ExecutionPolicy Bypass -File scripts\make-shortcut.ps1`). |

The NSIS installer is per-user (`perMachine: false`) and unsigned — Windows
SmartScreen will warn on first run. See `docs/SECURITY.md`.
