import React from 'react';
import { ArrowRight, RotateCcw } from 'lucide-react';
import type { HomeSuggestion, SkillContext } from '@/contract';
import { eventBus } from '@/core/eventBus';
import { useSceneStore } from '@/core/scenes/sceneStore';
import { searchIndex } from '@/core/search/searchIndex';
import { routeAskInput } from '@/core/skills/askRouter';
import { STORAGE_KEYS } from '@/core/storage';
import { cn } from '@/lib/utils';
import { getServices } from '@/services';
import {
  collectHomeSuggestions,
  FALLBACK_HOME_SUGGESTIONS,
} from '@/services/suggestions/homeSuggestions.mock';
import { useLayoutStore } from '@/shell/layout/layoutStore';
import { useShortcutStore } from '@/shell/shortcuts/shortcutStore';
import { useThemeStore } from '@/shell/theme/themeStore';
import { Button } from '@/ui/primitives';
import { AnswerCardList, type StackedAnswer } from './AnswerCardList';
import { ASK_PLACEHOLDERS, DEFAULT_SECOND_LINE, formatGreetingHeadline } from './greetings';

export interface AskBarProps {
  visible: boolean;
  revealed: boolean;
}

export function AskBar({ visible, revealed }: AskBarProps): React.ReactElement | null {
  const displayName = useThemeStore((s) => s.settings.displayName);
  const askShortcut = useShortcutStore((s) => s.getCombo('ask.focus'));
  const openApp = useLayoutStore((s) => s.openApp);
  const runScene = useSceneStore((s) => s.runScene);

  const [query, setQuery] = React.useState('');
  const [placeholderIdx, setPlaceholderIdx] = React.useState(0);
  const [chips, setChips] = React.useState<HomeSuggestion[]>(FALLBACK_HOME_SUGGESTIONS);
  const [history, setHistory] = React.useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = React.useState(-1);
  const [answers, setAnswers] = React.useState<StackedAnswer[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [lastSubmitted, setLastSubmitted] = React.useState('');

  const inputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    void collectHomeSuggestions().then((list) => setChips(list.slice(0, 4)));
    void getServices()
      .storage.get<string[]>(STORAGE_KEYS.ASK_HISTORY)
      .then((res) => {
        if (res.ok && Array.isArray(res.value)) {
          setHistory(res.value.slice(0, 20));
        }
      });
  }, []);

  React.useEffect(() => {
    const timer = window.setInterval(() => {
      setPlaceholderIdx((i) => (i + 1) % ASK_PLACEHOLDERS.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, []);

  React.useEffect(() => {
    const onFocusAsk = () => {
      inputRef.current?.focus();
    };
    window.addEventListener('soren:focus-ask', onFocusAsk);
    return () => window.removeEventListener('soren:focus-ask', onFocusAsk);
  }, []);

  const skillCtx = React.useMemo<SkillContext>(
    () => ({
      openApp,
      runScene: async (sceneId) => {
        await runScene(sceneId, openApp);
      },
      search: async (q) => {
        const res = await searchIndex.query(q, { limitPerGroup: 4 });
        return res.hits.map((h) => h.doc);
      },
      now: () => new Date(),
    }),
    [openApp, runScene],
  );

  const saveToHistory = React.useCallback(
    (raw: string) => {
      const clean = raw.trim();
      if (!clean) return;
      const next = [clean, ...history.filter((h) => h !== clean)].slice(0, 20);
      setHistory(next);
      setHistoryIdx(-1);
      void getServices().storage.set(STORAGE_KEYS.ASK_HISTORY, next);
    },
    [history],
  );

  const submitQuery = React.useCallback(
    async (rawInput: string) => {
      const trimmed = rawInput.trim();
      if (!trimmed) return;

      setLastSubmitted(trimmed);
      setErrorMsg(null);
      setLoading(true);
      saveToHistory(trimmed);
      eventBus.emit('home.pulse', { source: 'ask' });

      try {
        const routed = await routeAskInput(trimmed, skillCtx);
        setAnswers((prev) =>
          [{ card: routed.card, pendingPlan: routed.pendingCommandPlan }, ...prev].slice(0, 3),
        );
        setQuery('');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to evaluate request.');
      } finally {
        setLoading(false);
      }
    },
    [saveToHistory, skillCtx],
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void submitQuery(query);
      return;
    }
    if (e.key === 'ArrowUp') {
      if (history.length === 0) return;
      e.preventDefault();
      const nextIdx = Math.min(history.length - 1, historyIdx + 1);
      setHistoryIdx(nextIdx);
      setQuery(history[nextIdx] ?? '');
      return;
    }
    if (e.key === 'ArrowDown') {
      if (historyIdx <= 0) {
        setHistoryIdx(-1);
        setQuery('');
        return;
      }
      e.preventDefault();
      const nextIdx = historyIdx - 1;
      setHistoryIdx(nextIdx);
      setQuery(history[nextIdx] ?? '');
    }
  };

  if (!visible) return null;

  const headline = formatGreetingHeadline(new Date(), displayName);

  return (
    <section
      aria-label="Soren Home Assistant"
      data-testid="home-ask-section"
      data-revealed={revealed ? 'true' : 'false'}
      className={cn(
        'fixed inset-x-0 bottom-[104px] z-[8] px-4 pointer-events-none',
        'transition-opacity duration-[var(--dur-hero)] ease-[var(--ease-out)]',
        revealed ? 'opacity-100' : 'opacity-0',
      )}
    >
      <h1 className="sr-only">Soren</h1>
      <div
        className={cn(
          'max-w-[600px] mx-auto flex flex-col items-center text-center gap-3',
          revealed ? 'pointer-events-auto' : 'pointer-events-none',
        )}
      >
        <AnswerCardList
          answers={answers}
          onDismiss={(id) => setAnswers((prev) => prev.filter((a) => a.card.id !== id))}
          onPickQuery={(nextQ) => {
            setQuery(nextQ);
            void submitQuery(nextQ);
          }}
        />

        {loading && (
          <div
            data-testid="ask-loading-skeleton"
            className="w-full max-w-[540px] h-14 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]/80 animate-pulse"
          />
        )}

        {errorMsg && (
          <div className="w-full max-w-[540px] flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--danger)] bg-[var(--surface)] px-3.5 py-2.5 text-xs">
            <span className="text-[var(--danger)]">{errorMsg}</span>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void submitQuery(lastSubmitted || query)}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retry
            </Button>
          </div>
        )}

        <div className="space-y-0.5">
          <p
            data-testid="home-greeting-headline"
            className="font-serif-display text-xl sm:text-2xl text-[var(--home-greet)]"
          >
            {headline}
          </p>
          <p className="font-serif-display text-sm text-[var(--text-muted)]">
            {DEFAULT_SECOND_LINE}
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitQuery(query);
          }}
          className="w-full max-w-[500px] flex items-center gap-2"
        >
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={`${ASK_PLACEHOLDERS[placeholderIdx]} (${askShortcut})`}
            aria-label="Ask Soren, or type a command"
            data-testid="home-ask-input"
            className="flex-1 min-w-0 h-11 px-4 rounded-full border border-[var(--home-line)] bg-[var(--home-field)] text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-2 focus:outline-[var(--accent)] shadow-[var(--shadow-sm)]"
          />
          <Button
            type="submit"
            variant="primary"
            size="md"
            aria-label="Submit Ask query"
            className="h-11 px-5 rounded-full shrink-0"
          >
            <span>Go</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Button>
        </form>

        <div className="flex flex-wrap items-center justify-center gap-2" data-testid="home-chips">
          {chips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => {
                if (chip.kind === 'app') {
                  openApp(chip.queryOrTarget);
                  return;
                }
                setQuery(chip.queryOrTarget);
                void submitQuery(chip.queryOrTarget);
              }}
              className="min-h-8 px-3 py-1 rounded-full border border-[var(--home-line)] bg-[var(--home-field)] text-xs text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer"
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
