import React from 'react';
import { Search } from 'lucide-react';
import type { CommandPlan, SearchGroup } from '@/contract';
import { setLastConsoleHandoff } from '@/core/commands';
import { eventBus } from '@/core/eventBus';
import { useSceneStore } from '@/core/scenes/sceneStore';
import { searchIndex, type SearchHit } from '@/core/search/searchIndex';
import { STORAGE_KEYS } from '@/core/storage';
import { cn } from '@/lib/utils';
import { getServices } from '@/services';
import { getMockControls } from '@/services/mockControls/mockControls.store';
import { RiskConfirmCard } from '@/shell/Home/RiskConfirmCard';
import { useLayoutStore } from '@/shell/layout/layoutStore';
import { useThemeStore } from '@/shell/theme/themeStore';
import { Badge, Kbd, pushToast } from '@/ui/primitives';
import {
  PaletteFooterLegend,
  PaletteHelpView,
  PaletteResultsSection,
  registerPaletteSearchProviders,
  restoreElementFocus,
  type PaletteRow,
} from './PaletteParts';

export interface CommandPaletteProps {
  open: boolean;
  initialQuery?: string;
  onOpenChange: (open: boolean) => void;
}

function CommandPaletteDialog({
  initialQuery,
  onOpenChange,
  onRestoreFocus,
}: {
  initialQuery: string;
  onOpenChange: (open: boolean) => void;
  onRestoreFocus: () => void;
}): React.ReactElement {
  const [query, setQuery] = React.useState(initialQuery);
  const [hits, setHits] = React.useState<SearchHit[]>([]);
  const [recents, setRecents] = React.useState<string[]>([]);
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  const [loading, setLoading] = React.useState(false);
  const [failedProviders, setFailedProviders] = React.useState<string[]>([]);
  const [pendingPlan, setPendingPlan] = React.useState<CommandPlan | null>(null);

  const inputRef = React.useRef<HTMLInputElement | null>(null);

  const openApp = useLayoutStore((s) => s.openApp);
  const scenes = useSceneStore((s) => s.scenes);
  const runScene = useSceneStore((s) => s.runScene);
  const animation = useThemeStore((s) => s.settings.animation);

  const closeAndRestoreFocus = React.useCallback(
    (forceRestore = true) => {
      onOpenChange(false);
      if (forceRestore) {
        requestAnimationFrame(onRestoreFocus);
      }
    },
    [onOpenChange, onRestoreFocus],
  );

  React.useLayoutEffect(() => {
    inputRef.current?.focus();
  }, []);

  React.useEffect(() => {
    void getServices()
      .storage.get<string[]>(STORAGE_KEYS.PALETTE_RECENTS)
      .then((res) => {
        if (res.ok && Array.isArray(res.value)) setRecents(res.value.slice(0, 8));
      });
    const raf = requestAnimationFrame(() => inputRef.current?.focus());
    return () => {
      cancelAnimationFrame(raf);
    };
  }, []);

  React.useEffect(() => {
    const onWindowKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (pendingPlan) setPendingPlan(null);
        else closeAndRestoreFocus(true);
      }
    };
    window.addEventListener('keydown', onWindowKeyDown, true);
    return () => window.removeEventListener('keydown', onWindowKeyDown, true);
  }, [pendingPlan, closeAndRestoreFocus]);

  React.useEffect(() => {
    let cancelled = false;
    const trimmed = query.trim();
    if (trimmed.startsWith('?')) return;

    const isCommandMode = trimmed.startsWith('>');
    const cleanQuery = isCommandMode ? trimmed.slice(1).trim() : trimmed;
    const delayMs = getMockControls().slowSearchMs;

    void Promise.resolve().then(() => {
      if (!cancelled && delayMs > 0) setLoading(true);
    });
    void searchIndex
      .query(cleanQuery, {
        groups: isCommandMode ? ['command'] : undefined,
        limitPerGroup: isCommandMode ? 8 : 3,
        artificialDelayMs: delayMs,
      })
      .then((res) => {
        if (cancelled) return;
        setHits(res.hits);
        setFailedProviders(res.failedProviders.map((p) => p.id));
        setSelectedIndex(0);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [query]);

  const recordRecent = React.useCallback(
    (label: string) => {
      const next = [label, ...recents.filter((r) => r !== label)].slice(0, 8);
      setRecents(next);
      void getServices().storage.set(STORAGE_KEYS.PALETTE_RECENTS, next);
    },
    [recents],
  );

  const runShellRawCommand = React.useCallback(
    async (raw: string) => {
      const interpreted = await getServices().command.interpret(raw);
      if (!interpreted.ok) {
        pushToast({
          title: 'Command error',
          description: interpreted.error.message,
          tone: 'danger',
        });
        return;
      }
      const plan = interpreted.value;
      if (plan.risk === 'low') {
        const res = await getServices().command.execute(plan);
        if (res.ok) {
          const outputLines = res.value.lines.map((l) => l.text);
          setLastConsoleHandoff({ rawCommand: plan.rawCommand, outputLines });
          eventBus.emit('console.openCommand', { rawCommand: plan.rawCommand, outputLines });
          pushToast({
            title: `Ran: ${plan.rawCommand}`,
            description: outputLines[outputLines.length - 1],
            tone: 'ok',
          });
        }
        closeAndRestoreFocus(true);
        return;
      }
      setPendingPlan(plan);
    },
    [closeAndRestoreFocus],
  );

  const isHelpMode = query.trim().startsWith('?');
  const isCommandPrefix = query.trim().startsWith('>');

  const rows: PaletteRow[] = React.useMemo(() => {
    if (isHelpMode) return [];
    const mapped: PaletteRow[] = hits.map((hit) => ({
      id: hit.doc.id,
      group: hit.doc.group,
      title: hit.doc.title,
      subtitle: hit.doc.subtitle,
      icon: hit.doc.icon,
      matches: hit.titleMatches,
      onSelect: async () => {
        const beforeWinId = useLayoutStore.getState().focusedWindowId;
        recordRecent(hit.doc.title);
        onOpenChange(false);
        await hit.doc.onOpen?.();
        const afterWinId = useLayoutStore.getState().focusedWindowId;
        if (afterWinId === beforeWinId) {
          requestAnimationFrame(onRestoreFocus);
        } else if (afterWinId) {
          requestAnimationFrame(() => {
            document
              .querySelector<HTMLElement>(`[data-window-id="${afterWinId}"]`)
              ?.focus({ preventScroll: true });
          });
        }
      },
    }));

    if (isCommandPrefix && query.trim().slice(1).trim().length > 0) {
      const raw = query.trim().slice(1).trim();
      mapped.push({
        id: 'exec-shell-cmd',
        group: 'command',
        title: `Run shell command: ${raw}`,
        subtitle: 'Mock CommandService',
        icon: 'terminal',
        matches: [],
        onSelect: () => runShellRawCommand(raw),
      });
    }

    return mapped;
  }, [
    hits,
    isHelpMode,
    isCommandPrefix,
    query,
    recordRecent,
    onOpenChange,
    onRestoreFocus,
    runShellRawCommand,
  ]);

  const grouped = React.useMemo(() => {
    const groups = new Map<SearchGroup, PaletteRow[]>();
    for (const row of rows) {
      const list = groups.get(row.group) ?? [];
      list.push(row);
      groups.set(row.group, list);
    }
    return Array.from(groups.entries());
  }, [rows]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      if (pendingPlan) setPendingPlan(null);
      else closeAndRestoreFocus(true);
      return;
    }
    if (pendingPlan) return;

    if (e.key === 'ArrowDown' || (e.key === 'Tab' && !e.shiftKey)) {
      e.preventDefault();
      if (rows.length > 0) setSelectedIndex((prev) => (prev + 1) % rows.length);
    } else if (e.key === 'ArrowUp' || (e.key === 'Tab' && e.shiftKey)) {
      e.preventDefault();
      if (rows.length > 0) setSelectedIndex((prev) => (prev - 1 + rows.length) % rows.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = rows[selectedIndex];
      if (target) void target.onSelect();
    }
  };

  React.useEffect(() => {
    registerPaletteSearchProviders({ openApp, scenes, runScene });
  }, [openApp, scenes, runScene]);

  return (
    <div
      className="fixed inset-0 z-[var(--z-palette)] flex items-start justify-center pt-[14vh] px-4 bg-[var(--scrim)] backdrop-blur-md"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeAndRestoreFocus(true);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        data-testid="command-palette"
        onKeyDown={handleKeyDown}
        className={cn(
          'w-full max-w-[560px] rounded-[var(--win-radius)] soren-palette-surface overflow-hidden',
          animation !== 'off' &&
            'transition-transform duration-[var(--dur-fast)] ease-[var(--ease-out)]',
        )}
      >
        <div className="flex items-center justify-between px-4 pt-3 pb-1">
          <div className="flex items-center gap-2" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--win-close)]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--win-min)]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--win-max)]" />
          </div>
          {failedProviders.length > 0 && (
            <Badge tone="warn">Partial index ({failedProviders.join(', ')} unavailable)</Badge>
          )}
        </div>

        <div className="px-4 py-2">
          <div className="flex items-center gap-2.5 px-3 h-11 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)]/75 focus-within:border-[var(--accent)]">
            <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search apps, scenes, notes, or type > command, ? help"
              aria-label="Command palette search"
              className="flex-1 bg-transparent border-0 outline-none text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] caret-[var(--accent)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-xs text-[var(--text-muted)] hover:text-[var(--text)] px-1.5 py-0.5 rounded cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {pendingPlan ? (
          <div className="px-4 py-3 border-t border-[var(--border)]">
            <RiskConfirmCard
              commandText={pendingPlan.resolvedCommand}
              project={pendingPlan.project}
              risk={pendingPlan.risk}
              reason={pendingPlan.reason}
              plan={pendingPlan}
              onDismiss={() => setPendingPlan(null)}
            />
          </div>
        ) : isHelpMode ? (
          <PaletteHelpView KbdComponent={Kbd} />
        ) : (
          <PaletteResultsSection
            query={query}
            recents={recents}
            loading={loading}
            failedProviders={failedProviders}
            grouped={grouped}
            selectedIndex={selectedIndex}
            onPickRecent={setQuery}
            onHoverIndex={setSelectedIndex}
          />
        )}

        <PaletteFooterLegend KbdComponent={Kbd} />
      </div>
    </div>
  );
}

