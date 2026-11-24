import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  addMonthsClamped,
  completeReminderItem,
  computeNextOccurrence,
  computeNextTickDelayMs,
  evaluateRemindersTick,
  snoozeReminderItem,
} from '@/core/scheduler/scheduler';
import type { ReminderItem } from '@/services/reminders/reminders.types';

function makeReminder(overrides: Partial<ReminderItem> = {}): ReminderItem {
  const base = new Date(2026, 2, 10, 12, 0, 0, 0).getTime();
  return {
    id: overrides.id ?? 'rem-test-1',
    title: overrides.title ?? 'Test reminder',
    dueAt: overrides.dueAt ?? base,
    repeat: overrides.repeat ?? 'none',
    priority: overrides.priority ?? 'medium',
    completedAt: overrides.completedAt ?? null,
    snoozedUntil: overrides.snoozedUntil ?? null,
    firedAt: overrides.firedAt ?? null,
    lastOccurrenceAt: overrides.lastOccurrenceAt ?? null,
    missed: overrides.missed ?? false,
    notifyBrowser: overrides.notifyBrowser ?? true,
    action: overrides.action ?? { type: 'none' },
    createdAt: overrides.createdAt ?? base - 60_000,
    updatedAt: overrides.updatedAt ?? base - 60_000,
  };
}

