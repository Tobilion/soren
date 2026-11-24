import React from 'react';
import {
  Activity,
  CheckSquare,
  Command as CommandIcon,
  FileText,
  Layers,
  Settings,
  Sparkles,
  Terminal,
  Wrench,
} from 'lucide-react';
import type { Scene, SearchDoc, SearchGroup } from '@/contract';
import { commandRegistry } from '@/core/commands';
import { getAllApps } from '@/core/registry';
import { searchIndex } from '@/core/search/searchIndex';
import { cn } from '@/lib/utils';
import { createMockSearchProviders } from '@/services/search/searchProviders.mock';

export interface PaletteRow {
  id: string;
  group: SearchGroup;
  title: string;
  subtitle?: string;
  icon?: string;
  matches: number[];
  onSelect: () => void | Promise<void>;
}

export const PALETTE_GROUP_LABELS: Record<SearchGroup, string> = {
  app: 'Apps',
  scene: 'Scenes',
  command: 'Commands',
  note: 'Notes',
  card: 'Cards',
  reminder: 'Reminders',
  tool: 'Tools',
};

export function restoreElementFocus(
  target: HTMLElement | null,
  fallbackWindowId: string | null,
): void {
  if (target && target.isConnected && typeof target.focus === 'function') {
    const insideDialog = target.closest('[data-testid="command-palette"]');
    if (!insideDialog && target !== document.body) {
      target.focus({ preventScroll: true });
      return;
    }
  }
  if (fallbackWindowId) {
    const winEl = document.querySelector<HTMLElement>(`[data-window-id="${fallbackWindowId}"]`);
    if (winEl && winEl.isConnected) {
      winEl.focus({ preventScroll: true });
      return;
    }
  }
  const activeWin = document.querySelector<HTMLElement>('[data-window-id][data-focused="true"]');
  activeWin?.focus({ preventScroll: true });
}

export function PaletteDocIcon({
  group,
  icon,
}: {
  group: SearchGroup;
  icon?: string;
}): React.ReactElement {
  const cls = 'w-4 h-4 shrink-0';
  if (icon === 'notes' || group === 'note') return <FileText className={cls} aria-hidden="true" />;
  if (icon === 'reminders' || group === 'reminder')
    return <CheckSquare className={cls} aria-hidden="true" />;
  if (icon === 'flashcards' || group === 'card')
    return <Layers className={cls} aria-hidden="true" />;
  if (icon === 'network') return <Activity className={cls} aria-hidden="true" />;
  if (icon === 'console') return <Terminal className={cls} aria-hidden="true" />;
  if (icon === 'settings') return <Settings className={cls} aria-hidden="true" />;
  if (group === 'scene') return <Sparkles className={cls} aria-hidden="true" />;
  if (group === 'tool') return <Wrench className={cls} aria-hidden="true" />;
  return <CommandIcon className={cls} aria-hidden="true" />;
}

export function PaletteHighlightedTitle({
  title,
  indices,
}: {
  title: string;
  indices: number[];
}): React.ReactElement {
  if (indices.length === 0) return <>{title}</>;
  const hitSet = new Set(indices);
  return (
    <>
      {title.split('').map((ch, idx) =>
        hitSet.has(idx) ? (
          <span key={idx} className="text-[var(--accent)] font-semibold">
            {ch}
          </span>
        ) : (
          <React.Fragment key={idx}>{ch}</React.Fragment>
        ),
      )}
    </>
  );
}

export function registerPaletteSearchProviders(opts: {
  openApp: (appId: string) => void;
  scenes: Scene[];
  runScene: (sceneId: string, openApp: (appId: string) => void) => Promise<unknown>;
}): void {
  const { openApp, scenes, runScene } = opts;
  for (const p of createMockSearchProviders({ openApp })) {
    searchIndex.registerProvider(p);
  }

  searchIndex.registerProvider({
    id: 'apps-shell',
    group: 'app',
    async *index() {
      for (const app of getAllApps()) {
        yield {
          id: `app-${app.id}`,
          group: 'app',
          title: app.manifest.name,
          subtitle: 'Open App',
          keywords: [app.id, 'open', 'app'],
          icon: app.manifest.icon,
          onOpen: () => openApp(app.id),
        } satisfies SearchDoc;
      }
    },
  });

  searchIndex.registerProvider({
    id: 'scenes-shell',
    group: 'scene',
    async *index() {
      for (const scene of scenes) {
        yield {
          id: `scene-${scene.id}`,
          group: 'scene',
          title: scene.name,
          subtitle: scene.description ?? 'Run Scene',
          keywords: ['scene', scene.name.toLowerCase()],
          icon: scene.icon,
          onOpen: async () => {
            await runScene(scene.id, openApp);
          },
        } satisfies SearchDoc;
      }
    },
  });

  searchIndex.registerProvider({
    id: 'commands-shell',
    group: 'command',
    async *index() {
      for (const cmd of commandRegistry.getAllCommands()) {
        yield {
          id: `cmd-${cmd.id}`,
          group: 'command',
          title: cmd.title,
          subtitle: cmd.shortcut ?? cmd.subtitle ?? 'Command',
          keywords: [...(cmd.keywords ?? []), cmd.id],
          icon: 'terminal',
          onOpen: () => cmd.run(),
        } satisfies SearchDoc;
      }
    },
  });

  void searchIndex.rebuild();
}

