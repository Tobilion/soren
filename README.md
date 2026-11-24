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
npm run e2e           # Headless Chromium verification (requires running dev server on port 3000)
```
