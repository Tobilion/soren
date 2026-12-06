import React from 'react';
import { ChevronLeft, ChevronRight, FolderGit2, Play, RefreshCw, Square } from 'lucide-react';
import type { WindowProps } from '@/contract';
import type { ConsoleProject } from '@/contract/consoleEngine';
import type { ConsoleRunEventPayload } from '@/contract/consoleEngine';
import type { GitStatus } from '@/contract/powerLauncher';
import { STORAGE_KEYS } from '@/core/storage';
import { eventBus } from '@/core/eventBus';
import { getServices } from '@/services';
import {
  detectCodeEditor,
  getProjectGitStatus,
  openProjectInEditor,
  startProjectDevServer,
  stopProjectDevServer,
  subscribeConsoleRunEvents,
} from '@/services/power/launcher';
import { listRegisteredProjects } from '@/services/power/projects';
import { useThemeStore } from '@/shell/theme/themeStore';
import { FolderCard } from '@/ui/FolderCard';
import type { FolderFile, FolderMenuItem } from '@/vendor/glass-folder-cards';
import { effectiveAnimationLevel } from '@/ui/motion';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Skeleton,
  Toggle,
  pushToast,
} from '@/ui/primitives';
import { cn } from '@/lib/utils';
import {
  clampLauncherPage,
  launcherPageCount,
  launcherPageSlice,
} from './pagination';

const ART_PRESETS = ['aurora', 'ember', 'dusk', 'glacier', 'verdant'] as const;

type GitEntry =
  | { status: 'ready'; git: GitStatus }
  | { status: 'error'; message: string };

interface DevRun {
  runId: string;
  lines: string[];
  done: boolean;
  error: string | null;
}

type BusyKind = 'starting' | 'stopping' | 'opening';

function gitFiles(entry: GitEntry | undefined): FolderFile[] {
  if (!entry) return [{ name: 'git', meta: 'reading…' }];
  if (entry.status === 'error') return [{ name: 'git', meta: 'unavailable' }];
  const { git } = entry;
  const changes = git.staged + git.unstaged + git.untracked;
  return [
    { name: 'branch', meta: git.detached ? 'detached HEAD' : (git.branch ?? 'unknown') },
    { name: 'changes', meta: changes > 0 ? `${changes} pending` : 'clean' },
    {
      name: 'sync',
      meta: git.upstream ? `${git.ahead} ahead · ${git.behind} behind` : 'no upstream',
    },
    {
      name: 'commit',
      meta: git.lastCommit
        ? `${git.lastCommit.shortHash} ${git.lastCommit.subject}`
        : 'no commits yet',
    },
  ];
}

