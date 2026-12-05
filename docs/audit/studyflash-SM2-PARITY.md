# StudyFlash SM-2 parity report (Phase 9b)

Status: **divergences measured and documented; Needs decision (Tobi)**. The legacy
fixture was not edited.

## Provenance

| Item | Value |
|---|---|
| Legacy source | `C:\Users\tobil\Desktop\Projects\StudyFlash\server\src\sm2.js` |
| StudyFlash commit | `3512f98c36cec24a2b64cbe6c96592ceed25be37` |
| Source SHA-256 | `821687F2BDFD3B7523A618DB141F4CD9EE2BAAB5A12AAAD43FE751CD824B699F` |
| Soren fixture | `test/fixtures/legacy-sm2.js` (verbatim copy with provenance header) |
| Shared engine | `src/engines/studyflash/sm2.ts` (only runtime SM-2 implementation) |
| Harness | `src/engines/studyflash/sm2.parity.test.ts` |

The fixture is excluded from application imports; only the parity test imports it.

## Method

- 320 generated inputs: 5 ease factors (`1.3, 1.7, 2.3, 2.5, 2.8`) × 4 intervals
  (`0, 10 min, 1 day, 6 days`) × 4 repetition counts (`0, 1, 2, 4`) × 4 ratings
  (`Again, Hard, Good, Easy`).
- `Date.now()` was fixed to `2026-01-15T12:00:00Z`; legacy due dates were compared as UTC.
- Compared fields: ease factor, interval days, repetitions, and due date. Due-date
  arithmetic was separately checked against `now + round(interval × 86400 s)`.
- Every row whose ease factor, interval, or repetitions differ is assigned at least
  one cause. The test fails if a divergence is unclassified or if a claimed cause
  class is not exercised by the matrix.

## Result

| Measure | Result |
|---|---|
| Generated inputs | 320 |
| Exact matches | 59 |
| Divergent rows | 261 |
| Unclassified divergences | 0 |
| Again rows divergent | 80 / 80 |
| Hard rows divergent | 78 / 80 |
| Good rows divergent | 27 / 80 |
| Easy rows divergent | 76 / 80 |

Divergence causes (a row can have more than one):

| Cause | Rows | Legacy example | Soren example | Which is correct? |
|---|---:|---|---|---|
| Again quality map | 64 | Rating Again uses quality `2`; EF falls by `0.32` | Rating Again uses quality `1`; EF falls by `0.54` | Legacy is authoritative for StudyFlash continuity. Soren's map is a deliberate deviation. |
| Again interval | 80 | Failure schedules `10 min` (`0.006944 d`) | First failure schedules the `1 min` learning step (`0.000694 d`) | Legacy is correct for parity; Soren implements learning steps. |
| Hard policy | 78 | `repetitions += 1`, interval `max(1, round(interval × EF × 0.8))` | Sub-day cards get `0.5 d`; otherwise `max(ceil(interval), round(interval × 1.2))` | Legacy is correct for parity; Soren's Hard is a different policy. |
| Hard sub-day reset | 30 | Repetitions continue (`2 → 3`, `4 → 5`) | Repetitions restart at `1` when `interval < 1 d` | Legacy is correct for parity. Soren treats a sub-day card as new. |
| First/second review | 5 | Repetition 1 is always `1 d`, repetition 2 is always `6 d` | Good keeps a larger existing interval (e.g. `6 d` instead of `1 d`) | Legacy is correct for parity. |
| Good growth guard | 22 | May schedule a shorter interval (e.g. `1 d`) | Enforces at least `previous interval + 1 d` (e.g. `2 d`) | Legacy is correct for parity; Soren adds a safety floor. |
| Easy bonus | 76 | No Easy bonus; repeats the Good growth rule | Adds `4 d` / `8 d` floors and multiplies later growth by `1.3` | Legacy is correct for parity; Soren's Easy is intentionally more generous. |

Ease-factor rounding (legacy 2 decimals, Soren 3 decimals) is implemented but did not
produce a divergence in this matrix because every generated EF remains representable
at 2 decimals. It remains a difference to keep in mind for arbitrary input values.

## Conclusion

The two engines are **not numerically interchangeable**. For the same starting card
and rating, Soren's engine can schedule a materially different next review. The legacy
fixture is a faithful copy, so these are real engine differences, not fixture damage.
No behaviour was changed on either side to hide them.

**Needs decision (Tobi):** choose one of these directions before claiming StudyFlash
parity:

1. Keep Soren's current engine (status quo). Imported cards retain their imported
   `easeFactor` / `intervalDays` / `repetitions`, but their next rating follows Soren's
   policy.
2. Port StudyFlash's legacy policy into the shared engine for exact continuity. This
   changes Soren's native scheduling, learning steps, Easy bonus and existing tests.
3. Add an explicit per-card `scheduler` flag so imported cards follow legacy rules and
   native cards keep Soren rules. This is a larger product decision, not implemented.

Until that decision, Phase 9 reports parity as documented rather than achieved.
