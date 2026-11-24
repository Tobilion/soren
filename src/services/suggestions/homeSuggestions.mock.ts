import type { HomeSuggestion, HomeSuggestionProvider } from '@/contract';

const providers = new Map<string, HomeSuggestionProvider>();

export function registerHomeSuggestionProvider(provider: HomeSuggestionProvider): void {
  providers.set(provider.id, provider);
}

export function clearHomeSuggestionProviders(): void {
  providers.clear();
}

export const FALLBACK_HOME_SUGGESTIONS: HomeSuggestion[] = [
  {
    id: 'fallback-study',
    label: 'Start Study mode',
    kind: 'scene',
    queryOrTarget: 'start study mode',
  },
  {
    id: 'fallback-dev-oja',
    label: 'Dev server for Oja',
    kind: 'skill',
    queryOrTarget: 'dev server for oja',
  },
  {
    id: 'fallback-net',
    label: 'Run a speed test',
    kind: 'skill',
    queryOrTarget: "how's my network",
  },
  {
    id: 'fallback-note',
    label: 'New note',
    kind: 'skill',
    queryOrTarget: 'new note CSC 301 revision check',
  },
];

export async function collectHomeSuggestions(): Promise<HomeSuggestion[]> {
  const results: HomeSuggestion[] = [];
  for (const provider of providers.values()) {
    try {
      const items = await provider.getSuggestions();
      results.push(...items);
    } catch {
      // Ignore failing suggestion provider cleanly
    }
  }
  const unique = results.filter(
    (item, idx, arr) => arr.findIndex((other) => other.label === item.label) === idx,
  );
  if (unique.length === 0) {
    return FALLBACK_HOME_SUGGESTIONS.slice(0, 4);
  }
  return unique.slice(0, 4);
}

export function registerDefaultMockSuggestions(): void {
  registerHomeSuggestionProvider({
    id: 'mock-home-suggestions',
    async getSuggestions() {
      return FALLBACK_HOME_SUGGESTIONS;
    },
  });
}