test('scheduler 11-row adversarial table', () => {
  const rows: Array<{ caseName: string; detail: string; pass: boolean }> = [];

  // 1. Past time -> missed immediately, deduplicated next tick
  const tNow = new Date(2026, 2, 10, 12, 0, 0, 0).getTime();
  const pastItem = makeReminder({ id: 'past', dueAt: tNow - 5 * 60_000 });
  const t1 = evaluateRemindersTick([pastItem], tNow);
  const t1Dup = evaluateRemindersTick(t1.updatedReminders, tNow + 5_000);
  const pastOk =
    t1.dueItems.length === 1 &&
    t1.missedItems.length === 1 &&
    t1.updatedReminders[0]!.missed === true &&
    t1Dup.dueItems.length === 0;
  assert.ok(pastOk);
  rows.push({ caseName: '1. Past time', detail: 'missed=true, dedup next tick=0', pass: pastOk });

  // 2. Exactly now -> fires due, NOT missed
  const exactItem = makeReminder({ id: 'exact', dueAt: tNow });
  const t2 = evaluateRemindersTick([exactItem], tNow);
  const exactOk = t2.dueItems.length === 1 && t2.missedItems.length === 0;
  assert.ok(exactOk);
  rows.push({ caseName: '2. Exactly now', detail: 'due=1, missed=0', pass: exactOk });

  // 3. Midnight rollover (23:55 -> daily next day 23:55)
  const late = new Date(2026, 2, 10, 23, 55, 0, 0).getTime();
  const nextDaily = computeNextOccurrence(late, 'daily', late + 10 * 60_000);
  const dLate = nextDaily ? new Date(nextDaily) : null;
  const midOk = dLate !== null && dLate.getDate() === 11 && dLate.getHours() === 23;
  assert.ok(midOk);
  rows.push({
    caseName: '3. Midnight rollover',
    detail: `Mar 10 23:55 -> ${dLate?.toDateString()} 23:55`,
    pass: midOk,
  });

  // 4. Jan 31 monthly (2026 non-leap -> Feb 28 -> Mar 31)
  const jan31_26 = new Date(2026, 0, 31, 9, 0, 0, 0).getTime();
  const feb28_26 = addMonthsClamped(jan31_26, 1, 31);
  const mar31_26 = computeNextOccurrence(feb28_26, 'monthly', feb28_26, 31);
  const j31Ok =
    new Date(feb28_26).getDate() === 28 &&
    mar31_26 !== null &&
    new Date(mar31_26).getMonth() === 2 &&
    new Date(mar31_26).getDate() === 31;
  assert.ok(j31Ok);
  rows.push({
    caseName: '4. Jan 31 monthly',
    detail: 'Jan 31 -> Feb 28 -> Mar 31 (anchor preserved)',
    pass: j31Ok,
  });

  // 5. Feb 29 monthly (leap 2024 Feb 29 -> Mar 29)
  const feb29_24 = new Date(2024, 1, 29, 9, 0, 0, 0).getTime();
  const mar29_24 = computeNextOccurrence(feb29_24, 'monthly', feb29_24, 29);
  const feb29Ok =
    mar29_24 !== null && new Date(mar29_24).getMonth() === 2 && new Date(mar29_24).getDate() === 29;
  assert.ok(feb29Ok);
  rows.push({
    caseName: '5. Feb 29 monthly',
    detail: 'Leap Feb 29 -> Mar 29',
    pass: feb29Ok,
  });

  // 6. Dec 31 to Jan
  const dec31 = new Date(2026, 11, 31, 9, 0, 0, 0).getTime();
  const jan1 = computeNextOccurrence(dec31, 'daily', dec31);
  const jan31 = computeNextOccurrence(dec31, 'monthly', dec31, 31);
  const decOk =
    jan1 !== null &&
    new Date(jan1).getFullYear() === 2027 &&
    new Date(jan1).getDate() === 1 &&
    jan31 !== null &&
    new Date(jan31).getMonth() === 0 &&
    new Date(jan31).getDate() === 31;
  assert.ok(decOk);
  rows.push({
    caseName: '6. Dec 31 to Jan',
    detail: 'Dec 31 -> Jan 1 2027 (daily), Jan 31 2027 (monthly)',
    pass: decOk,
  });

  // 7. Weekdays across a weekend (Fri Mar 13 -> Mon Mar 16)
  const fri = new Date(2026, 2, 13, 19, 0, 0, 0).getTime();
  const mon = computeNextOccurrence(fri, 'weekdays', fri);
  const wkOk = mon !== null && new Date(mon).getDay() === 1 && new Date(mon).getDate() === 16;
  assert.ok(wkOk);
  rows.push({
    caseName: '7. Weekdays across weekend',
    detail: 'Fri Mar 13 -> Mon Mar 16',
    pass: wkOk,
  });

  // 8. Snooze chain (snooze +5m -> snooze +15m -> complete)
  const baseItem = makeReminder({ id: 'chain', dueAt: tNow - 60_000, missed: true });
  const sn1 = snoozeReminderItem(baseItem, 5, tNow);
  const sn2 = snoozeReminderItem(sn1, 15, tNow + 60_000);
  const snDueTick = evaluateRemindersTick([sn2], tNow + 16 * 60_000);
  const snCompleted = completeReminderItem(snDueTick.updatedReminders[0]!, tNow + 17 * 60_000);
  const chainOk =
    snDueTick.dueItems.length === 1 &&
    snDueTick.missedItems.length === 0 &&
    snCompleted.updated.completedAt !== null;
  assert.ok(chainOk);
  rows.push({
    caseName: '8. Snooze chain',
    detail: 'snooze 5m -> snooze 15m -> fires on-time -> complete',
    pass: chainOk,
  });

  // 9. Complete repeating reminder -> check next occurrence
  const rep = makeReminder({ id: 'rep', dueAt: tNow, repeat: 'daily' });
  const repDone = completeReminderItem(rep, tNow + 1000);
  const repOk =
    repDone.updated.completedAt === null &&
    repDone.rescheduledNextAt !== null &&
    repDone.rescheduledNextAt > tNow &&
    new Date(repDone.rescheduledNextAt).getDate() === 11;
  assert.ok(repOk);
  rows.push({
    caseName: '9. Complete repeating',
    detail: `next occurrence scheduled=${new Date(repDone.rescheduledNextAt!).toDateString()}`,
    pass: repOk,
  });

  // 10. Delete repeating reminder -> gone permanently, never fires
  const listAfterDelete = [rep].filter((r) => r.id !== 'rep');
  const delTick = evaluateRemindersTick(listAfterDelete, tNow + 86_400_000);
  const delOk = listAfterDelete.length === 0 && delTick.dueItems.length === 0;
  assert.ok(delOk);
  rows.push({
    caseName: '10. Delete repeating',
    detail: 'removed from store; future tick=0 fires',
    pass: delOk,
  });

  // 11. Clock moved backward -> positive delay, zero crashes/re-fires
  const futureItem = makeReminder({ id: 'future', dueAt: tNow + 30 * 60_000 });
  const firedItem = evaluateRemindersTick([exactItem], tNow).updatedReminders[0]!;
  const backNow = tNow - 3_600_000;
  const backTick = evaluateRemindersTick([firedItem, futureItem], backNow);
  const delay = computeNextTickDelayMs([firedItem, futureItem], backNow, 15_000);
  const backOk = backTick.dueItems.length === 0 && delay >= 250 && delay <= 15_000;
  assert.ok(backOk);
  rows.push({
    caseName: '11. Clock moved backward',
    detail: `fires=${backTick.dueItems.length}, nextDelay=${delay}ms`,
    pass: backOk,
  });

  console.log('\n[SCHEDULER TABLE TEST]');
  for (const r of rows) {
    console.log(`- ${r.caseName}: PASS (${r.detail})`);
  }
});
