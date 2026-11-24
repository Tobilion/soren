import assert from 'node:assert/strict';
import { test } from 'vitest';
import { format } from 'date-fns';
import { parseWhenInput } from '@/modules/reminders/logic';

test('parseWhenInput handles >=42 natural-language, edge, and ambiguity phrases cleanly', () => {
  // Base: Tue Mar 10 2026 18:00 (6pm) so past-today phrases like "5pm" can also be tested
  const base6pm = new Date(2026, 2, 10, 18, 0, 0, 0).getTime();

  const cases: Array<{
    input: string;
    baseMs?: number;
    check: (res: ReturnType<typeof parseWhenInput>) => boolean;
    expectedDesc: string;
  }> = [
    {
      input: 'tomorrow 9am pay data bundle',
      check: (r) =>
        new Date(r.dueAt).getDate() === 11 &&
        new Date(r.dueAt).getHours() === 9 &&
        r.title === 'Pay data bundle',
      expectedDesc: 'Mar 11 09:00',
    },
    {
      input: 'next friday review lab',
      check: (r) => new Date(r.dueAt).getDay() === 5 && r.dueAt > base6pm,
      expectedDesc: 'Upcoming Friday 09:00',
    },
    {
      input: 'tonight read CSC 301',
      check: (r) => new Date(r.dueAt).getHours() === 21 && new Date(r.dueAt).getDate() === 10,
      expectedDesc: 'Today 21:00',
    },
    {
      input: 'in 2 hours stretch',
      check: (r) => Math.abs(r.dueAt - (base6pm + 120 * 60_000)) < 2_000,
      expectedDesc: '+120m (20:00)',
    },
    {
      input: 'every weekday at 8 morning focus',
      check: (r) => r.repeat === 'weekdays' && new Date(r.dueAt).getHours() === 8,
      expectedDesc: 'weekdays 08:00',
    },
    {
      input: 'every 2 days water desk plant',
      check: (r) =>
        typeof r.repeat === 'object' &&
        'everyMinutes' in r.repeat &&
        r.repeat.everyMinutes === 2880,
      expectedDesc: 'every 2 days (2880m)',
    },
    {
      input: '5pm check server',
      check: (r) =>
        new Date(r.dueAt).getDate() === 11 &&
        new Date(r.dueAt).getHours() === 17 &&
        Boolean(r.ambiguityNote),
      expectedDesc: 'Next day 17:00 + ambiguity note',
    },
    {
      input: 'Dec 25 holiday call',
      check: (r) => new Date(r.dueAt).getMonth() === 11 && new Date(r.dueAt).getDate() === 25,
      expectedDesc: 'Dec 25 09:00',
    },
    {
      input: '9 submit report',
      check: (r) =>
        Boolean(r.ambiguityNote) &&
        new Date(r.dueAt).getHours() === 9 &&
        new Date(r.dueAt).getDate() === 11,
      expectedDesc: 'Ambiguity note + Mar 11 09:00',
    },
    {
      input: 'at noon eat lunch',
      check: (r) => new Date(r.dueAt).getHours() === 12 && new Date(r.dueAt).getMinutes() === 0,
      expectedDesc: '12:00',
    },
    {
      input: 'asdfghjkl !@@#',
      check: (r) => Number.isFinite(r.dueAt) && r.dueAt >= base6pm && Boolean(r.ambiguityNote),
      expectedDesc: 'Fallback +30m + note',
    },
    {
      input: '',
      check: (r) => Number.isFinite(r.dueAt) && r.title === 'Untitled reminder',
      expectedDesc: 'Safe default Untitled',
    },
    {
      input: '🚀🎉🔥',
      check: (r) => Number.isFinite(r.dueAt) && r.title.includes('🚀'),
      expectedDesc: 'Emoji preserved safely',
    },
    {
      input: 'x'.repeat(2500),
      check: (r) => Number.isFinite(r.dueAt) && r.title.length <= 240,
      expectedDesc: 'Bounded length <=240',
    },
    {
      input: 'yesterday 5pm missed sync',
      check: (r) => r.isPast === true && new Date(r.dueAt).getDate() === 9,
      expectedDesc: 'Mar 9 17:00 (past)',
    },
    {
      input: 'every 30m hydrate',
      check: (r) =>
        typeof r.repeat === 'object' && 'everyMinutes' in r.repeat && r.repeat.everyMinutes === 30,
      expectedDesc: 'every 30m',
    },
    {
      input: 'in 15m timer check',
      check: (r) => r.dueAt === base6pm + 15 * 60_000,
      expectedDesc: '+15m',
    },
    {
      input: 'at midnight archive logs',
      check: (r) => new Date(r.dueAt).getHours() === 0 && new Date(r.dueAt).getDate() === 11,
      expectedDesc: 'Next midnight 00:00',
    },
    {
      input: 'every daily standup',
      check: (r) => r.repeat === 'daily',
      expectedDesc: 'daily repeat',
    },
    {
      input: 'every weekly review',
      check: (r) => r.repeat === 'weekly',
      expectedDesc: 'weekly repeat',
    },
    {
      input: 'every monthly rent',
      check: (r) => r.repeat === 'monthly',
      expectedDesc: 'monthly repeat',
    },
    {
      input: 'today 8:30pm call mentor',
      check: (r) =>
        new Date(r.dueAt).getDate() === 10 &&
        new Date(r.dueAt).getHours() === 20 &&
        new Date(r.dueAt).getMinutes() === 30,
      expectedDesc: 'Mar 10 20:30',
    },
    {
      input: 'tomorrow 10:15pm read chapter 4',
      check: (r) =>
        new Date(r.dueAt).getDate() === 11 &&
        new Date(r.dueAt).getHours() === 22 &&
        new Date(r.dueAt).getMinutes() === 15,
      expectedDesc: 'Mar 11 22:15',
    },
    {
      input: 'next monday 7am DSA quiz',
      check: (r) => new Date(r.dueAt).getDay() === 1 && new Date(r.dueAt).getHours() === 7,
      expectedDesc: 'Next Monday 07:00',
    },
    {
      input: 'next sunday church service',
      check: (r) => new Date(r.dueAt).getDay() === 0,
      expectedDesc: 'Next Sunday',
    },
    {
      input: 'in 45 minutes break ends',
      check: (r) => r.dueAt === base6pm + 45 * 60_000,
      expectedDesc: '+45m',
    },
    {
      input: 'in 3d library book due',
      check: (r) => new Date(r.dueAt).getDate() === 13,
      expectedDesc: 'Mar 13',
    },
    {
      input: 'every 5 days clean desk',
      check: (r) =>
        typeof r.repeat === 'object' &&
        'everyMinutes' in r.repeat &&
        r.repeat.everyMinutes === 7200,
      expectedDesc: 'every 5 days',
    },
    {
      input: 'Jan 15 2pm semester start',
      check: (r) =>
        new Date(r.dueAt).getFullYear() === 2027 &&
        new Date(r.dueAt).getMonth() === 0 &&
        new Date(r.dueAt).getHours() === 14,
      expectedDesc: 'Jan 15 2027 14:00',
    },
    {
      input: 'October 31 7pm demo',
      check: (r) =>
        new Date(r.dueAt).getMonth() === 9 &&
        new Date(r.dueAt).getDate() === 31 &&
        new Date(r.dueAt).getHours() === 19,
      expectedDesc: 'Oct 31 19:00',
    },
    {
      input: '14:30 team sync',
      check: (r) => new Date(r.dueAt).getHours() === 14 && new Date(r.dueAt).getMinutes() === 30,
      expectedDesc: '14:30',
    },
    {
      input: '12am backup check',
      check: (r) => new Date(r.dueAt).getHours() === 0,
      expectedDesc: '00:00',
    },
    {
      input: '12pm mid-day status',
      check: (r) => new Date(r.dueAt).getHours() === 12,
      expectedDesc: '12:00',
    },
    {
      input: 'at 8 call coach',
      check: (r) => Boolean(r.ambiguityNote) && new Date(r.dueAt).getHours() === 8,
      expectedDesc: '08:00 + ambiguity note',
    },
    {
      input: '   whitespace trimmed cleanly   ',
      check: (r) => r.title === 'Whitespace trimmed cleanly',
      expectedDesc: 'Trimmed clean title',
    },
    {
      input: 'tomorrow 9am [[AVL rotations]]',
      check: (r) => r.title.includes('[[AVL rotations]]'),
      expectedDesc: 'Preserves wikilink text',
    },
    {
      input: 'שלום עולם tomorrow 10am',
      check: (r) => r.title.includes('שלום') && new Date(r.dueAt).getHours() === 10,
      expectedDesc: 'RTL title + 10:00',
    },
    {
      input: '<img src=x onerror=alert(1)> tomorrow 8am',
      check: (r) => Number.isFinite(r.dueAt) && new Date(r.dueAt).getHours() === 8,
      expectedDesc: 'Raw HTML kept as safe string',
    },
    {
      input: 'every 120m stand up',
      check: (r) =>
        typeof r.repeat === 'object' && 'everyMinutes' in r.repeat && r.repeat.everyMinutes === 120,
      expectedDesc: 'every 120m',
    },
    {
      input: 'every 1 hour check build',
      check: (r) =>
        typeof r.repeat === 'object' && 'everyMinutes' in r.repeat && r.repeat.everyMinutes === 60,
      expectedDesc: 'every 60m',
    },
    {
      input: 'morning sprint planning',
      check: (r) => Number.isFinite(r.dueAt) && r.title.includes('Morning'),
      expectedDesc: 'Sane default without crash',
    },
    {
      input: 'in 0 hours now test',
      check: (r) => Number.isFinite(r.dueAt),
      expectedDesc: 'Finite timestamp',
    },
  ];

  assert.ok(cases.length >= 42);
  console.log(`\n[PARSE_WHEN TABLE TEST] (${cases.length} phrases, base=2026-03-10 18:00)`);
  for (const c of cases) {
    const res = parseWhenInput(c.input, c.baseMs ?? base6pm);
    const ok = c.check(res);
    const label = c.input.length > 36 ? `${c.input.slice(0, 33)}...` : JSON.stringify(c.input);
    const actual = `${format(res.dueAt, 'yyyy-MM-dd HH:mm')} repeat=${JSON.stringify(res.repeat)}${res.ambiguityNote ? ` note="${res.ambiguityNote}"` : ''}`;
    console.log(
      `- ${label} | expected: ${c.expectedDesc} | actual: ${actual} | ${ok ? 'PASS' : 'FAIL'}`,
    );
    assert.ok(ok, `Failed phrase ${label}: got ${actual}`);
  }
});
