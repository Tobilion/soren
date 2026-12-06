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
| Again interval | 80 | Failure schedules `10 min` (`0.006944 d`) | First failure schedules the `1 min` learning step (`0.0007 d`, 60.48 s) | Legacy is correct for parity; Soren implements learning steps. |
| Hard policy | 78 | `repetitions += 1`, interval `max(1, round(interval × EF × 0.8))` | Sub-day cards get `0.5 d`; otherwise `max(ceil(interval), round(interval × 1.2))` | Legacy is correct for parity; Soren's Hard is a different policy. |
| Hard sub-day reset | 30 | Repetitions continue (`2 → 3`, `4 → 5`) | Repetitions restart at `1` when `interval < 1 d` | Legacy is correct for parity. Soren treats a sub-day card as new. |
| First/second review | 5 | Repetition 1 is always `1 d`, repetition 2 is always `6 d` | Good keeps a larger existing interval (e.g. `6 d` instead of `1 d`) | Legacy is correct for parity. |
| Good growth guard | 22 | May schedule a shorter interval (e.g. `1 d`) | Enforces at least `previous interval + 1 d` (e.g. `2 d`) | Legacy is correct for parity; Soren adds a safety floor. |
| Easy bonus | 76 | No Easy bonus; repeats the Good growth rule | Adds `4 d` / `8 d` floors and multiplies later growth by `1.3` | Legacy is correct for parity; Soren's Easy is intentionally more generous. |

Ease-factor rounding (legacy 2 decimals, Soren 3 decimals) is implemented but did not
produce a divergence in this matrix because every generated EF remains representable
at 2 decimals. It remains a difference to keep in mind for arbitrary input values.

## Phase 9f decision support

The 261 divergent rows are partitioned below so the counts add to 261. A row can
still be affected by more than one cause; the **affected** column counts every row
where that cause is present, so it can overlap and sum to more than 261. Primary
attribution order: rating-scale EF, repetition reset, first/second review, then
growth policy. No scheduling code was changed for this section.

| Group | Primary rows | Affected rows | What differs |
|---|---:|---:|---|
| Rating scale/mapping | 64 | 64 | Again quality 2 (legacy) vs 1 (Soren) changes the EF delta from -0.32 to -0.54. |
| First-review rules | 5 | 5 | Good on repetitions 0 with an existing 6-day interval: legacy resets to 1 day; Soren keeps 6. |
| Interval rounding | 0 | 0 | Both use `Math.round` for growth. EF precision differs (2 vs 3 decimals) but no matrix row exposes it. |
| Ease floor/ceiling | 0 | 0 | Both clamp at 1.3 and have no upper ceiling; no row diverges on EF alone. |
| Lapse handling | 46 | 110 | All 80 Again rows use 10 min (legacy) vs the 1/10 min learning ladder (Soren); 30 Hard sub-day rows reset repetitions in Soren but not legacy. |
| Date/time handling | 0 | 0 | 261 rows have a due-date difference, but every one also has an interval difference; 0 due-only rows. |
| Other: Hard policy | 48 | 78 | Legacy grows by `round(interval x EF x 0.8)`; Soren uses `max(ceil(interval), round(interval x 1.2))` or 0.5 day. |
| Other: Good growth guard | 22 | 22 | Soren enforces at least previous interval + 1 day; legacy may repeat or shrink. |
| Other: Easy bonus | 76 | 76 | Soren adds 4/8-day floors and x1.3 growth; legacy treats Easy like Good. |
| **Total** | **261** | - | |

### Rating scale/mapping (64 primary, 64 affected)

- **Example 1:** EF 2.5, interval 1 day, repetitions 2, **Again**.
  Legacy: EF 2.18, interval 10 min, repetitions 0.
  Soren: EF 1.96, interval 0.0007 day (60.48 s), repetitions 0.
- **Example 2:** EF 1.7, interval 0, repetitions 4, **Again**.
  Legacy: EF 1.38, interval 10 min, repetitions 0.
  Soren: EF 1.30 (1.16 clamped), interval 0.0007 day, repetitions 0.
- **Textbook:** both apply the textbook EF formula. The four-button to quality
  mapping is an application convention, not part of SM-2. Legacy's Again=2 follows
  the classic "failed recall = 2" convention; Soren's Again=1 is harsher.
