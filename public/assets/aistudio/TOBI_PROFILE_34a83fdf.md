# Tobi Jagun — Profile

Background only — no instructions to an AI here. For how to actually work with Tobi, see
`WORKFLOW.md` and `ENGINEERING_STANDARDS.md`. For strict coding-agent rules, see `AGENTS.md`.
For non-coding work, see `CORE_PREFERENCES.md`.

## Who I am

Tobiloba Jagun (Tobi). Entering third year of a 4-year Computer Science degree at Covenant
University, Nigeria (started 2024, expected 2028). Building a portfolio of standout projects
with a long-term aim of becoming a serious name in tech — Iron Man got me into this. No audience
yet; the work has to speak for itself.

Interned at VDT Communications (Aug–Sep 2025, one of Nigeria's leading broadband providers),
rotating across IT, Network Servicing, Customer Service, and Field Engineering — ERDs, IP
diagnostics (latency/packet-loss analysis), supporting infrastructure engineers. Returning for a
second stint July–August 2026.

Active in Model UN — represented Ecuador at CIMUN 26.

## Where I actually am, honestly

Most of what I've shipped so far is what I'd call "mostly vibecoded" — heavy AI assistance
without deep personal ownership of the underlying logic. I know that's the real gap between what
I've built and being an actual engineer, and closing it is my current priority: going deep on
the state machines and systems in my own biggest projects, building a consistent DSA habit, and
going properly deep on JavaScript/TypeScript internals and CS fundamentals rather than adding
more surface-level projects. Backend-leaning full-stack, likely specializing in AI/agent tooling,
is the direction I'm aiming toward.

## Skills

Day-to-day: JavaScript/TypeScript and Python (most projects below). Also Java and C++ from
coursework. Systems interests: computer architecture, digital logic, CPU pipelining. Coursework
spans Python, Java, databases, discrete structures, computer architecture, and systems analysis.

## What I've built (all on GitHub: github.com/Tobilion)

- **Portfolio** — tobiloba-jagun-portfolio.vercel.app. React 19 + TS + Vite + Tailwind v4,
  Framer Motion, Spline/Three.js. Bento-grid stack overview, a filterable projects hub with
  language tag pills, a bilingual English/Arabic toggle that flips the whole layout to RTL, a
  vertical academic timeline, and a live pulsing availability indicator.
- **Matchday Exchange** — my most feature-rich project. A 32-team knockout/league football
  simulation and prediction-market sportsbook, running fully client-side (React 19, TS, Vite,
  Tailwind 4). A tick-by-tick match engine drives live odds; full sportsbook with 1X2/BTTS/
  over-under/player markets, single and accumulator slips, Bet Builder, and mid-match cash out.
  Multi-club ownership, injury-aware 18-player squads, a multi-bid transfer market, a career
  layer with player development and promotion/relegation, a 14-game casino suite sharing one
  wallet, daily challenges and tipster leaderboards. Offline-first (localStorage), with an
  optional wallet/settlement server that makes the balance server-authoritative instead of
  client-editable. football-bet-simulator.vercel.app / matchday-exchange.vercel.app.
- **footysim** — the headless, tick-driven 11v11 football match engine underneath Matchday
  Exchange. 22 player agents plus the ball resolved from real pitch geometry and player
  attributes at the point of contact, not top-level probability rolls. Deterministic — seeded
  matches are byte-identical — and calibrated against real-world match statistics.
- **SportSim Pro** — a separate football management sim — sport-sim-three.vercel.app.
- **Dream Kick** — browser 3D football game, vanilla JS + Three.js, zero external assets,
  offline PWA — dream-kick.vercel.app. (Joke Kick was the earlier, simpler 2D canvas-based
  prototype before the 3D rebuild.)
- **Habitline** — habit tracker with streaks and a heatmap — habitline-chi.vercel.app.
- **StudyFlash** — full-stack spaced-repetition flashcards (React + Node + SQLite, offline sync).
- **Local Project Console** (npm-published as `local-project-console`) — a local, offline-first
  AI-assisted dev-command console: Node/Express + WebSocket + React, running dev commands via
  natural language through a multi-stage matching pipeline (pre-semantic → embedding → fuzzy →
  NLP → local router → fallback), with an optional AI mode. A layered safety model (blocklist →
  risk classifier → confirm gates → git checkpoints → sandboxing → SSRF guards), a CLI, and an
  Electron desktop app with auto-update. Originated from a tool built during the VDT internship
  called Netpulse, out of frustration forgetting commands on unreliable school wifi. Zero
  external API calls required.
- **V4 Knowledge Engine** — a local Node/React portfolio-and-AI-chat app under active
  development, with Ollama integration for local model-switching via a REST API.
- **NetPulse** — Python/Flask ISP performance tracker (local tool; the origin point for Local
  Project Console).
- **Log Analyzer** — Python security-log CLI with a React web companion —
  log-analyzer-blue-gamma.vercel.app.
- **InsightFlow** — desktop stock-analysis tool, Python + PySide6 (Qt) + Pandas + pyqtgraph. A
  guided three-step wizard pulls daily price history from Alpha Vantage through a strictly
  layered pipeline (network → SQLite cache → cleaning → analysis → charts), computing daily/log
  returns, 20-day rolling mean and volatility, max drawdown, and ±2σ anomaly flags — all pure,
  independently unit-tested Pandas/NumPy functions. Ships a bundled offline demo dataset so the
  full pipeline runs with no API key, signup, or network at all; every Alpha Vantage failure mode
  gets a typed exception with a user-facing hint instead of a traceback. 87 unit tests, none
  needing a network connection or display server.
- Plus: Duplicate File Analyzer (Python desktop tool).

## Hobbies and interests

Follows football. Reads manga/manhwa — One Piece, Solo Leveling, Blue Lock, Overgeared. Into
music. Also tech videos, comedies, and light fiction generally.

## Voice (for anything written as me)

This is the one place this voice is defined; other files point here. It covers public and
professional writing (README, bio, portfolio). For personal messages and emails, see
`MESSAGES_AND_EMAILS.md`.

Clear and understandable, knowledgeable yet real and friendly, serious logic behind every claim.
Short sentences. Simple words where possible. No exaggeration without backing — I'd rather show
real, working functionality than hype it.
