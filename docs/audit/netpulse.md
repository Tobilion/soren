# Soren Stage B Intake Audit — NetPulse

Sources: all paths absolute, read-only (`read`/`glob`/`grep`); nothing was run, written, or
modified. List of files read below. Pre-existing dirty state (from before this audit — no
files were touched by the audit): `git diff --stat` at audit time → `data/notification-history.json`
(+50), `data/user-profile.json` (+13/−2); commit `c8723eb` last touched `data/` and `server/`.

## 1. Entry points & runtime

| Item | Detail |
|---|---|
| CLI | `C:\Users\tobil\Desktop\Projects\netpulse\main.py` — subcommands `once` / `watch --interval N` / `export` / `demo` / `serve` (main.py:191–215) |
| Dashboard | `dashboard.py` — Flask; `app.run(host="127.0.0.1", port=5000)` (dashboard.py:183–188); routes `/api/data`, `/api/log`, `/api/insights`, `/api/settings`, `/api/speedtest/*` |
| GUI starter | `Play NetPulse.bat` — creates venv, runs `venv\Scripts\python.exe main.py serve`, opens `http://localhost:5000` |
| Python version | venv at `C:\Users\tobil\Desktop\Projects\netpulse\venv` — `venv\pyvenv.cfg`: `version = 3.14.4` (home `C:\Python314`). CLAUDE.md floor: 3.9+ |
| JS tools | `package.json` (`private`, v0.0.0, `type: module`); `tests/test_gauge_puppeteer.mjs` etc. via `npm test` (`node tests/test_gauge_puppeteer.mjs`) |

## 2. Dependencies (licenses VERIFIED where marked)

- Python `requirements.txt`: `speedtest-cli`, `flask` only (no setup.py/pyproject/poetry at root).
- Venv installed (from `venv/Lib/site-packages/*.dist-info/METADATA`):
  - `flask-3.1.3` — **License-Expression: BSD-3-Clause (VERIFIED)**
  - `speedtest_cli-2.1.3` — **License: Apache License, Version 2.0 (VERIFIED)**
  - `pytest-9.2.0`, `blinker`, `click`, `itsdangerous`, `jinja2`, `markupsafe`, `werkzeug`,
    `packaging`, `pluggy`, `pygments`, `pip` (stdlib-friendly, fine)
- JS: `package-lock.json` root → `@puppeteer/browsers 3.2.6` (Apache-2.0); `node_modules/` present.
- Root `package.json` has no `license` field — **NOT VERIFIED, private**.
- Native modules: **none** (pure Python + puppeteer-core).

## 3. Data storage (exact paths)

- Main DB: **`C:\Users\tobil\Desktop\Projects\netpulse\netpulse.db`** (file is live user data, git-ignored;
  WAL `-shm`/`-wal` expected during writes).
- Location logic (`db.py:14–24`): `NETPULSE_DB` env override, else `os.path.dirname(os.path.abspath(__file__)) + "netpulse.db"`.
- Tables (`db.py` SCHEMA, lines 29–105): `measurements`, `outages`, `failed_tests`, `settings`,
  `logger_errors`, `skipped_runs` (+ timestamp indexes). `init_db()` applies additive migrations (db.py:156–173).