export function LauncherWindow(_props: WindowProps): React.ReactElement {
  const [projects, setProjects] = React.useState<ConsoleProject[] | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [loadToken, setLoadToken] = React.useState(0);
  const [git, setGit] = React.useState<Record<string, GitEntry>>({});
  const [runs, setRuns] = React.useState<Record<string, DevRun>>({});
  const [busy, setBusy] = React.useState<Record<string, BusyKind | undefined>>({});
  const [editorAvailable, setEditorAvailable] = React.useState<boolean | null>(null);
  const [editorEnabled, setEditorEnabled] = React.useState(true);
  const [page, setPage] = React.useState(0);
  const [refreshToken, setRefreshToken] = React.useState(0);

  const themeId = useThemeStore((state) => state.settings.themeId);
  const animation = useThemeStore((state) => state.settings.animation);
  const reduceTransparency = useThemeStore((state) => state.settings.reduceTransparency);
  const tone: 'light' | 'dark' = themeId === 'cream' ? 'light' : 'dark';

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await listRegisteredProjects();
      if (cancelled) return;
      if (!result.ok) {
        setLoadError(result.error.message);
        setProjects([]);
        return;
      }
      setLoadError(null);
      setProjects(result.value);
    })();
    return () => {
      cancelled = true;
    };
  }, [loadToken]);

  React.useEffect(() => {
    let cancelled = false;
    void detectCodeEditor().then((result) => {
      if (!cancelled && result.ok) setEditorAvailable(result.value);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    void getServices()
      .storage.get<{ openInEditor?: boolean }>(STORAGE_KEYS.LAUNCHER_SETTINGS)
      .then((result) => {
        if (cancelled || !result.ok) return;
        if (typeof result.value?.openInEditor === 'boolean') {
          setEditorEnabled(result.value.openInEditor);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const pageCount = launcherPageCount(projects?.length ?? 0);
  const safePage = clampLauncherPage(page, projects?.length ?? 0);
  const pageProjects = launcherPageSlice(projects ?? [], page);

  React.useEffect(() => {
    if (pageProjects.length === 0) return;
    let cancelled = false;
    for (const project of pageProjects) {
      void getProjectGitStatus(project.id).then((result) => {
        if (cancelled) return;
        setGit((current) => ({
          ...current,
          [project.id]: result.ok
            ? { status: 'ready', git: result.value }
            : { status: 'error', message: result.error.message },
        }));
      });
    }
    return () => {
      cancelled = true;
    };
    // pageProjects is derived from projects/page; refreshToken forces a re-read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projects, safePage, refreshToken]);

  React.useEffect(
    () =>
      subscribeConsoleRunEvents((event: ConsoleRunEventPayload) => {
        setRuns((current) => {
          let changed = false;
          const next: Record<string, DevRun> = { ...current };
          for (const [projectId, run] of Object.entries(current)) {
            if (run.runId !== event.runId) continue;
            changed = true;
            if (event.type === 'line') {
              next[projectId] = {
                ...run,
                lines: [...run.lines, event.text ?? ''].slice(-200),
              };
            } else if (event.type === 'done') {
              next[projectId] = { ...run, done: true };
            } else if (event.type === 'error') {
              next[projectId] = {
                ...run,
                done: true,
                error: event.message ?? 'The dev server stopped unexpectedly.',
              };
            }
          }
          return changed ? next : current;
        });
      }),
    [],
  );

  const refresh = () => {
    setRefreshToken((value) => value + 1);
  };

  const retryLoad = () => {
    setProjects(null);
    setLoadError(null);
    setLoadToken((value) => value + 1);
  };

  const setEditorSetting = (value: boolean) => {
    setEditorEnabled(value);
    void getServices().storage.set(STORAGE_KEYS.LAUNCHER_SETTINGS, { openInEditor: value });
  };

  const markBusy = (projectId: string, kind: BusyKind | null) => {
    setBusy((current) => {
      const next = { ...current };
      if (kind) next[projectId] = kind;
      else delete next[projectId];
      return next;
    });
  };

  const openEditorFor = async (project: ConsoleProject) => {
    if (!editorEnabled) {
      pushToast({
        title: 'Open in editor is off',
        description: 'Turn on “Open in editor” in the launcher header first.',
        tone: 'warn',
      });
      return;
    }
    markBusy(project.id, 'opening');
    const result = await openProjectInEditor(project.id);
    markBusy(project.id, null);
    if (!result.ok) {
      pushToast({ title: 'Could not open the editor', description: result.error.message, tone: 'danger' });
      return;
    }
    pushToast({ title: `Opening ${project.name}`, tone: 'ok' });
  };

  const startDev = async (project: ConsoleProject) => {
    markBusy(project.id, 'starting');
    const result = await startProjectDevServer(project.id, project.devCommand);
    markBusy(project.id, null);
    if (!result.ok) {
      pushToast({ title: 'Dev server did not start', description: result.error.message, tone: 'danger' });
      return;
    }
    setRuns((current) => ({
      ...current,
      [project.id]: { runId: result.value, lines: [], done: false, error: null },
    }));
    pushToast({
      title: `Starting ${project.name}`,
      description: project.devCommand,
      tone: 'ok',
    });
  };

  const stopDev = async (project: ConsoleProject) => {
    const run = runs[project.id];
    if (!run || run.done) return;
    markBusy(project.id, 'stopping');
    await stopProjectDevServer(run.runId);
    markBusy(project.id, null);
    setRuns((current) => {
      const currentRun = current[project.id];
      if (!currentRun) return current;
      return { ...current, [project.id]: { ...currentRun, done: true } };
    });
    pushToast({ title: `Stopped ${project.name}`, tone: 'ok' });
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    const modifier = event.ctrlKey || event.metaKey;
    if (!modifier) return;
    const key = event.key.toLowerCase();
    if (key === 'r') {
      event.preventDefault();
      refresh();
      return;
    }
    if (key === 'pagedown' && safePage < pageCount - 1) {
      event.preventDefault();
      setPage(safePage + 1);
      return;
    }
    if (key === 'pageup' && safePage > 0) {
      event.preventDefault();
      setPage(safePage - 1);
    }
  };

  const editorLabel =
    editorAvailable === null
      ? 'Checking for code…'
      : editorAvailable
        ? 'VS Code detected'
        : 'code not found';

  return (
    <div
      className="flex h-full min-h-0 flex-col bg-[var(--surface)]"
      onKeyDown={handleKeyDown}
      aria-keyshortcuts="Control+R Control+PageUp Control+PageDown"
    >
      <header className="flex flex-wrap items-center gap-2 border-b border-[var(--border)] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <FolderGit2 className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          <h2 className="font-serif-display text-base font-semibold text-[var(--heading)]">
            Project Launcher
          </h2>
          {projects && (
            <span className="text-xs text-[var(--text-muted)]">
              {projects.length} project{projects.length === 1 ? '' : 's'}
            </span>
          )}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <Badge tone={editorAvailable ? 'ok' : 'neutral'}>{editorLabel}</Badge>
          <Toggle
            checked={editorEnabled}
            onCheckedChange={setEditorSetting}
            label="Open in editor"
            ariaLabel="Open projects in the editor"
          />
          <Button variant="secondary" size="sm" onClick={refresh}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-4" aria-live="polite">
        {projects === null && (
          <div className="flex flex-wrap justify-center gap-6" data-testid="launcher-loading">
            {[0, 1, 2, 3].map((index) => (
              <Skeleton key={index} className="h-56 w-64" />
            ))}
          </div>
        )}

        {loadError && (
          <ErrorState
            title="Could not load projects"
            message={loadError}
            onRetry={retryLoad}
          />
        )}

        {projects !== null && !loadError && projects.length === 0 && (
          <EmptyState
            title="No projects registered"
            description="Add a project in Console first. The launcher reads only projects you chose through the native folder picker."
            actionLabel="Open Console"
            onAction={() => eventBus.emit('window.open', { appId: 'console' })}
            illustration={<FolderGit2 className="h-10 w-10" aria-hidden="true" />}
          />
        )}

        {pageProjects.length > 0 && (
          <div className="flex flex-wrap items-start justify-center gap-6">
            {pageProjects.map((project, index) => {
              const gitEntry = git[project.id];
              const run = runs[project.id];
              const running = Boolean(run && !run.done);
              const busyKind = busy[project.id];
              const menu: FolderMenuItem[] = [
                {
                  label: 'Open in editor',
                  onSelect: () => void openEditorFor(project),
                },
                running
                  ? {
                      label: 'Stop dev server',
                      danger: true,
                      onSelect: () => void stopDev(project),
                    }
                  : {
                      label: 'Start dev server',
                      onSelect: () => void startDev(project),
                    },
              ];
              return (
                <section
                  key={project.id}
                  className="flex w-[260px] flex-col items-center gap-2"
                  aria-label={project.name}
                >
                  <FolderCard
                    folderId={project.id}
                    label={project.name}
                    meta={project.stack}
                    files={gitFiles(gitEntry)}
                    tone={tone}
                    art={ART_PRESETS[index % ART_PRESETS.length]}
                    seed={index + 2}
                    action="none"
                    animationOff={effectiveAnimationLevel(animation) === 'off'}
                    glassOff={reduceTransparency}
                    menu={menu}
                  />
                  <div className="flex w-full items-center justify-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => void openEditorFor(project)}
                      disabled={
                        !editorEnabled ||
                        editorAvailable === false ||
                        busyKind !== undefined
                      }
                    >
                      Open
                    </Button>
                    {running ? (
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => void stopDev(project)}
                        disabled={busyKind !== undefined}
                      >
                        <Square className="h-3 w-3" aria-hidden="true" />
                        {busyKind === 'stopping' ? 'Stopping…' : 'Stop dev'}
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => void startDev(project)}
                        disabled={busyKind !== undefined}
                      >
                        <Play className="h-3 w-3" aria-hidden="true" />
                        {busyKind === 'starting' ? 'Starting…' : 'Start dev'}
                      </Button>
                    )}
                  </div>
                  <div className="min-h-[2.5rem] w-full text-center">
                    {gitEntry?.status === 'error' && (
                      <p className="text-xs text-[var(--warn)]">{gitEntry.message}</p>
                    )}
                    {running && (
                      <Badge tone="ok">dev server running</Badge>
                    )}
                    {run?.error && (
                      <p className="text-xs text-[var(--danger)]">{run.error}</p>
                    )}
                    {run && run.lines.length > 0 && (
                      <code
                        className={cn(
                          'mt-1 block truncate font-mono-code text-[11px] text-[var(--text-muted)]',
                        )}
                        title={run.lines.at(-1)}
                      >
                        {run.lines.at(-1)}
                      </code>
                    )}
                    {!running && run?.done && !run.error && (
                      <p className="text-xs text-[var(--text-muted)]">dev server stopped</p>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>

      {pageCount > 1 && (
        <footer className="flex items-center justify-center gap-3 border-t border-[var(--border)] px-4 py-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setPage(Math.max(0, safePage - 1))}
            disabled={safePage === 0}
            aria-label="Previous projects page"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            Previous
          </Button>
          <span className="text-xs text-[var(--text-muted)]">
            Page {safePage + 1} of {pageCount}
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setPage(Math.min(pageCount - 1, safePage + 1))}
            disabled={safePage >= pageCount - 1}
            aria-label="Next projects page"
          >
            Next
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </footer>
      )}
    </div>
  );
}
