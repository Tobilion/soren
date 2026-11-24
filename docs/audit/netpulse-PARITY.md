# NetPulse — PARITY MATRIX (Stage B port source)

Method: every row is filled; `status` ∈ ported / adapted / redesigned / dropped-with-approval.
"P5"/"P7" below = PHASE 7 of the Soren 02 prompt (real Network engine).

## 1. Measurement & throughput (P7 engine)

| User-visible capability | Original behavior | Soren home (screen/command/setting) | Status | Test |
|---|---|---|---|---|
| Live speed test | Ookla `speedtest` CLI: `--format=jsonl --progress=yes --accept-license`, watch-mode timeouts (30 s stall / 150 s max runtime), `taskkill /PID /T /F` on cancel/timeout | P7 `NetworkService.runSpeedTest(onProgress)` in `src/engines/netpulse/` + Measure tab dial | adapted | `tests/test_partial.py`, `test_watchdog.py` (ported to Vitest characterization) |
| Download/upload Mbps, ping, loaded/idle latency, jitter, server labels | `ookla_parse.py` JSONL → final dict (avg per phase, `engine` name) | Same parser in Soren engine; `SpeedResult` shape per `MODULE_CONTRACT.md` | adapted | parse tests ported |
| Throughput units auto-scale | `bandwidth_to_mbps` → kbps/Mbps/Gbps display | same | adapted | units.test |
| Partial results | `PartialTestError` → downloaded/uploaded/latency so far + detail | same | adapted | test_partial.py |
| Failed test vs outage | distinct states; outages require 2+ independent targets | same (Soren: 2 independent targets, N≥2, hysteresis) | adapted | Phase 7 outage tests |

## 2. Outage detection (P7 engine)

| Capability | Original | Soren | Status | Test |
|---|---|---|---|---|
| Outage rule | `db.py` `classify_outage` — N consecutive failed cycles (default 2) | Same algorithm ported | adapted | outage-classification tests |
| Sleep/resume guard | `> 60_000 ms` sleep gaps ignored (Soren adds `powerMonitor` events) | adapted | same | suspend/resume gap test |
| Types | "local network down / ISP down / DNS only" classification where evidence allows | same | adapted |
| Hysteresis | recovery needs N pass ticks | same |

## 3. ISP-comparison & health (P7 engine)

| Capability | Original | Soren home | Status | Test |
|---|---|---|---|---|
| Health score + bands/weights | `insights.py` (`HEALTH_WEIGHTS`, `HEALTH_BANDS`, latency/loss/jitter bands, `WORSE_THAN_USUAL_RATIO`) | `src/engines/netpulse/insights.ts` | adapted | health math tests (test_insights.py) |
| Category dots (Gaming/Streaming) | Compatibility table in insights | same | adapted | |
| "Plan speed" progress bar | `settings.plan_speed_mbps` + `db.set_setting` | `NetworkSettings.planSpeed` via adapter | adapted | |

## 4. Storage logic (P7 engine)

| Capability | Original | Soren home | Status | Test |
|---|---|---|---|---|
| Samples (download/upload/latency/loss/jitter + server info) | `db.py` `measurements` table (sqlite3) | Soren SQLite `netpulse_samples` (+ retention/downsample, indexes — audit notes) | adapted | |
| Outages | `outages` table + `classify_outage` | adapted | |
| Failed tests | `failed_tests` table | adapted | |
| Settings rows | `settings` table (`plan_speed_mbps`) | adapted | |
| Retention policy | new in Soren (downsample > 30 days) | new — **decision item** for Tobi | new |

## 5. UI additions (Soren-style) — anything Stage A lacks (per `docs/audit/netpulse.md` §8)

- Surface skipped cycles (`skipped_runs`)
- Loss/jitter time series chart
- Custom date range (fixed 24h/7d/30d/All in original)

## 6. CLI / flags (P7)

| Capability | Original | Soren home | Status |
|---|---|---|---|
| CLI | `main.py once / watch --interval N / export / demo / serve` | Soren-side scheduler triggers these; `main.py` behavior ported (adapted) | adapted |
| Settings | `/api/settings` + `db` settings table | adapter → `NetworkSettings` | adapted |

## 7. Errors (P7)

| Capability | Original | Soren home | Status |
|---|---|---|---|
| Watchdog / rate-limit / rate-limit backoff | `db.py:365` latent bug (see audit) + RATE_LIMIT_BACKOFF_* env | adapted | bug logged (see `docs/audit/netpulse.md`) |

## 8. Test characterization to port (all)

pytest: `test_db.py`, `test_watchdog.py`, `test_partial.py`, `test_log_query.py`, `test_error_handling.py`, `test_live_sampler.py`, `test_insights.py`, `test_cloudflare_source.py` (port to Vitest).

## 9. Notes

- Licenses: Flask **BSD-3-Clause (VERIFIED)**, speedtest-cli **Apache-2.0 (VERIFIED)** — both fine.
- Speedtest CLI binary **not bundled** (license NOT VERIFIED) — detection: user setting + auto-detect (PATH, WinGet path) → fallback engine (NetPulse Python byte-counter / Cloudflare) — decided with Tobi during Phase 7.