- **Recommendation:** use the legacy mapping for imported cards if EF continuity
  matters; otherwise keep Soren's mapping and accept lower EFs after lapses.

### First-review rules (5 primary, 5 affected)

- **Example 1:** EF 1.3, interval 6 days, repetitions 0, **Good**.
  Legacy: EF 1.3, interval 1 day, repetitions 1.
  Soren: EF 1.3, interval 6 days, repetitions 1.
- **Example 2:** EF 2.8, interval 6 days, repetitions 0, **Good**.
  Legacy: EF 2.8, interval 1 day, repetitions 1.
  Soren: EF 2.8, interval 6 days, repetitions 1.
- **Textbook:** legacy matches. SM-2's first successful review is always 1 day,
  regardless of the interval already on the card. Soren keeps a larger existing
  interval.
- **Recommendation:** legacy for imported cards.

### Interval rounding (0 primary, 0 affected)

- No row in the 261 diverges on rounding. Both implementations use `Math.round`
  for interval growth.
- Legacy stores EF at 2 decimals; Soren stores 3. The generated EFs are exact at
  2 decimals, so the difference is latent rather than observed. It can only
  compound after several further reviews; no example is claimed from this matrix.
- **Textbook:** `round(interval x EF)` in both. The textbook does not specify a
  storage precision; 3 decimals is closer to the unrounded formula.
- **Recommendation:** no change.

### Ease floor/ceiling (0 primary, 0 affected)

- No row diverges on EF alone. Both clamp at 1.3 and neither imposes an upper
  ceiling. For example, EF 1.3 with Again stays 1.3 in both engines, and EF 2.8
  with Easy becomes 2.9 in both.
- **Textbook:** floor 1.3, no ceiling. Both match.
- **Recommendation:** no change.

### Lapse handling (46 primary, 110 affected)

- **Example 1:** EF 1.3, interval 1 day, repetitions 2, **Again**.
  Legacy: EF 1.3, interval 10 min, repetitions 0.
  Soren: EF 1.3, interval 0.0007 day (60.48 s), repetitions 0.
- **Example 2:** EF 2.5, interval 0, repetitions 2, **Hard** (sub-day reset).
  Legacy: EF 2.36, interval 1 day, repetitions 3.
  Soren: EF 2.36, interval 0.5 day, repetitions 1.
- **Textbook:** neither. SM-2 resets repetitions and schedules 1 day after a
  failure; legacy uses 10 min; Soren uses a 1 min then 10 min learning ladder.
  Both are Anki-style sub-day relearning, not textbook SM-2.
- **Recommendation:** legacy for imported cards if continuity matters. Note that
  all 80 Again rows carry the 10 min vs 1 min difference; 64 of them also carry
  the rating-scale EF difference.

### Date/time handling (0 primary, 0 affected)

- The harness compared `dueAt` for all 320 rows. 261 rows have a due-date
  difference, but all 261 also have an interval difference; **0 rows differ on
  due date alone**. For rows with the same interval, due dates match exactly.
- Legacy writes UTC `YYYY-MM-DD HH:MM:SS` (whole seconds); Soren stores rounded
  epoch milliseconds. For intervals of 1 day or more the result is identical;
  sub-minute intervals can differ by less than a second because legacy truncates
  to seconds.
- **Textbook:** SM-2 does not specify a storage format. Both are equivalent for
  the scheduling rules above.
- **Recommendation:** no change. `parseLegacyDate` already treats the legacy
  string as UTC.

### Other: Hard policy (48 primary, 78 affected)

- **Example 1:** EF 2.5, interval 6 days, repetitions 2, **Hard**.
  Legacy: EF 2.36, interval 12 days, repetitions 3.
  Soren: EF 2.36, interval 7 days, repetitions 3.
- **Example 2:** EF 1.7, interval 1 day, repetitions 2, **Hard**.
  Legacy: EF 1.56, interval 2 days, repetitions 3.
  Soren: EF 1.56, interval 1 day, repetitions 3.
- **Textbook:** neither. SM-2 has no Hard modifier; growth is
  `round(interval x EF)`. Legacy's x0.8 penalty is non-textbook but closer to
  textbook growth than Soren's x1.2 policy.
