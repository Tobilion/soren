import type { ReminderRepeatRule } from '@/services/reminders/reminders.types';

export interface ParsedReminderInput {
  title: string;
  dueAt: number;
  repeat: ReminderRepeatRule;
  isPast: boolean;
  recognizedSchedule: boolean;
  ambiguityNote?: string;
}

const WEEKDAYS: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

const MONTHS: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

function capitalizeClean(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim().slice(0, 240);
  if (!clean) return 'Untitled reminder';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

/**
 * Deterministic natural quick-add parser (no LLM, local timezone safe).
 * Clamps huge strings and produces sane defaults + confirmation notices for ambiguous bare hours.
 */
export function parseWhenInput(raw: string, nowMs: number): ParsedReminderInput {
  const clipped = raw.slice(0, 500).trim();
  if (!clipped) {
    const fallback = new Date(nowMs + 60 * 60_000);
    fallback.setSeconds(0, 0);
    return {
      title: 'Untitled reminder',
      dueAt: fallback.getTime(),
      repeat: 'none',
      isPast: false,
      recognizedSchedule: false,
      ambiguityNote: 'Empty input — defaulted to 1 hour from now.',
    };
  }

  let working = ` ${clipped} `;
  let repeat: ReminderRepeatRule = 'none';
  let recognizedSchedule = false;
  let ambiguityNote: string | undefined;

  // 1. Repeat rules (including "every 2 days", "every 30m", "every 1 hour", "every weekday")
  const everyIntervalMatch = working.match(
    /\bevery\s+(\d+)\s*(m|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days)\b/i,
  );
  if (everyIntervalMatch) {
    const amount = Math.max(1, Math.min(365, Number(everyIntervalMatch[1])));
    const unit = everyIntervalMatch[2]!.toLowerCase();
    const minutes = unit.startsWith('d')
      ? amount * 1440
      : unit.startsWith('h')
        ? amount * 60
        : amount;
    repeat = { everyMinutes: minutes };
    working = working.replace(everyIntervalMatch[0], ' ');
    recognizedSchedule = true;
  } else if (/\b(?:every\s+weekday|weekdays)\b/i.test(working)) {
    repeat = 'weekdays';
    working = working.replace(/\b(?:every\s+weekday|weekdays)\b/i, ' ');
    recognizedSchedule = true;
  } else if (/\b(?:every\s+day|daily)\b/i.test(working)) {
    repeat = 'daily';
    working = working.replace(/\b(?:every\s+day|daily)\b/i, ' ');
    recognizedSchedule = true;
  } else if (/\b(?:every\s+week|weekly)\b/i.test(working)) {
    repeat = 'weekly';
    working = working.replace(/\b(?:every\s+week|weekly)\b/i, ' ');
    recognizedSchedule = true;
  } else if (/\b(?:every\s+month|monthly)\b/i.test(working)) {
    repeat = 'monthly';
    working = working.replace(/\b(?:every\s+month|monthly)\b/i, ' ');
    recognizedSchedule = true;
  }

  // 2. Relative future offset ("in 15m", "in 2 hours", "in 1 hour", "in 3 days") or past ("5m ago")
  const relInMatch = working.match(
    /\bin\s+(\d+)\s*(m|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days)\b/i,
  );
  if (relInMatch) {
    const qty = Math.min(3650, Number(relInMatch[1]));
    const unit = relInMatch[2]!.toLowerCase();
    const mult = unit.startsWith('d') ? 86_400_000 : unit.startsWith('h') ? 3_600_000 : 60_000;
    const dueAt = nowMs + qty * mult;
    working = working.replace(relInMatch[0], ' ');
    return {
      title: capitalizeClean(working),
      dueAt,
      repeat,
      isPast: dueAt < nowMs,
      recognizedSchedule: true,
    };
  }

  const agoMatch = working.match(/\b(\d+)\s*(m|min|mins|minutes|h|hr|hrs|hours)\s+ago\b/i);
  if (agoMatch) {
    const qty = Math.min(10_000, Number(agoMatch[1]));
    const unit = agoMatch[2]!.toLowerCase();
    const mult = unit.startsWith('h') ? 3_600_000 : 60_000;
    const dueAt = nowMs - qty * mult;
    working = working.replace(agoMatch[0], ' ');
    return {
      title: capitalizeClean(working),
      dueAt,
      repeat,
      isPast: true,
      recognizedSchedule: true,
    };
  }

  // 3. Day anchor
  const baseDate = new Date(nowMs);
  let targetDate = new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate(),
    9,
    0,
    0,
    0,
  );
  let explicitDay = false;
  let explicitPastDay = false;
  let defaultNightTime = false;

  if (/\btonight\b/i.test(working)) {
    working = working.replace(/\btonight\b/i, ' ');
    explicitDay = true;
    defaultNightTime = true;
    recognizedSchedule = true;
  } else if (/\btomorrow\b/i.test(working)) {
    targetDate.setDate(targetDate.getDate() + 1);
    working = working.replace(/\btomorrow\b/i, ' ');
    explicitDay = true;
    recognizedSchedule = true;
  } else if (/\byesterday\b/i.test(working)) {
    targetDate.setDate(targetDate.getDate() - 1);
    working = working.replace(/\byesterday\b/i, ' ');
    explicitDay = true;
    explicitPastDay = true;
    recognizedSchedule = true;
  } else if (/\btoday\b/i.test(working)) {
    working = working.replace(/\btoday\b/i, ' ');
    explicitDay = true;
    recognizedSchedule = true;
  } else {
    const monthMatch = working.match(
      /\b(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)\s+([0-2]?\d|3[01])(?:st|nd|rd|th)?\b/i,
    );
    const dayRegex =
      /\b(?:next\s+)?(sunday|sun|monday|mon|tuesday|tue|wednesday|wed|thursday|thu|friday|fri|saturday|sat)\b/i;
    const dayMatch = working.match(dayRegex);
    if (monthMatch) {
      const monthIdx = MONTHS[monthMatch[1]!.toLowerCase()]!;
      const dayNum = Math.max(1, Math.min(31, Number(monthMatch[2])));
      let yr = baseDate.getFullYear();
      const cand = new Date(yr, monthIdx, dayNum, 9, 0, 0, 0);
      if (cand.getMonth() === monthIdx && cand.getDate() === dayNum) {
        if (cand.getTime() < new Date(yr, baseDate.getMonth(), baseDate.getDate()).getTime()) {
          yr += 1;
        }
        targetDate = new Date(yr, monthIdx, dayNum, 9, 0, 0, 0);
        working = working.replace(monthMatch[0], ' ');
        explicitDay = true;
        recognizedSchedule = true;
      }
    } else if (dayMatch) {
      const wantDow = WEEKDAYS[dayMatch[1]!.toLowerCase()]!;
      const currDow = targetDate.getDay();
      let delta = (wantDow - currDow + 7) % 7;
      if (delta === 0) delta = 7;
      targetDate.setDate(targetDate.getDate() + delta);
      working = working.replace(dayMatch[0], ' ');
      explicitDay = true;
      recognizedSchedule = true;
    }
  }

  // 4. Time of day ("9am", "19:00", "at noon", "at midnight", "at 8", bare "9")
  let explicitTime = false;
  const amPmMatch = working.match(/\b(?:at\s+)?(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)\b/i);
  const twentyFourMatch = !amPmMatch
    ? working.match(/\b(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/i)
    : null;
  const noonMatch = !amPmMatch && !twentyFourMatch ? working.match(/\b(?:at\s+)?noon\b/i) : null;
  const midnightMatch =
    !amPmMatch && !twentyFourMatch && !noonMatch ? working.match(/\b(?:at\s+)?midnight\b/i) : null;
  const atHourMatch =
    !amPmMatch && !twentyFourMatch && !noonMatch && !midnightMatch
      ? working.match(/\bat\s+(1?\d|2[0-3])\b/i)
      : null;
  const bareLeadingHour =
    !amPmMatch && !twentyFourMatch && !noonMatch && !midnightMatch && !atHourMatch
      ? working.trim().match(/^([1-9]|1\d|2[0-3])(?:\s+(.*))?$/)
      : null;

  if (amPmMatch) {
    let hr = Number(amPmMatch[1]);
    const min = Number(amPmMatch[2] ?? '0');
    const meridiem = amPmMatch[3]!.toLowerCase();
    if (meridiem === 'pm' && hr < 12) hr += 12;
    if (meridiem === 'am' && hr === 12) hr = 0;
    targetDate.setHours(hr, min, 0, 0);
    working = working.replace(amPmMatch[0], ' ');
    explicitTime = true;
    recognizedSchedule = true;
  } else if (twentyFourMatch) {
    const hr = Number(twentyFourMatch[1]);
    const min = Number(twentyFourMatch[2]);
    targetDate.setHours(hr, min, 0, 0);
    working = working.replace(twentyFourMatch[0], ' ');
    explicitTime = true;
    recognizedSchedule = true;
  } else if (noonMatch) {
    targetDate.setHours(12, 0, 0, 0);
    working = working.replace(noonMatch[0], ' ');
    explicitTime = true;
    recognizedSchedule = true;
  } else if (midnightMatch) {
    targetDate.setHours(0, 0, 0, 0);
    if (!explicitDay) targetDate.setDate(targetDate.getDate() + 1);
    working = working.replace(midnightMatch[0], ' ');
    explicitTime = true;
    recognizedSchedule = true;
  } else if (atHourMatch) {
    let hr = Number(atHourMatch[1]);
    if (hr >= 1 && hr <= 7 && /\bpm|evening|night\b/i.test(working)) hr += 12;
    targetDate.setHours(hr, 0, 0, 0);
    working = working.replace(atHourMatch[0], ' ');
    explicitTime = true;
    recognizedSchedule = true;
    ambiguityNote = `Interpreted "at ${atHourMatch[1]}" as ${hr}:00.`;
  } else if (bareLeadingHour) {
    const hr = Number(bareLeadingHour[1]);
    targetDate.setHours(hr, 0, 0, 0);
    if (targetDate.getTime() <= nowMs) targetDate.setDate(targetDate.getDate() + 1);
    working = bareLeadingHour[2] ?? ' ';
    explicitTime = true;
    recognizedSchedule = true;
    ambiguityNote = `Ambiguous hour "${bareLeadingHour[1]}" — scheduled for ${hr}:00 (confirm or adjust).`;
  }

  // Default fallback or past-hour roll-forward ("5pm" when it is already 6pm rolls to tomorrow 5pm)
  if (!explicitDay && !explicitTime) {
    if (
      repeat === 'daily' ||
      repeat === 'weekdays' ||
      repeat === 'weekly' ||
      repeat === 'monthly'
    ) {
      targetDate.setHours(9, 0, 0, 0);
      if (targetDate.getTime() <= nowMs) targetDate.setDate(targetDate.getDate() + 1);
    } else if (typeof repeat === 'object' && 'everyMinutes' in repeat) {
      const next = new Date(nowMs + repeat.everyMinutes * 60_000);
      next.setSeconds(0, 0);
      targetDate = next;
    } else {
      const fallback = new Date(nowMs + 60 * 60_000);
      fallback.setSeconds(0, 0);
      targetDate = fallback;
      ambiguityNote = 'No time detected — defaulted to 1 hour from now.';
    }
  } else if (explicitDay && !explicitTime) {
    targetDate.setHours(defaultNightTime ? 21 : 9, 0, 0, 0);
  } else if (!explicitDay && explicitTime && !explicitPastDay && targetDate.getTime() <= nowMs) {
    targetDate.setDate(targetDate.getDate() + 1);
    ambiguityNote = ambiguityNote ?? 'Time already passed today — scheduled for tomorrow.';
  }

  const dueAt = targetDate.getTime();
  return {
    title: capitalizeClean(working),
    dueAt,
    repeat,
    isPast: dueAt < nowMs,
    recognizedSchedule,
    ambiguityNote,
  };
}
