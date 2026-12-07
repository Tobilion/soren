import React from 'react';
import {
  ChevronRight,
  FileText,
  FolderOpen,
  Pause,
  Play,
  RefreshCw,
  ScrollText,
} from 'lucide-react';
import type { WindowProps } from '@/contract';
import type { LogFile, LogGroup, LogSnapshot } from '@/contract/powerLogs';
import { cn } from '@/lib/utils';
import {
  listLogFolder,
  openLogFile,
  pickLogFile,
  pickLogFolder,
  startLogWatch,
  stopLogWatch,
  subscribeLogEvents,
} from '@/services/power/logs';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Input,
  Skeleton,
  pushToast,
} from '@/ui/primitives';
import { isLogsSuspended, subscribeLogsSuspension } from './logsRuntime';
type View =
  | { status: 'empty' }
  | { status: 'loading'; path: string }
  | { status: 'error'; path: string; message: string }
  | {
      status: 'ready';
      snapshot: LogSnapshot;
      groups: LogGroup[];
      watchError: string | null;
    };

type SeverityFilter = 'all' | 'problem' | 'unknown';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function severityTone(severity: LogGroup['severity']): 'neutral' | 'warn' | 'danger' | 'accent' {
  if (severity === 'critical' || severity === 'error') return 'danger';
  if (severity === 'warn') return 'warn';
  if (severity === 'info' || severity === 'debug') return 'accent';
  return 'neutral';
}

function groupMatches(group: LogGroup, query: string): boolean {
  if (!query) return true;
  return (
    group.title.toLowerCase().includes(query) ||
    group.message.toLowerCase().includes(query) ||
    group.samples.some((sample) => sample.toLowerCase().includes(query))
  );
}

function mergeGroups(existing: readonly LogGroup[], appended: readonly LogGroup[]): LogGroup[] {
  const merged = new Map(existing.map((group) => [group.key, group]));
  for (const group of appended) {
    const current = merged.get(group.key);
    if (!current) {
      merged.set(group.key, group);
      continue;
    }
    merged.set(group.key, {
      ...current,
      count: current.count + group.count,
      lastLine: group.lastLine,
      samples: [...current.samples, ...group.samples]
        .filter((sample, index, list) => list.indexOf(sample) === index)
        .slice(0, 3),
    });
  }
  return [...merged.values()].slice(-2000);
}