- Settings rows: `settings` table (`plan_speed_mbps`, etc.).
- Backups: `C:\Users\tobil\Downloads\netpulse-backups\` (e.g. `netpulse.db.2026-11-07-1358`); noted in CLAUDE.md as
  CLI folder-move-sensitive ("Start in" path) — migrate that to a settings-driven path when porting.

## 4. Config & env

- No `.env` files (glob `*.env*` → none).
- `console.config.json` — Soren-console command registry: "start flask server", "run one measurement",
  "export data", "seed demo data", "watch network", "run tests".
- Env vars (grep): `NETPULSE_DB`, `NETPULSE_OOKLA_PATH`, `NETPULSE_LIVE_SOURCE`,
  `NETPULSE_MAX_JOB_SECONDS` (150), `NETPULSE_STALL_SECONDS` (30), `NETPULSE_HOME_COUNTRY`
  (default `Nigeria`), `NETPULSE_RATE_LIMIT_BACKOFF_SECONDS`/`_MAX_SECONDS`,
  `NETPULSE_ERROR_BANNER_THRESHOLD` (3).

## 5. Tests

- Python (pytest): `tests/test_db.py`, `test_watchdog.py`, `test_partial.py`, `test_log_query.py`,
  `test_error_handling.py`, `test_live_sampler.py`, `test_insights.py`, `test_cloudflare_source.py`.
  Run: `venv\Scripts\python.exe -m pytest tests/ -v` (CLAUDE.md "Tests" section).
- Node (puppeteer DOM): `tests/test_gauge_dom.mjs`, `test_gauge_puppeteer.mjs`, `test_ui_puppeteer.mjs`,
  `test_ui_failures_puppeteer.mjs`; screenshots in `tests/screenshots/`.
- Characterization (read): storage/query tests; watchdog + same-engine stats + IP masking (test_partial);
  JSONL parsing + failed-test split + privacy (test_partial); log filters/export + settings round-trip
  (test_log_query); outage classification + internal errors + rate-limit policy (test_error_handling);
  Ookla parser + engine selection (test_live_sampler); health-score math (test_insights); Cloudflare
  source (test_cloudflare_source). Node tests drive the gauge/UI with no network.

## 6. Reusable units → Soren engines (`src/engines/netpulse/`)

| File | Public API / purpose | Verdict | Notes |
|---|---|---|---|
| `logger.py` | `run_cycle`, `run_live_cycle`, `run_ping`, `_jitter_from_samples`, `_run_sampler_result` | **copy-as-is** | Pure measurement pipeline. |
| `db.py` | `init_db()`, `get_setting`/`set_setting`, stats queries, `classify_outage` | **copy-as-is** | SQLite logic; NetSOR F5+ gets its own storage table. |
| `insights.py` | `HEALTH_WEIGHTS`, `HEALTH_BANDS`, `LATENCY_BANDS`, `LOSS_BANDS`, `JITTER_BANDS`, `COMPATIBILITY`, `WORSE_THAN_USUAL_RATIO` | **copy-as-is** | Thresholds/vocabulary. |
| `ookla_parse.py` | `parse_ookla_line`, `bandwidth_to_mbps`, `labels_from_test_start`, `ookla_progress_event`, `result_to_final` | **copy-as-is** | Pure JSONL parsing. |
| `sources_base.py` | `LiveDataSource` interface, `PreStartError`, `PartialTestError`, `RateLimitedError`, `ForeignServerError`, `watchdog_seconds`, `home_country` | **copy-as-is** | Shared source contract. |
| `main.py` | CLI `once/watch/export/demo/serve` | **copy-as-is** (or a thin Soren-side scheduler replaces `watch` — see below) |
| `ookla_source.py` | `OoklaLiveSource`, `find_ookla_binary`, `_is_ookla_binary`, `ookla_version`, `kill_process_tree`, `mask_ip` | **adapt** | Hardcoded WinGet path (line 37–40) — Phase 7 uses settings + search list. |
| `live_sampler.py` | Engine selection (`SpeedtestCLILiveSource` fallback, Ookla first, Cloudflare on failure) | **adapt** | Phase 7 fallback engine plan. |
| `cloudflare_source.py` | `CloudflareLiveSource` | **adapt** | |
| `log_query.py` | log query/filters/CSV export, settings round-trip | **adapt** | Adapt to Soren SQLite storage. |
| `dashboard.py` | Flask app + routes (adapt) — Phase 7 replaces with `NetworkService` adapters | **adapt** | |

## 7. Dangers / latent bugs

- **Hardcoded paths:** `ookla_source.py:37–40` (`WINGET_OOKLA_PATH`), DB beside `db.py`.
- **Data-dir mismatch risk:** documented in CLAUDE.md gotchas (task-scheduler "Start in"); porting should
  go through a single `core/paths` module (Soren rule).
- **Latent NameError bug:** `db.py:365` uses `timedelta` in `count_recent_internal_errors()` but `timedelta`
  is not imported (imports at db.py:8–11). No callers today — dead code; flag for Tobi.
- **Secrets in repo:** grep `API_KEY|SECRET|TOKEN|PASSWORD|passwd|api_key|password` → README.md:114
  ("enter your Windows password" — doc text) and a CSS comment. **No secrets/keys found.**
- Data-bias note: `Nigeria` default home country (fine for Tobi).

## 8. UI additions to port (Phase 7)

- Surface skipped cycles (`skipped_runs` table is recorded via `/api/errors` but UI shows only the banner).
- Show internal-error details (`/api/errors` has `errors[]`; UI uses title/count).
- Loss/jitter time series (Trends charts are speed + latency(ping) + hourly; loss/jitter per-row in Log modal).
- Custom date ranges (dashboard uses fixed 24h/7d/30d/All).
- Banner variants for rate-limit/skipped states.

## 9. Files read (39)

Root: `CLAUDE.md`, `README.md`, `requirements.txt`, `package.json`, `console.config.json`, `main.py`,
`dashboard.py`, `logger.py`, `db.py`, `insights.py`, `live_sampler.py`, `sources_base.py`,
`ookla_source.py`, `ookla_parse.py`, `cloudflare_source.py`, `log_query.py`, `Play NetPulse.bat`,
`venv\pyvenv.cfg`, `venv\Lib\site-packages\flask-3.1.3.dist-info\METADATA`,
`venv\Lib\site-packages\speedtest_cli-2.1.3.dist-info\METADATA`, `package-lock.json`.
Data dirs: `C:\Users\tobil\Downloads\netpulse-backups` (listed), `venv/`, `venv/Lib/`, `venv/Lib/site-packages/`,
`tests/`, `tests/screenshots/`.

## 10. Phase 7 porting notes

- Soren engine target: `src/engines/netpulse/` — keep the Python logic as-is where possible; Soren repo
  is TS, so use `ts2py`-free faithful rewrites where needed (the module must run in Electron main/utility).
- Speedtest engine: Ookla CLI (found at the WinGet path — verified 1.2.0.84 installed, see
  `docs/STAGE_B_PLAN.md` license note) or fallback to NetPulse's Python byte-counter / Cloudflare engine.
