export type FocusMinutesProvider = () => Record<string, number>;

let focusMinutesProvider: FocusMinutesProvider = () => ({});

/**
 * Registers the core focus-minutes-per-day provider (YYYY-MM-DD -> minutes).
 * In 4A it defaults to an empty provider; 4C wires FocusService into this seam.
 */
export function registerFocusMinutesProvider(provider: FocusMinutesProvider): void {
  focusMinutesProvider = provider;
}

export function getDailyFocusMinutesMap(): Record<string, number> {
  try {
    return focusMinutesProvider();
  } catch {
    return {};
  }
}

export function resetFocusMinutesProvider(): void {
  focusMinutesProvider = () => ({});
}
