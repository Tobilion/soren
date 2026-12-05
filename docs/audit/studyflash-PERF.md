# Flashcards 10k-card review start (Phase 9e)

Status: **MEASURED** on 2026-12-05, Windows, Node `v24.18.0` (Vitest 5.1.0, serial perf config).

## What is measured

The exact in-memory path the **Study Scope** button executes in
`flashcardsStore.startSession`:

1. `buildStudySessionQueue(nodes, cards, ...)` with the whole course in scope,
   default limit 40, leech filter off, cram off.
2. `createStudySession({ queueIds, ... })`.

Both functions live in `src/modules/flashcards/logic/`. The fixture has 10,000
cards across 50 topics under one course. Two cases are measured so the scan cost
cannot hide behind the early-stop optimisation:

- **All due:** every card is due, so the queue stops after collecting `limit * 2`
  cards.
- **10 due:** only 10 cards are due, so the scan must visit all 10,000 cards.

SQLite `loadAll()` is not part of this budget: it runs when the Flashcards
window opens, before the user presses Study Scope.

## Method

`src/modules/flashcards/__tests__/flashcards.perf.test.ts` runs 30 iterations per
case and records each run with `performance.now()`. It reports median, p95 and
maximum and asserts the maximum is below the 500 ms acceptance budget.

Command:

```
npx vitest run --config vitest.perf.config.ts \
  src/modules/flashcards/__tests__/flashcards.perf.test.ts --reporter=verbose
```

## Numbers (RAN)

| Case | Median | p95 | Max | Budget |
|---|---:|---:|---:|---:|
| 10,000 cards, all due | 0.12 ms | 0.36 ms | 1.98 ms | < 500 ms |
| 10,000 cards, 10 due | 1.09 ms | 3.07 ms | 3.91 ms | < 500 ms |

The full perf suite (`npm run test:perf`) also passes with this file included.