export function CommandPalette({
  open,
  initialQuery = '',
  onOpenChange,
}: CommandPaletteProps): React.ReactElement | null {
  const openApp = useLayoutStore((s) => s.openApp);
  const scenes = useSceneStore((s) => s.scenes);
  const runScene = useSceneStore((s) => s.runScene);
  const prevFocusRef = React.useRef<HTMLElement | null>(null);
  const prevWindowIdRef = React.useRef<string | null>(null);
  const wasOpenRef = React.useRef(false);

  React.useEffect(() => {
    registerPaletteSearchProviders({ openApp, scenes, runScene });
  }, [openApp, scenes, runScene]);

  React.useLayoutEffect(() => {
    if (open && !wasOpenRef.current) {
      const active = document.activeElement as HTMLElement | null;
      prevFocusRef.current = active;
      prevWindowIdRef.current =
        active?.closest('[data-window-id]')?.getAttribute('data-window-id') ??
        useLayoutStore.getState().focusedWindowId;
    }
    wasOpenRef.current = open;
  }, [open]);

  const handleRestoreFocus = React.useCallback(() => {
    restoreElementFocus(prevFocusRef.current, prevWindowIdRef.current);
  }, []);

  if (!open) return null;
  return (
    <CommandPaletteDialog
      initialQuery={initialQuery}
      onOpenChange={onOpenChange}
      onRestoreFocus={handleRestoreFocus}
    />
  );
}