- **Recommendation:** legacy for imported cards.

### Other: Good growth guard (22 primary, 22 affected)

- **Example 1:** EF 1.3, interval 1 day, repetitions 2, **Good**.
  Legacy: EF 1.3, interval 1 day, repetitions 3.
  Soren: EF 1.3, interval 2 days, repetitions 3.
- **Example 2:** EF 2.5, interval 0.006944 day (10 min), repetitions 2, **Good**.
  Legacy: EF 2.5, interval 0 days (due immediately), repetitions 3.
  Soren: EF 2.5, interval 2 days, repetitions 3.
- **Textbook:** legacy matches `round(interval x EF)`; Soren's
  "previous interval + 1 day" floor deviates.
- **Recommendation:** legacy for exact continuity, or keep the guard as a
  deliberate safety policy and document it as non-textbook.

### Other: Easy bonus (76 primary, 76 affected)

- **Example 1:** EF 2.5, interval 6 days, repetitions 2, **Easy**.
  Legacy: EF 2.6, interval 15 days, repetitions 3.
  Soren: EF 2.6, interval 20 days, repetitions 3.
- **Example 2:** EF 2.5, interval 0, repetitions 0, **Easy**.
  Legacy: EF 2.6, interval 1 day, repetitions 1.
  Soren: EF 2.6, interval 4 days, repetitions 1.
- **Textbook:** legacy matches because it treats Easy like Good (1 day, 6 days,
  then `round(interval x EF)`); Soren's 4/8-day floors and x1.3 growth are a
  deliberate extension.
- **Recommendation:** legacy for imported cards.

### Textbook SM-2 reference

The textbook algorithm (Wozniak, 1990) is:

1. Quality `q` is 0..5. If `q < 3`, reset repetitions and schedule 1 day.
2. If `q >= 3`, increment repetitions and use 1 day for repetition 1, 6 days for
   repetition 2, then `round(previous interval x EF)`.
3. `EF' = EF + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)`, floored at 1.3, with no
   upper ceiling.

The four labels Again/Hard/Good/Easy are not part of SM-2. Mapping them to `q`
is an application decision, which is why the rating-scale group cannot be
settled by the textbook alone.

### Overall recommendation

No scheduling code changed in Phase 9f. For exact continuity with Tobi's
StudyFlash history, the least destructive option is a per-card scheduler flag:
imported cards follow the legacy policy while native Soren cards keep Soren's
policy. If a single policy is preferred, port the legacy policy, because it
matches the textbook on first/second review and Good growth and preserves the
intervals Tobi has already seen. Keeping Soren's policy is valid only if the
rescheduling differences above are acceptable.

## Imported scheduling fields (Phase 9f test)

`src/main/flashcards/importManager.test.ts` asserts that the reviewed import
stores the source values unchanged: card 1 keeps EF 2.5, interval 6 days,
repetitions 2 and due `2026-01-15T12:00:00Z`; card 2 keeps EF 2.3, interval
1 day, repetitions 1 and the same due instant. A call to `reviewCardSM2` on the
loaded card does not mutate the stored row; only an explicit save changes it.

## Conclusion

The two engines are **not numerically interchangeable**. For the same starting card
and rating, Soren's engine can schedule a materially different next review. The legacy
fixture is a faithful copy, so these are real engine differences, not fixture damage.
No behaviour was changed on either side to hide them.

**Needs decision (Tobi):** choose one of these directions before claiming StudyFlash
parity:

1. Keep Soren's current engine (status quo). Imported cards retain their imported
   `easeFactor` / `intervalDays` / `repetitions` / `dueAt`, but their next rating follows
   Soren's policy.
2. Port StudyFlash's legacy policy into the shared engine for exact continuity. This
   changes Soren's native scheduling, learning steps, Easy bonus and existing tests.
3. Add an explicit per-card `scheduler` flag so imported cards follow legacy rules and
   native cards keep Soren rules. This is a larger product decision, not implemented.

Until that decision, Phase 9 reports parity as documented rather than achieved. The
Phase 9f regroup above gives the per-group textbook verdict and recommends the per-card
flag as the least destructive path.