export function LogsWindow(_props: WindowProps): React.ReactElement {
  const [view, setView] = React.useState<View>({ status: 'empty' });
  const [activeFile, setActiveFile] = React.useState<string | null>(null);
  const [reloadToken, setReloadToken] = React.useState(0);
  const [folder, setFolder] = React.useState<{ path: string; files: LogFile[] } | null>(null);
  const [folderLoading, setFolderLoading] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [severity, setSeverity] = React.useState<SeverityFilter>('all');
  const suspended = React.useSyncExternalStore(
    subscribeLogsSuspension,
    isLogsSuspended,
    () => false,
  );

  React.useEffect(() => {
    if (!activeFile || suspended) return;
    let cancelled = false;
    let watchId: string | null = null;

    const unsubscribe = subscribeLogEvents((event) => {
      if (event.watchId !== watchId) return;
      if (event.kind === 'append') {
        setView((current) => {
          if (current.status !== 'ready') return current;
          return {
            ...current,
            groups: mergeGroups(current.groups, event.groups),
            watchError: null,
          };
        });
        return;
      }
      if (event.kind === 'reset') {
        setView({
          status: 'ready',
          snapshot: event.snapshot,
          groups: event.snapshot.groups,
          watchError: null,
        });
        return;
      }
      setView((current) =>
        current.status === 'ready' ? { ...current, watchError: event.message } : current,
      );
    });

    void (async () => {
      const opened = await openLogFile(activeFile);
      if (cancelled) return;
      if (!opened.ok) {
        setView({ status: 'error', path: activeFile, message: opened.error.message });
        return;
      }
      setView({
        status: 'ready',
        snapshot: opened.value,
        groups: opened.value.groups,
        watchError: null,
      });
      const started = await startLogWatch(activeFile);
      if (cancelled) {
        if (started.ok) void stopLogWatch(started.value);
        return;
      }
      if (!started.ok) {
        setView((current) =>
          current.status === 'ready'
            ? { ...current, watchError: started.error.message }
            : current,
        );
        return;
      }
      watchId = started.value;
    })();

    return () => {
      cancelled = true;
      unsubscribe();
      if (watchId) void stopLogWatch(watchId);
    };
  }, [activeFile, suspended, reloadToken]);

  const selectFile = (file: string) => {
    setView({ status: 'loading', path: file });
    setQuery('');
    setSeverity('all');
    setActiveFile(file);
  };

  const chooseFile = async () => {
    const picked = await pickLogFile();
    if (!picked.ok) {
      pushToast({ title: 'Could not open the picker', description: picked.error.message, tone: 'danger' });
      return;
    }
    if (picked.value.canceled || !picked.value.path) return;
    setFolder(null);
    selectFile(picked.value.path);
  };

  const chooseFolder = async () => {
    const picked = await pickLogFolder();
    if (!picked.ok) {
      pushToast({ title: 'Could not open the picker', description: picked.error.message, tone: 'danger' });
      return;
    }
    if (picked.value.canceled || !picked.value.path) return;
    setFolderLoading(true);
    const listed = await listLogFolder(picked.value.path);
    setFolderLoading(false);
    if (!listed.ok) {
      pushToast({ title: 'Could not list the folder', description: listed.error.message, tone: 'danger' });
      return;
    }
    setFolder({ path: picked.value.path, files: listed.value });
  };

  const retry = () => {
    if (!activeFile) return;
    setView({ status: 'loading', path: activeFile });
    setReloadToken((value) => value + 1);
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    const modifier = event.ctrlKey || event.metaKey;
    if (!modifier) return;
    if (event.key.toLowerCase() === 'o') {
      event.preventDefault();
      if (event.shiftKey) void chooseFolder();
      else void chooseFile();
      return;
    }
    if (event.key.toLowerCase() === 'r' && activeFile) {
      event.preventDefault();
      retry();
    }
  };

  const groups = view.status === 'ready' ? view.groups : [];
  const normalizedQuery = query.trim().toLowerCase();
  const visibleGroups = groups.filter((group) => {
    if (severity === 'problem' && !['critical', 'error', 'warn'].includes(group.severity)) {
      return false;
    }
    if (severity === 'unknown' && group.patternId !== null) return false;
    return groupMatches(group, normalizedQuery);
  });
  const selectedName =
    view.status === 'ready'
      ? view.snapshot.name
      : activeFile
        ? activeFile.split(/[\\/]/).pop()
        : null;

  return (
    <div
      className="flex h-full min-h-0 flex-col bg-[var(--surface)]"
      onKeyDown={handleKeyDown}
      aria-keyshortcuts="Control+O Control+Shift+O Control+R"
    >
      <header className="flex flex-wrap items-center gap-2 border-b border-[var(--border)] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <ScrollText className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          <h2 className="font-serif-display text-base font-semibold text-[var(--heading)]">
            Log Watcher
          </h2>
          {selectedName && (
            <span className="max-w-[260px] truncate font-mono-code text-xs text-[var(--text-muted)]">
              {selectedName}
            </span>
          )}
          {view.status === 'ready' && (
            <Badge tone={suspended ? 'neutral' : 'ok'}>
              {suspended ? <Pause className="h-3 w-3" aria-hidden="true" /> : <Play className="h-3 w-3" aria-hidden="true" />}
              {suspended ? 'paused' : 'live'}
            </Badge>
          )}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => void chooseFile()}>
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            Open file
          </Button>
          <Button variant="secondary" size="sm" onClick={() => void chooseFolder()}>
            <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
            Open folder
          </Button>
          {activeFile && (
            <Button variant="ghost" size="sm" onClick={retry}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Reload
            </Button>
          )}
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {folder && (
          <aside className="flex w-56 shrink-0 flex-col border-r border-[var(--border)]">
            <div className="border-b border-[var(--border)] px-3 py-2">
              <p className="truncate text-xs font-medium text-[var(--text)]" title={folder.path}>
                {folder.path.split(/[\\/]/).pop()}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                {folder.files.length} log file{folder.files.length === 1 ? '' : 's'}
              </p>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
              {folderLoading && (
                <div className="space-y-1.5 p-1">
                  <Skeleton className="h-8" />
                  <Skeleton className="h-8" />
                  <Skeleton className="h-8" />
                </div>
              )}
              {!folderLoading && folder.files.length === 0 && (
                <p className="p-3 text-xs text-[var(--text-muted)]">
                  No .log or .txt files in this folder.
                </p>
              )}
              {!folderLoading &&
                folder.files.map((file) => (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => selectFile(file.path)}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-[var(--btn-radius)] px-2 py-1.5 text-left text-xs',
                      activeFile === file.path
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'text-[var(--text)] hover:bg-[var(--surface-2)]',
                    )}
                  >
                    <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-mono-code">{file.name}</span>
                      <span className="block text-[11px] text-[var(--text-muted)]">
                        {formatBytes(file.size)}
                      </span>
                    </span>
                  </button>
                ))}
            </div>
          </aside>
        )}

        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4" aria-live="polite">
          {view.status === 'empty' && (
            <EmptyState
              title="No log file open"
              description="Open a single log file, or pick a folder and choose one of its recent .log/.txt files. Soren reads only the tail and watches for new lines."
              actionLabel="Open a log file"
              onAction={() => void chooseFile()}
              illustration={<ScrollText className="h-10 w-10" aria-hidden="true" />}
            />
          )}

          {view.status === 'loading' && (
            <div className="space-y-2" data-testid="logs-loading">
              <Skeleton className="h-10" />
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
            </div>
          )}

          {view.status === 'error' && (
            <ErrorState
              title="Could not read this log"
              message={view.message}
              onRetry={retry}
            />
          )}

          {view.status === 'ready' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--text-muted)]">
                <Badge tone={view.groups.some((group) => group.severity === 'error' || group.severity === 'critical') ? 'danger' : 'ok'}>
                  {view.groups.length} group{view.groups.length === 1 ? '' : 's'}
                </Badge>
                <span>{view.snapshot.lines.length} recent lines</span>
                <span>{formatBytes(view.snapshot.size)}</span>
                <span className="font-mono-code">{view.snapshot.encoding.toUpperCase()}</span>
                {view.snapshot.truncated && <Badge tone="warn">tail only</Badge>}
                <span className="ml-auto">follows appended lines</span>
              </div>

              {view.watchError && (
                <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--warn-soft)] px-3 py-2 text-sm text-[var(--warn)]">
                  Watch warning: {view.watchError}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <label className="sr-only" htmlFor="log-filter">Filter log groups</label>
                <Input
                  id="log-filter"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Filter title or message"
                  className="h-9 w-64"
                />
                <div className="flex items-center gap-1">
                  {(['all', 'problem', 'unknown'] as const).map((value) => (
                    <Button
                      key={value}
                      size="sm"
                      variant={severity === value ? 'secondary' : 'ghost'}
                      aria-pressed={severity === value}
                      onClick={() => setSeverity(value)}
                    >
                      {value === 'all' ? 'All' : value === 'problem' ? 'Problems' : 'No pattern'}
                    </Button>
                  ))}
                </div>
                <span className="ml-auto text-xs text-[var(--text-muted)]">
                  {visibleGroups.length} of {groups.length} shown
                </span>
              </div>

              {groups.length === 0 && (
                <EmptyState
                  title="No lines in the tail"
                  description="The file is empty or contains only blank lines. New lines will appear here as they are written."
                />
              )}

              {groups.length > 0 && visibleGroups.length === 0 && (
                <EmptyState
                  title="No matching groups"
                  description="Clear the filter or switch back to All."
                  actionLabel="Clear filters"
                  onAction={() => {
                    setQuery('');
                    setSeverity('all');
                  }}
                />
              )}

              {visibleGroups.length > 0 && (
                <ul className="space-y-1.5">
                  {visibleGroups.map((group) => (
                    <li key={group.key}>
                      <details className="group rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] open:bg-[var(--surface-2)]">
                        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 px-3 py-2 [&::-webkit-details-marker]:hidden">
                          <ChevronRight
                            className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform group-open:rotate-90"
                            aria-hidden="true"
                          />
                          <Badge tone={severityTone(group.severity)}>{group.severity}</Badge>
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-1.5 text-sm text-[var(--text)]">
                              <span className="font-medium">{group.title}</span>
                              {group.count > 1 && (
                                <Badge tone="neutral">{group.count} repeats</Badge>
                              )}
                            </span>
                            <span className="mt-0.5 block truncate font-mono-code text-xs text-[var(--text-muted)]">
                              {group.message}
                            </span>
                          </span>
                          <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                            line {group.firstLine}
                            {group.lastLine !== group.firstLine ? `–${group.lastLine}` : ''}
                          </span>
                        </summary>
                        <div className="space-y-2 border-t border-[var(--border)] px-3 py-2">
                          {group.explanation && (
                            <p className="text-xs text-[var(--text-muted)]">{group.explanation}</p>
                          )}
                          {group.patternId !== null && (
                            <p className="text-[11px] text-[var(--text-muted)]">
                              Matched rule <span className="font-mono-code">{group.patternId}</span>
                              {' · '}
                              {Math.round(group.confidence * 100)}% rule confidence
                            </p>
                          )}
                          {group.likelyCauses.length > 0 && (
                            <div>
                              <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
                                Likely causes
                              </p>
                              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-[var(--text)]">
                                {group.likelyCauses.map((cause) => (
                                  <li key={cause}>{cause}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {group.suggestedNextStep && (
                            <div>
                              <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
                                Suggested next step
                              </p>
                              <p className="mt-1 text-xs text-[var(--text)]">
                                {group.suggestedNextStep}
                              </p>
                            </div>
                          )}
                          <ul className="space-y-1">
                            {group.samples.map((sample, index) => (
                              <li
                                key={`${group.key}:${index}`}
                                className="overflow-x-auto whitespace-pre-wrap break-all rounded-[var(--radius-sm)] bg-[var(--surface)] px-2 py-1 font-mono-code text-xs text-[var(--text)]"
                              >
                                {sample}
                              </li>
                            ))}
                          </ul>
                          {group.patternId === null && (
                            <p className="text-xs text-[var(--text-muted)]">
                              No known pattern matched this line. It is shown unchanged so you can
                              inspect it.
                            </p>
                          )}
                        </div>
                      </details>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
