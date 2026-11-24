import React from 'react';
import { Check, ShieldAlert, Terminal, XCircle } from 'lucide-react';
import type { CommandPlan } from '@/contract';
import { eventBus } from '@/core/eventBus';
import { getServices } from '@/services';
import { Badge, Button, pushToast } from '@/ui/primitives';

export interface RiskConfirmCardProps {
  commandText: string;
  project: string;
  risk: CommandPlan['risk'];
  reason: string;
  plan?: CommandPlan;
  onDismiss: () => void;
}

export function RiskConfirmCard({
  commandText,
  project,
  risk,
  reason,
  plan,
  onDismiss,
}: RiskConfirmCardProps): React.ReactElement {
  const [confirmProjectText, setConfirmProjectText] = React.useState('');
  const [running, setRunning] = React.useState(false);
  const [outputLines, setOutputLines] = React.useState<string[]>([]);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);

  const canRun =
    risk !== 'blocked' &&
    !running &&
    !done &&
    (risk !== 'high' || confirmProjectText.trim() === project);

  const handleRun = async () => {
    if (!plan || risk === 'blocked') return;
    setRunning(true);
    setErrorMsg(null);
    setOutputLines([]);
    const res = await getServices().command.execute(plan, (line) => {
      setOutputLines((prev) => [...prev, line.text]);
    });
    setRunning(false);
    if (!res.ok) {
      setErrorMsg(res.error.message);
      return;
    }
    setDone(true);
    pushToast({
      title: `Completed: ${plan.rawCommand}`,
      description: res.value.lines[res.value.lines.length - 1]?.text,
      tone: 'ok',
      source: 'command',
    });
  };

  const handleOpenInConsole = () => {
    eventBus.emit('console.openCommand', {
      rawCommand: commandText,
      outputLines,
    });
    eventBus.emit('window.open', { appId: 'console' });
  };

  const badgeTone =
    risk === 'blocked' ? 'danger' : risk === 'high' ? 'danger' : risk === 'medium' ? 'warn' : 'ok';

  return (
    <div
      data-testid="risk-confirm-card"
      className="rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)]/95 p-3.5 shadow-[var(--shadow-md)] space-y-2.5 text-left"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          {risk === 'blocked' ? (
            <XCircle className="w-4 h-4 text-[var(--danger)] shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <ShieldAlert
              className="w-4 h-4 text-[var(--warn)] shrink-0 mt-0.5"
              aria-hidden="true"
            />
          )}
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-xs font-semibold text-[var(--text)]">
                {risk === 'blocked' ? 'Blocked command' : `Mock Command (${project})`}
              </p>
              <Badge tone={badgeTone}>{risk.toUpperCase()}</Badge>
            </div>
            <p className="text-xs text-[var(--text-muted)]">{reason}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss command card"
          className="text-xs text-[var(--text-muted)] hover:text-[var(--text)] px-2 py-1 rounded-[var(--radius-sm)] cursor-pointer"
        >
          Dismiss
        </button>
      </div>

      <pre className="font-mono-code text-xs px-2.5 py-2 rounded-[var(--radius-sm)] bg-[var(--surface-terminal)] text-[var(--terminal-text)] overflow-x-auto whitespace-pre-wrap break-all">
        {commandText}
      </pre>

      {risk === 'high' && !done && (
        <input
          type="text"
          value={confirmProjectText}
          onChange={(e) => setConfirmProjectText(e.target.value)}
          placeholder={`Type "${project}" to create checkpoint & run`}
          aria-label={`Confirm project name ${project}`}
          className="w-full h-9 px-3 text-xs rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text)] focus:outline-2 focus:outline-[var(--accent)]"
        />
      )}

      {outputLines.length > 0 && (
        <div
          data-testid="command-stream-output"
          className="rounded-[var(--radius-sm)] bg-[var(--surface-terminal)] px-2.5 py-2 font-mono-code text-xs text-[var(--terminal-text)] space-y-0.5 max-h-28 overflow-y-auto"
        >
          {outputLines.map((line, i) => (
            <div key={i} className="whitespace-pre-wrap break-all">
              {line}
            </div>
          ))}
        </div>
      )}

      {errorMsg && <p className="text-xs text-[var(--danger)]">{errorMsg}</p>}

      <div className="flex flex-wrap items-center justify-end gap-2">
        {(done || outputLines.length > 0) && (
          <Button size="sm" variant="secondary" onClick={handleOpenInConsole}>
            <Terminal className="w-3.5 h-3.5" />
            Open in Console
          </Button>
        )}
        {risk !== 'blocked' && !done && (
          <Button size="sm" variant="primary" disabled={!canRun} onClick={handleRun}>
            <Check className="w-3.5 h-3.5" />
            {running ? 'Running…' : risk === 'high' ? 'Checkpoint & run' : 'Run command'}
          </Button>
        )}
      </div>
    </div>
  );
}