export function PaletteHelpView({
  KbdComponent,
}: {
  KbdComponent: React.ComponentType<{ children: React.ReactNode }>;
}): React.ReactElement {
  return (
    <div className="px-4 py-3 space-y-2.5 max-h-[340px] overflow-y-auto text-xs">
      <div className="flex items-center gap-2 text-[var(--heading)] font-serif-display text-sm">
        <CommandIcon className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
        <span>Palette Operators & Shortcuts</span>
      </div>
      <div className="space-y-1.5 text-[var(--text-muted)]">
        <p>
          <KbdComponent>&gt;</KbdComponent> Filter to registered commands or run a mock shell
          command.
        </p>
        <p>
          <KbdComponent>?</KbdComponent> Show this command & search help reference.
        </p>
        <p>
          Type any partial phrase (like &ldquo;stu&rdquo;) to search Apps, Scenes, Notes, Cards, and
          Reminders.
        </p>
      </div>
    </div>
  );
}

export function PaletteFooterLegend({
  KbdComponent,
}: {
  KbdComponent: React.ComponentType<{ children: React.ReactNode }>;
}): React.ReactElement {
  return (
    <div className="flex flex-wrap items-center justify-center gap-4 px-4 py-2.5 border-t border-[var(--border)] bg-[var(--surface-2)]/40 text-xs text-[var(--text-muted)]">
      <span className="inline-flex items-center gap-1.5">
        <KbdComponent>Enter</KbdComponent>
        <span>to select</span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <KbdComponent>Tab</KbdComponent>
        <span>to navigate</span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <KbdComponent>Esc</KbdComponent>
        <span>to close</span>
      </span>
    </div>
  );
}

export function PaletteResultsSection(opts: {
  query: string;
  recents: string[];
  loading: boolean;
  failedProviders?: string[];
  grouped: Array<[SearchGroup, PaletteRow[]]>;
  selectedIndex: number;
  onPickRecent: (recent: string) => void;
  onHoverIndex: (index: number) => void;
}): React.ReactElement {
  const {
    query,
    recents,
    loading,
    failedProviders = [],
    grouped,
    selectedIndex,
    onPickRecent,
    onHoverIndex,
  } = opts;
  let flatCounter = -1;

  return (
    <div className="px-3 pb-3 max-h-[360px] overflow-y-auto space-y-3">
      {failedProviders.length > 0 && !loading && (
        <div
          role="alert"
          data-testid="palette-provider-error"
          className="mx-1 px-3 py-2 rounded-[var(--radius-sm)] border border-[var(--warn)]/35 bg-[var(--warn-soft)] text-xs text-[var(--text)]"
        >
          Search index error: {failedProviders.join(', ')} unavailable. Showing remaining results.
        </div>
      )}

      {query.trim().length === 0 && recents.length > 0 && (
        <div className="px-1 pt-1">
          <p className="px-2 pb-1 text-xs font-serif-display text-[var(--text-muted)]">Recent</p>
          <div className="flex flex-wrap gap-1.5 px-2">
            {recents.slice(0, 4).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onPickRecent(r)}
                className="text-xs px-2.5 py-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-2)]/70 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <div className="px-3 py-6 text-center text-xs text-[var(--text-muted)]">
          Searching index…
        </div>
      ) : grouped.length === 0 ? (
        <div className="px-3 py-8 text-center text-xs text-[var(--text-muted)]">
          {failedProviders.length > 0
            ? `No results available (${failedProviders.join(', ')} failed to index).`
            : `No matches for "${query}".`}
        </div>
      ) : (
        grouped.map(([group, groupRows]) => (
          <div key={group} className="space-y-1">
            <div className="px-2.5 pt-1 text-xs font-serif-display text-[var(--heading)]">
              {PALETTE_GROUP_LABELS[group]}
            </div>
            <div className="space-y-0.5">
              {groupRows.map((row) => {
                flatCounter += 1;
                const rowIdx = flatCounter;
                const isActive = rowIdx === selectedIndex;
                return (
                  <button
                    key={row.id}
                    type="button"
                    data-palette-item={row.id}
                    onMouseEnter={() => onHoverIndex(rowIdx)}
                    onClick={() => void row.onSelect()}
                    className={cn(
                      'w-full flex items-center justify-between gap-3 px-2.5 min-h-10 py-1.5 rounded-[var(--radius-sm)] text-left cursor-pointer transition-colors',
                      isActive
                        ? 'bg-[var(--accent-soft)] text-[var(--text)]'
                        : 'text-[var(--text)] hover:bg-[var(--surface-2)]/65',
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={isActive ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'}
                      >
                        <PaletteDocIcon group={row.group} icon={row.icon} />
                      </span>
                      <span
                        className={cn(
                          'text-sm truncate',
                          isActive ? 'text-[var(--accent)] font-medium' : 'text-[var(--text)]',
                        )}
                      >
                        <PaletteHighlightedTitle title={row.title} indices={row.matches} />
                      </span>
                    </div>
                    {row.subtitle && (
                      <span className="text-xs text-[var(--text-muted)] truncate max-w-[180px]">
                        {row.subtitle}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
