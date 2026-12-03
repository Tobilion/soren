import React from 'react';
import { Sparkles, Terminal } from 'lucide-react';
import type { CommandOutputLine, WindowProps } from '@/contract';
import type { ConsolePreflightResult, ConsoleProject } from '@/contract/consoleEngine';
import { getLastConsoleHandoff } from '@/core/commands';
import type { ConsoleCommandPlan, ConsoleInterpretation } from '@/core/commandMatcher';
import { eventBus } from '@/core/eventBus';
import { useServiceStatusStore } from '@/core/services/serviceStatusStore';
import { getServices } from '@/services';
import type { ConsoleHistoryEntry, ConsoleRunHandle } from '@/services/console/console.types';
import { Badge, Button, EmptyState, ErrorState, Skeleton } from '@/ui/primitives';
import { HistorySidebar } from './HistorySidebar';
import { OutputPanel } from './OutputPanel';
import { RiskPlanCard } from './RiskPlanCard';
import { setActiveConsoleRun } from './consoleRuntime';

type PreflightFailure = Extract<ConsolePreflightResult, { ok: false }>;

function joinSubfolder(base: string, child: string): string {
  const separator = base.includes('\\') ? '\\' : '/';
  return `${base.replace(/[\\/]+$/, '')}${separator}${child}`;
}

function subfolderLabel(subfolder: string): string {
  return subfolder.split(/[\\/]/).pop() ?? subfolder;
}

