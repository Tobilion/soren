import React from 'react';
import { Sparkles } from 'lucide-react';
import type { ConsoleProject } from '@/contract/consoleEngine';
import { Button } from '@/ui/primitives';

export interface ConsoleHeaderProps {
  projects: readonly ConsoleProject[];
  projectsState: 'loading' | 'ready' | 'error';
  projectError: string | null;
  addingProject: boolean;
  engineBooting: boolean;
  engineFailed: boolean;
  engineDetail: string | null;
  onAddProject: () => void;
  onRetryEngine: () => void;
}

export function ConsoleHeader({
  projects,
  projectsState,
  projectError,
  addingProject,
  engineBooting,
  engineFailed,
  engineDetail,
  onAddProject,
  onRetryEngine,
}: ConsoleHeaderProps): React.ReactElement {
  return (
    <>
      <div className="px-4 pt-3 pb-2 border-b border-[var(--border)] space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif-display text-xl font-semibold text-[var(--heading)]">
            Console
          </h2>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className="text-[11px] text-[var(--text-muted)] whitespace-nowrap"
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
              data-testid="console-ai-slot"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] border border-[var(--border)] text-[11px] text-[var(--text-muted)] opacity-60 cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
              AI helper (not configured)
            </button>
          </div>
        </div>

        <div
          data-testid="console-projects"
          className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)]"
        >
          <span className="uppercase tracking-wide">Projects</span>
          {projectsState === 'loading' && <span>Loading…</span>}
          {projects.map((project) => (
            <span
              key={project.id}
              data-testid={`console-project-item-${project.id}`}
              title={project.path}
              className="px-2 py-0.5 rounded-[var(--radius-sm)] border border-[var(--border)] text-[var(--text)]"
            >
              {project.name}
            </span>
          ))}
          <Button
            size="sm"
            variant="secondary"
            data-testid="console-project-add"
            disabled={addingProject}
            onClick={onAddProject}
          >
            {addingProject ? 'Choosing…' : 'Add project…'}
          </Button>
          {projectsState === 'ready' && projects.length === 0 && (
            <span data-testid="console-no-projects" className="text-[var(--text-muted)]">
              No projects registered. Add a folder to run commands.
            </span>
          )}
          {projectError && (
            <span role="alert" data-testid="console-project-error" className="text-[var(--danger)]">
              {projectError}
            </span>
          )}
        </div>
      </div>

      {engineBooting && (
        <div
          role="status"
          data-testid="console-engine-starting"
          className="mx-4 mt-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-2.5 space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text)]">
            <span>Starting Project Console…</span>
            <span className="text-[var(--text-muted)]">{engineDetail ?? ''}</span>
          </div>
          <div className="h-1 rounded bg-[var(--border)] overflow-hidden">
            <div className="h-1 w-2/5 rounded bg-[var(--accent)] animate-pulse" />
          </div>
        </div>
      )}
      {engineFailed && (
        <div
          role="alert"
          data-testid="console-engine-failed"
          className="mx-4 mt-2 rounded-[var(--radius-md)] border border-[var(--danger)] bg-[var(--danger-soft)] p-2.5 flex items-center justify-between gap-2 text-[11px] text-[var(--text)]"
        >
          <span>
            Project Console failed to start{engineDetail ? `: ${engineDetail}` : ''}
          </span>
          <Button size="sm" variant="secondary" onClick={onRetryEngine}>
            Retry
          </Button>
        </div>
      )}
    </>
  );
}
