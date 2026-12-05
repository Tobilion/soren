// VERBATIM COPY of StudyFlash's server SM-2 implementation.
//
// Source: C:\Users\tobil\Desktop\Projects\StudyFlash\server\src\sm2.js
// Source repo commit: 3512f98c36cec24a2b64cbe6c96592ceed25be37
// Source file SHA-256: 821687F2BDFD3B7523A618DB141F4CD9EE2BAAB5A12AAAD43FE751CD824B699F
// Copied: 2026-12-05 for the Phase 9b parity test.
//
// This fixture exists only to compare scheduling results. It is not imported by
// application code and must not be edited to make the parity test pass: any
// divergence is recorded in docs/audit/studyflash-SM2-PARITY.md and escalated.
//
// SM-2 spaced repetition scheduling.

// rating: 0 = Again, 1 = Hard, 2 = Good, 3 = Easy
// Maps to SM-2 quality: Again=2 (fail), Hard=3, Good=4, Easy=5

export function applySm2(card, rating) {
  let { ease_factor: ef, interval, repetitions } = card;
  const quality = [2, 3, 4, 5][rating];

  if (quality < 3) {
    // Failure: reset repetitions, show again soon (10 min)
    repetitions = 0;
    interval = 10 / (60 * 24); // fraction of a day
  } else {
    repetitions += 1;
    if (repetitions === 1) interval = 1;
    else if (repetitions === 2) interval = 6;
    else interval = Math.round(interval * ef);
    if (rating === 1) interval = Math.max(1, Math.round(interval * 0.8)); // Hard penalty
  }

  ef = ef + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  ef = Math.max(1.3, ef);

  const due = new Date(Date.now() + interval * 24 * 60 * 60 * 1000);
  return {
    ease_factor: Math.round(ef * 100) / 100,
    interval,
    repetitions,
    due_date: due.toISOString().replace('T', ' ').slice(0, 19)
  };
}

// Preview-only: the resulting interval (in days) for each possible rating (0=Again..3=Easy),
// without mutating the card or persisting anything. Used to show "next review in X" under
// the rating buttons before the user picks one.
export function previewIntervals(card) {
  return [0, 1, 2, 3].map((rating) => applySm2(card, rating).interval);
}