export function ConsoleWindow(_props: WindowProps): React.ReactElement {
  const [input, setInput] = React.useState('');
  const [history, setHistory] = React.useState<ConsoleHistoryEntry[]>([]);
  const [historyState, setHistoryState] = React.useState<'loading' | 'ready' | 'error'>('loading');
  const [historyError, setHistoryError] = React.useState<string | null>(null);

  const [interpreting, setInterpreting] = React.useState(false);
  const [interpretation, setInterpretation] = React.useState<ConsoleInterpretation | null>(null);
  const [interpretError, setInterpretError] = React.useState<string | null>(null);

  const [lines, setLines] = React.useState<CommandOutputLine[]>(() => {
    const handoff = getLastConsoleHandoff();
    return handoff ? handoff.outputLines.map((text) => ({ stream: 'stdout', text })) : [];
  });
  const [commandLabel, setCommandLabel] = React.useState<string | null>(() => {
    return getLastConsoleHandoff()?.rawCommand ?? null;
  });
  const [running, setRunning] = React.useState(false);
  const [exitCode, setExitCode] = React.useState<number | null>(null);
  const [deniedMessage, setDeniedMessage] = React.useState<string | null>(null);
  const [runError, setRunError] = React.useState<string | null>(null);
  const [preflighting, setPreflighting] = React.useState(false);
  const [preflightIssue, setPreflightIssue] = React.useState<{
    plan: ConsoleCommandPlan;
    result: PreflightFailure;
  } | null>(null);
  const activeRunRef = React.useRef<ConsoleRunHandle | null>(null);

  const [projects, setProjects] = React.useState<readonly ConsoleProject[]>([]);
  const [projectsState, setProjectsState] = React.useState<'loading' | 'ready' | 'error'>('loading');
  const [projectError, setProjectError] = React.useState<string | null>(null);
  const [addingProject, setAddingProject] = React.useState(false);

  const [refreshTick, setRefreshTick] = React.useState(0);

  const consoleStatus = useServiceStatusStore((s) => s.statuses.find((x) => x.id === 'console'));
  const retryConsole = useServiceStatusStore((s) => s.retry);
  const engineBooting =
    consoleStatus?.state === 'starting' || consoleStatus?.state === 'degraded';
  const engineFailed = consoleStatus?.state === 'failed';

  const reloadHistory = React.useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  React.useEffect(() => {
    void useServiceStatusStore.getState().hydrate();
  }, []);

  React.useEffect(() => {
    let active = true;
    void getServices()
      .console.refreshProjects()
      .then((res) => {
        if (!active) return;
        if (res.ok) {
          setProjects(res.value);
          setProjectsState('ready');
          setProjectError(null);
        } else {
          setProjectsState('error');
          setProjectError(res.error.message);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const handleAddProject = async () => {
    setAddingProject(true);
    const res = await getServices().console.registerPickedProject();
    setAddingProject(false);
    if (!res.ok) {
      setProjectError(res.error.message);
      return;
    }
    if (res.value) {
      setProjects([...getServices().console.getProjects()]);
      setProjectsState('ready');
      setProjectError(null);
    }
  };

  React.useEffect(() => {
    let active = true;
    void getServices()
      .console.getHistory()
      .then((res) => {
        if (!active) return;
        if (!res.ok) {
          setHistoryError(res.error.message);
          setHistoryState('error');
          return;
        }
        setHistory(res.value);
        setHistoryError(null);
        setHistoryState('ready');
      });
    return () => {
      active = false;
    };
  }, [refreshTick]);

  React.useEffect(() => {
    return eventBus.on('console.openCommand', (payload) => {
      setCommandLabel(payload.rawCommand);
      setLines(payload.outputLines.map((text) => ({ stream: 'stdout', text })));
      setInput(payload.rawCommand);
    });
  }, []);

  React.useEffect(() => {
    return () => {
      activeRunRef.current?.cancel();
      activeRunRef.current = null;
      setActiveConsoleRun(null);
    };
  }, []);

  const handleInterpret = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setInterpreting(true);
    setInterpretError(null);
    setDeniedMessage(null);
    setPreflightIssue(null);
    const res = await getServices().console.interpret(trimmed);
    setInterpreting(false);
    if (!res.ok) {
      setInterpretError(res.error.message);
      setInterpretation(null);
      return;
    }
    setProjects([...getServices().console.getProjects()]);
    setInterpretation(res.value);
  };

  const startRun = (plan: ConsoleCommandPlan) => {
    activeRunRef.current?.cancel();
    setLines([]);
    setExitCode(null);
    setDeniedMessage(null);
    setRunError(null);
    setCommandLabel(plan.resolvedCommand);
    setRunning(true);

    const handle = getServices().console.run(plan, (ev) => {
      if (ev.type === 'line') {
        setLines((prev) => [...prev, ev.line]);
      } else if (ev.type === 'done') {
        setExitCode(ev.exitCode);
      } else if (ev.type === 'error') {
        setExitCode(ev.exitCode ?? 1);
      }
    });

    activeRunRef.current = handle;
    setActiveConsoleRun(handle);
    void handle.done.then((res) => {
      if (activeRunRef.current === handle) {
        activeRunRef.current = null;
        setActiveConsoleRun(null);
      }
      if (!res.ok && res.error.code === 'DENIED') {
        setDeniedMessage(res.error.message);
      } else if (!res.ok) {
        setRunError(res.error.message);
      }
      setRunning(false);
      reloadHistory();
    });
  };

  const handleRunPlan = async (plan: ConsoleCommandPlan) => {
    setPreflightIssue(null);
    setPreflighting(true);
    const result = await getServices().console.preflight(plan);
    setPreflighting(false);
    if (!result.ok) {
      setRunError(result.error.message);
      return;
    }
    if (!result.value.ok) {
      setPreflightIssue({ plan, result: result.value });
      return;
    }
    startRun({ ...plan, cwd: result.value.cwd });
  };

  const handleRunInSubfolder = (subfolder: string) => {
    if (!preflightIssue) return;
    const plan = {
      ...preflightIssue.plan,
      cwd: joinSubfolder(preflightIssue.plan.cwd, subfolder),
    };
    setPreflightIssue(null);
    startRun(plan);
  };

  const handleStop = () => {
    activeRunRef.current?.cancel();
  };

  const handleTogglePin = async (id: string) => {
    const res = await getServices().console.togglePinHistory(id);
    if (res.ok) setHistory(res.value);
  };

  const handleClearHistory = async () => {
    await getServices().console.clearHistory();
    setHistory([]);
  };

  return (
    <div
      data-testid="console-window"
      className="h-full flex bg-[var(--surface-terminal)] text-[var(--terminal-text)] font-mono-code min-h-0 [--text:var(--terminal-text)] [--heading:var(--terminal-text)] [--text-muted:var(--terminal-muted)] [--surface:var(--surface-terminal)] [--surface-2:var(--chrome-terminal-hover)] [--border:var(--terminal-border)] [--border-strong:var(--terminal-border)]"
    >
      <HistorySidebar
        entries={history}
        loading={historyState === 'loading'}
        onRerun={(cmd) => {
          setInput(cmd);
          void handleInterpret(cmd);
        }}
        onTogglePin={(id) => void handleTogglePin(id)}
        onClear={() => void handleClearHistory()}
      />

      <div className="flex-1 min-w-0 flex flex-col min-h-0 p-5 gap-3.5">
        {engineBooting && (
          <div
            role="status"
            data-testid="console-engine-starting"
            className="rounded-[var(--radius-md)] border border-[var(--terminal-border)] bg-[var(--chrome-terminal-hover)]/35 p-2.5 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--terminal-text)]">
              <span>Starting Project Console…</span>
              <span className="text-[var(--terminal-muted)]">{consoleStatus?.detail ?? ''}</span>
            </div>
            <div className="h-1 rounded bg-[var(--chrome-terminal-hover)] overflow-hidden">
              <div className="h-1 w-2/5 rounded bg-[var(--accent)] animate-pulse" />
            </div>
          </div>
        )}
        {engineFailed && (
          <div
            role="alert"
            data-testid="console-engine-failed"
            className="rounded-[var(--radius-md)] border border-[var(--ansi-red)] bg-[var(--danger-soft)] p-2.5 flex items-center justify-between gap-2 text-[11px] text-[var(--terminal-text)]"
          >
            <span>Project Console failed to start{consoleStatus?.detail ? `: ${consoleStatus.detail}` : ''}</span>
            <Button size="sm" variant="secondary" onClick={() => retryConsole('console')}>
              Retry
            </Button>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif-display text-2xl font-semibold text-[var(--terminal-text)]">
            Console
          </h2>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className="text-[11px] text-[var(--terminal-muted)] whitespace-nowrap"
              data-testid="console-mode-status"
            >
              {engineBooting
                ? 'Starting · AI off'
                : engineFailed
                  ? 'Unavailable · AI off'
                  : 'Ready · AI off'}
            </span>
            <button
              type="button"
              disabled
              title="Local AI provider is not configured in Stage A"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] border border-[var(--terminal-border)] text-[11px] text-[var(--terminal-muted)] opacity-60 cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
              AI helper (not configured)
            </button>
          </div>
        </div>

        <div
          data-testid="console-projects"
          className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--terminal-muted)]"
        >
          <span className="uppercase tracking-wide">Projects</span>
          {projectsState === 'loading' && <span>Loading…</span>}
          {projects.map((project) => (
            <span
              key={project.id}
              data-testid={`console-project-item-${project.id}`}
              title={project.path}
              className="px-2 py-0.5 rounded-[var(--radius-sm)] border border-[var(--terminal-border)] text-[var(--terminal-text)]"
            >
              {project.name}
            </span>
          ))}
          <Button
            size="sm"
            variant="secondary"
            data-testid="console-project-add"
            disabled={addingProject}
            onClick={() => void handleAddProject()}
          >
            {addingProject ? 'Choosing…' : 'Add project…'}
          </Button>
          {projectError && (
            <span role="alert" data-testid="console-project-error" className="text-[var(--ansi-red)]">
              {projectError}
            </span>
          )}
        </div>

        {projectsState === 'ready' && projects.length === 0 && (
          <p data-testid="console-no-projects" className="text-xs text-[var(--terminal-muted)]">
            No projects registered. Add a folder to run commands.
          </p>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-0.5">
          {historyState === 'loading' ? (
            <div className="space-y-2.5">
              <Skeleton className="h-20" />
              <Skeleton className="h-20" />
            </div>
          ) : historyState === 'error' ? (
            <ErrorState
              title="Console storage error"
              message="Could not load Console history."
              details={historyError ?? undefined}
              onRetry={() => {
                setHistoryState('loading');
                reloadHistory();
              }}
            />
          ) : interpretError ? (
            <ErrorState
              title="Command matcher error"
              message={interpretError}
              onRetry={() => void handleInterpret(input)}
            />
          ) : interpreting ? (
            <Skeleton className="h-24" />
          ) : interpretation?.status === 'matched' ? (
            <RiskPlanCard
              key={interpretation.plan.id}
              plan={interpretation.plan}
              running={running || preflighting}
              onRun={handleRunPlan}
              onCancel={() => setInterpretation(null)}
            />
          ) : interpretation?.status === 'ambiguous' ? (
            <div
              data-testid="console-ambiguous-card"
              className="rounded-[var(--radius-md)] border border-[var(--terminal-border)] bg-[var(--chrome-terminal-hover)]/45 p-3.5 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-[var(--terminal-text)]">
                  {interpretation.question}
                </p>
                <Badge tone="warn">Ambiguous project</Badge>
              </div>
              <div className="flex flex-wrap gap-2">
                {interpretation.candidates.map((cand) => (
                  <Button
                    key={cand.id}
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setInterpretation({
                        status: 'matched',
                        plan: interpretation.buildWithProject(cand.id),
                      })
                    }
                  >
                    {cand.name} ({cand.id})
                  </Button>
                ))}
              </div>
            </div>
          ) : interpretation?.status === 'no-match' ? (
            <div
              data-testid="console-nomatch-card"
              className="rounded-[var(--radius-md)] border border-[var(--terminal-border)] bg-[var(--chrome-terminal-hover)]/35 p-3.5 space-y-2.5"
            >
              <p className="text-xs text-[var(--terminal-text)]">{interpretation.message}</p>
              <div className="flex flex-wrap gap-1.5">
                {interpretation.suggestions.map((sug) => (
                  <button
                    key={sug}
                    type="button"
                    onClick={() => {
                      setInput(sug);
                      void handleInterpret(sug);
                    }}
                    className="px-2.5 py-1 rounded-[var(--radius-sm)] border border-[var(--terminal-border)] text-xs text-[var(--terminal-muted)] hover:text-[var(--terminal-text)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    {sug}
                  </button>
                ))}
              </div>
            </div>
          ) : lines.length === 0 && !deniedMessage ? (
            <EmptyState
              title="Ready for natural or shell commands"
              description='Try "start the dev server for oja", "run tests in netpulse", or "git reset --hard".'
              illustration={<Terminal className="w-8 h-8 text-[var(--terminal-muted)]" />}
            />
          ) : null}

          {preflightIssue && (
            <div
              data-testid="console-preflight-card"
              role="alert"
              className="rounded-[var(--radius-md)] border border-[var(--ansi-amber)] bg-[var(--warn-soft)] p-3 space-y-2 text-xs text-[var(--terminal-text)]"
            >
              <p>{preflightIssue.result.message}</p>
              {preflightIssue.result.subfolders.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[var(--terminal-muted)]">Run from:</span>
                  {preflightIssue.result.subfolders.map((subfolder) => (
                    <Button
                      key={subfolder}
                      size="sm"
                      variant="secondary"
                      data-testid={`console-preflight-subfolder-${subfolderLabel(subfolder)}`}
                      onClick={() => handleRunInSubfolder(subfolder)}
                    >
                      {subfolderLabel(subfolder)}
                    </Button>
                  ))}
                </div>
              )}
              <div className="flex justify-end">
                <Button size="sm" variant="ghost" onClick={() => setPreflightIssue(null)}>
                  Dismiss
                </Button>
              </div>
            </div>
          )}

          {deniedMessage && (
            <div
              data-testid="console-run-blocked"
              role="alert"
              className="rounded-[var(--radius-md)] border border-[var(--ansi-red)] bg-[var(--danger-soft)] p-3 flex items-center justify-between gap-2 text-xs text-[var(--terminal-text)]"
            >
              <span>{deniedMessage}</span>
              <Badge tone="danger">Blocked</Badge>
            </div>
          )}

          {runError && (
            <div
              data-testid="console-run-error"
              role="alert"
              className="rounded-[var(--radius-md)] border border-[var(--ansi-red)] bg-[var(--danger-soft)] p-3 flex items-center justify-between gap-2 text-xs text-[var(--terminal-text)]"
            >
              <span>{runError}</span>
              <Badge tone="danger">Error</Badge>
            </div>
          )}

          <OutputPanel
            lines={lines}
            running={running}
            exitCode={exitCode}
            commandLabel={commandLabel}
            onStop={handleStop}
            onClear={() => {
              setLines([]);
              setExitCode(null);
              setCommandLabel(null);
            }}
          />
        </div>

        {/* Bottom prompt matching 04-Console-App */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleInterpret(input);
          }}
          className="flex items-center gap-2 pt-1"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              engineBooting
                ? 'Type now — your command is kept while Console starts'
                : projects[0]
                  ? `start the dev server for ${projects[0].id}`
                  : 'Add a project to get started'
            }
            aria-label="Console command input"
            data-testid="console-command-input"
            className="flex-1 min-w-0 h-11 px-4 rounded-[var(--radius-md)] border border-[var(--terminal-border)] bg-[var(--surface-terminal)] text-sm text-[var(--terminal-text)] placeholder:text-[var(--terminal-muted)] focus:outline-2 focus:outline-[var(--accent)]"
          />
          <Button type="submit" variant="primary" size="md" data-testid="console-interpret-btn">
            Plan
          </Button>
        </form>
      </div>
    </div>
  );
}
