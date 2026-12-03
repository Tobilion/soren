import React from 'react';
import { FolderOpen, ShieldAlert, ShieldBan } from 'lucide-react';
import type { ConsoleCommandPlan } from '@/core/commandMatcher';
import { cn } from '@/lib/utils';
import { Badge, Button, Dialog } from '@/ui/primitives';

export interface RiskPlanCardProps {
  plan: ConsoleCommandPlan;
  running: boolean;
  onRun: (plan: ConsoleCommandPlan) => void;
  onCancel: () => void;
}

function CwdRow({ cwd }: { cwd: string }): React.ReactElement {
  return (
    <div
      data-testid="console-plan-cwd"
      className="flex items-start gap-1.5 text-xs text-[var(--terminal-muted)]"
    >
      <FolderOpen className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
      <span className="shrink-0">Runs in</span>
      <code className="text-[var(--terminal-text)] break-all">{cwd}</code>
    </div>
  );
}

export function RiskPlanCard({
  plan,
  running,
  onRun,
  onCancel,
}: RiskPlanCardProps): React.ReactElement {
  const [showExplain, setShowExplain] = React.useState(false);
  const [mediumDialogOpen, setMediumDialogOpen] = React.useState(false);
  const [confirmProject, setConfirmProject] = React.useState('');

  const highConfirmed = confirmProject.trim() === plan.project;

  if (plan.risk === 'blocked') {
    return (
      <div
        data-testid="console-plan-blocked"
        className="rounded-[var(--radius-md)] border border-[var(--ansi-red)] bg-[var(--danger-soft)] p-3.5 space-y-2"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <ShieldBan className="w-4 h-4 text-[var(--ansi-red)] shrink-0" aria-hidden="true" />
              <code className="text-sm text-[var(--terminal-text)] break-all">
                {plan.resolvedCommand}
              </code>
            </div>
            <p className="text-xs text-[var(--ansi-red)]">{plan.reason}</p>
            <CwdRow cwd={plan.cwd} />
          </div>
          <Badge tone="danger">Risk: Blocked</Badge>
        </div>
        <div className="flex items-center justify-between gap-2 text-xs text-[var(--terminal-muted)]">
          <span>Execution disabled by Soren safety engine ({plan.safety.matchedRule}).</span>
          <Button size="sm" variant="ghost" onClick={onCancel}>
            Dismiss
          </Button>
        </div>
      </div>
    );
  }

  if (plan.risk === 'high') {
    return (
      <div
        data-testid="console-plan-high"
        className="rounded-[var(--radius-md)] border border-[var(--ansi-amber)] bg-[var(--warn-soft)] p-3 space-y-2.5"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[var(--ansi-amber)] shrink-0" aria-hidden="true" />
              <code className="text-sm text-[var(--terminal-text)] break-all">
                {plan.resolvedCommand}
              </code>
            </div>
            <p className="text-xs text-[var(--terminal-text)]">
              A checkpoint will be created first.
            </p>
            <p className="text-xs text-[var(--terminal-muted)]">{plan.reason}</p>
            <CwdRow cwd={plan.cwd} />
          </div>
          <Badge tone="warn">Risk: High</Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={confirmProject}
            onChange={(e) => setConfirmProject(e.target.value)}
            placeholder={`Type "${plan.project}" to confirm`}
            aria-label={`Type project name ${plan.project} to confirm high-risk command`}
            data-testid="console-high-confirm-input"
            className="flex-1 min-w-[140px] h-8 px-2.5 rounded-[var(--radius-sm)] border border-[var(--terminal-border)] bg-[var(--surface-terminal)] text-xs text-[var(--terminal-text)] placeholder:text-[var(--terminal-muted)] focus:outline-2 focus:outline-[var(--ansi-amber)]"
          />
          <Button
            size="sm"
            variant="ghost"
            className="border border-[var(--terminal-border)] text-[var(--terminal-text)]"
            onClick={onCancel}
          >
            Cancel
          </Button>
          <Button
            size="sm"
            variant="primary"
            disabled={!highConfirmed || running}
            data-testid="console-high-run-btn"
            onClick={() => onRun(plan)}
          >
            Checkpoint &amp; run
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid={`console-plan-${plan.risk}`}
      className="rounded-[var(--radius-md)] border border-[var(--terminal-border)] bg-[var(--chrome-terminal-hover)]/45 p-3.5 space-y-2.5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <code className="text-sm text-[var(--terminal-text)] break-all block">
            {plan.resolvedCommand}
          </code>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--terminal-muted)]">
            <span>{plan.project}</span>
            {plan.fuzzyCorrectedFrom && (
              <span className="text-[var(--ansi-cyan)]">
                (matched &ldquo;{plan.fuzzyCorrectedFrom}&rdquo;)
              </span>
            )}
          </div>
          <CwdRow cwd={plan.cwd} />
        </div>

        <Badge tone={plan.risk === 'low' ? 'ok' : 'warn'}>
          Risk: {plan.risk === 'low' ? 'Low' : 'Medium'}
        </Badge>
      </div>

      {showExplain && (
        <div
          data-testid="console-plan-explain"
          className="rounded-[var(--radius-sm)] border border-[var(--terminal-border)] bg-[var(--surface-terminal)] p-2.5 text-xs space-y-1 text-[var(--terminal-muted)]"
        >
          <p className="text-[var(--terminal-text)]">{plan.explanation}</p>
          <ul className="list-disc pl-4 space-y-0.5">
            {plan.steps.map((s, idx) => (
              <li key={idx}>{s}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setShowExplain((v) => !v)}
          data-testid="console-explain-btn"
        >
          {showExplain ? 'Hide steps' : 'Explain'}
        </Button>
        {plan.risk === 'low' ? (
          <Button
            size="sm"
            variant="primary"
            disabled={running}
            data-testid="console-low-run-btn"
            onClick={() => onRun(plan)}
          >
            Run
          </Button>
        ) : (
          <Button
            size="sm"
            variant="primary"
            disabled={running}
            data-testid="console-medium-run-btn"
            onClick={() => setMediumDialogOpen(true)}
          >
            Run…
          </Button>
        )}
      </div>

      <Dialog
        open={mediumDialogOpen}
        onOpenChange={setMediumDialogOpen}
        title="Confirm workspace command"
        description={plan.reason}
      >
        <div className="space-y-3">
          <CwdRow cwd={plan.cwd} />
          <pre
            className={cn(
              'font-mono-code text-xs p-2.5 rounded-[var(--radius-sm)]',
              'bg-[var(--surface-terminal)] text-[var(--terminal-text)] overflow-x-auto',
            )}
          >
            {plan.resolvedCommand}
          </pre>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setMediumDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              data-testid="console-medium-confirm-btn"
              onClick={() => {
                setMediumDialogOpen(false);
                onRun(plan);
              }}
            >
              Confirm &amp; run
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
