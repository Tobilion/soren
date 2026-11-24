export type DayPeriod = 'morning' | 'afternoon' | 'evening' | 'lateNight';

export interface GreetingTemplateSet {
  morning: string[];
  afternoon: string[];
  evening: string[];
  lateNight: string[];
}

export const GREETING_TEMPLATES: GreetingTemplateSet = {
  morning: ['Good morning, {name}.', 'Morning, {name}.'],
  afternoon: ['Good afternoon, {name}.', 'Afternoon, {name}.'],
  evening: ['Good evening, {name}.', 'Evening, {name}.'],
  lateNight: ['Working late, {name}.', 'Quiet night, {name}.'],
};

export const DEFAULT_SECOND_LINE = 'What would you like to do today?';

export const ASK_PLACEHOLDERS: string[] = [
  'Ask Soren, or type a command',
  'Try "12*8" or "(3+4)/2"',
  'Try "what\'s due" or "how\'s my network"',
  'Prefix with > to run a mock Console command',
  'Type ? to list all offline skills',
];

export function resolveDayPeriod(date: Date): DayPeriod {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 22) return 'evening';
  return 'lateNight';
}

export function formatGreetingHeadline(date: Date, displayName: string): string {
  const period = resolveDayPeriod(date);
  const templates = GREETING_TEMPLATES[period];
  const safeName = displayName.trim() || 'there';
  const chosen = templates[0] ?? 'Hello, {name}.';
  return chosen.replace('{name}', safeName);
}
