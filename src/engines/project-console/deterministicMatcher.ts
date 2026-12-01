// Phase 8d — deterministic-first console matcher. AI is OFF by default; the
// fallback is only reachable with an explicit `aiEnabled: true` option.

import { interpretConsoleInput, type ConsoleInterpretation } from '@/core/commandMatcher';

export interface DeterministicMatchOptions {
  aiEnabled?: boolean;
  aiMatcher?: (input: string) => Promise<ConsoleInterpretation>;
}

export type DeterministicMatchResult = ConsoleInterpretation & {
  engine: 'deterministic' | 'ai' | 'none';
};

export async function matchConsoleInput(
  input: string,
  options: DeterministicMatchOptions = {},
): Promise<DeterministicMatchResult> {
  const deterministic = interpretConsoleInput(input);
  if (deterministic.status !== 'no-match') return { ...deterministic, engine: 'deterministic' };

  if (options.aiEnabled && options.aiMatcher) {
    const ai = await options.aiMatcher(input);
    return { ...ai, engine: 'ai' };
  }
  return { ...deterministic, engine: 'none' };
}
