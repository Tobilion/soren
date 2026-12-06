import React from 'react';
import { CheckCircle2, FileWarning, RefreshCw, ScanSearch, ShieldAlert } from 'lucide-react';
import type { WindowProps } from '@/contract';
import type { ConsoleProject } from '@/contract/consoleEngine';
import type { SecretFinding, SecretScanResult } from '@/contract/powerSecrets';
import { eventBus } from '@/core/eventBus';
import { listRegisteredProjects } from '@/services/power/projects';
import {
  acceptSecretFinding,
  generateSecretHook,
  resetSecretBaseline,
  scanProjectSecrets,
} from '@/services/power/secrets';
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  Skeleton,
  pushToast,
} from '@/ui/primitives';

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; projects: ConsoleProject[] };

type ScanState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; scan: SecretScanResult };

type FindingFilter = 'all' | 'new' | 'accepted';

function severityTone(severity: SecretFinding['severity']): 'neutral' | 'warn' | 'danger' {
  if (severity === 'critical') return 'danger';
  if (severity === 'high') return 'warn';
  return 'neutral';
}

export function SecretsWindow(_props: WindowProps): React.ReactElement {
  const [load, setLoad] = React.useState<LoadState>({ status: 'loading' });
  const [selectedId, setSelectedId] = React.useState('');
  const [scan, setScan] = React.useState<ScanState>({ status: 'idle' });
  const [filter, setFilter] = React.useState<FindingFilter>('all');
  const [hookOpen, setHookOpen] = React.useState(false);
  const [hook, setHook] = React.useState('');

  const [reloadToken, setReloadToken] = React.useState(0);

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await listRegisteredProjects();
      if (cancelled) return;
      if (!result.ok) {
        setLoad({ status: 'error', message: result.error.message });
        return;
      }
      setLoad({ status: 'ready', projects: result.value });
      setSelectedId((current) => current || (result.value[0]?.id ?? ''));
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  const retryProjects = () => {
    setLoad({ status: 'loading' });
    setReloadToken((value) => value + 1);
  };

  const projects = load.status === 'ready' ? load.projects : [];
  const selected = projects.find((project) => project.id === selectedId);

  const runScan = React.useCallback(async () => {
    if (!selectedId) return;
    setScan({ status: 'loading' });
    const result = await scanProjectSecrets(selectedId);
    if (!result.ok) {
      setScan({ status: 'error', message: result.error.message });
      return;
    }
    setScan({ status: 'ready', scan: result.value });
    setFilter('all');
  }, [selectedId]);

  const acceptFinding = async (finding: SecretFinding) => {
    if (!selected) return;
    const result = await acceptSecretFinding(selected.id, finding.id);
    if (!result.ok) {
      pushToast({ title: 'Could not save the baseline', description: result.error.message, tone: 'danger' });
      return;
    }
    setScan((current) => {
      if (current.status !== 'ready') return current;
      return {
        status: 'ready',
        scan: {
          ...current.scan,
          acceptedCount: result.value,
          findings: current.scan.findings.map((item) =>
            item.id === finding.id ? { ...item, accepted: true } : item,
          ),
        },
      };
    });
  };

  const resetBaseline = async () => {
    if (!selected) return;
    const result = await resetSecretBaseline(selected.id);
    if (!result.ok) {
      pushToast({ title: 'Could not reset the baseline', description: result.error.message, tone: 'danger' });
      return;
    }
    setScan((current) => {
      if (current.status !== 'ready') return current;
      return {
        status: 'ready',
        scan: {
          ...current.scan,
          acceptedCount: 0,
          findings: current.scan.findings.map((item) => ({ ...item, accepted: false })),
        },
      };
    });
    pushToast({ title: 'Baseline cleared', tone: 'ok' });
  };

  const showHook = async () => {
    const result = await generateSecretHook();
    if (!result.ok) {
      pushToast({ title: 'Could not generate the hook', description: result.error.message, tone: 'danger' });
      return;
    }
    setHook(result.value);
    setHookOpen(true);
  };

  const copyHook = async () => {
    try {
      await navigator.clipboard.writeText(hook);
      pushToast({ title: 'Hook copied', tone: 'ok' });
    } catch {
      pushToast({ title: 'Clipboard is unavailable', description: 'Select the hook text and copy it manually.', tone: 'warn' });
    }
  };

  const findings = React.useMemo(() => {
    if (scan.status !== 'ready') return [];
    if (filter === 'new') return scan.scan.findings.filter((finding) => !finding.accepted);
    if (filter === 'accepted') return scan.scan.findings.filter((finding) => finding.accepted);
    return scan.scan.findings;
  }, [filter, scan]);

  const grouped = React.useMemo(() => {
    const map = new Map<string, SecretFinding[]>();
    for (const finding of findings) {
      const list = map.get(finding.file) ?? [];
      list.push(finding);
      map.set(finding.file, list);
    }
    return [...map.entries()];
  }, [findings]);

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && selectedId) {
      event.preventDefault();
      void runScan();
    }
  };

  return (
    <div
      className="flex h-full min-h-0 flex-col bg-[var(--surface)]"
      onKeyDown={handleKeyDown}
      aria-keyshortcuts="Control+Enter"
    >
      <header className="flex flex-wrap items-center gap-2 border-b border-[var(--border)] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          <h2 className="font-serif-display text-base font-semibold text-[var(--heading)]">Secret Scanner</h2>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="secret-project">Project</label>
          <select
            id="secret-project"
            value={selectedId}
            onChange={(event) => {
              setSelectedId(event.target.value);
              setScan({ status: 'idle' });
            }}
            disabled={load.status !== 'ready' || projects.length === 0}
            className="h-9 max-w-[220px] rounded-[var(--btn-radius)] border border-[var(--border)] bg-[var(--surface-2)] px-2 text-sm text-[var(--text)]"
          >
            {projects.length === 0 && <option value="">No projects</option>}
            {projects.map((project) => (
              <option key={project.id} value={project.id}>{project.name}</option>
            ))}
          </select>
          <Button
            variant="primary"
            size="sm"
            onClick={() => void runScan()}
            disabled={!selectedId || scan.status === 'loading'}
          >
            <ScanSearch className="h-3.5 w-3.5" aria-hidden="true" />
            {scan.status === 'loading' ? 'Scanning…' : 'Scan'}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => void showHook()}>
            Pre-push hook
          </Button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-4" aria-live="polite">
        {load.status === 'loading' && (
          <div className="space-y-2" data-testid="secrets-loading">
            <Skeleton className="h-10" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
        )}

        {load.status === 'error' && (
          <ErrorState
            title="Could not load projects"
            message={load.message}
            onRetry={retryProjects}
          />
        )}

        {load.status === 'ready' && projects.length === 0 && (
          <EmptyState
            title="No projects registered"
            description="Add a project in Console first. The scanner only reads projects you chose through the native folder picker."
            actionLabel="Open Console"
            onAction={() => eventBus.emit('window.open', { appId: 'console' })}
          />
        )}

        {load.status === 'ready' && projects.length > 0 && scan.status === 'idle' && (
          <EmptyState
            title="Ready to scan"
            description={`Scan ${selected?.name ?? 'the selected project'} for common key formats and high-entropy secrets. Results are masked.`}
            actionLabel="Scan project"
            onAction={() => void runScan()}
          />
        )}

        {scan.status === 'loading' && (
          <div className="space-y-2" data-testid="secrets-scanning">
            <Skeleton className="h-10" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
        )}

        {scan.status === 'error' && (
          <ErrorState
            title="Scan failed"
            message={scan.message}
            onRetry={() => void runScan()}
          />
        )}

        {scan.status === 'ready' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--text-muted)]">
              <Badge tone={scan.scan.findings.length > 0 ? 'danger' : 'ok'}>
                {scan.scan.findings.length} finding{scan.scan.findings.length === 1 ? '' : 's'}
              </Badge>
              <span>{scan.scan.filesScanned} files scanned</span>
              <span>{scan.scan.filesSkipped} skipped</span>
              <span>{scan.scan.durationMs} ms</span>
              {scan.scan.acceptedCount > 0 && <span>{scan.scan.acceptedCount} accepted</span>}
              {scan.scan.truncated && <Badge tone="warn">Truncated</Badge>}
              <div className="ml-auto flex items-center gap-1.5">
                {(['all', 'new', 'accepted'] as const).map((value) => (
                  <Button
                    key={value}
                    size="sm"
                    variant={filter === value ? 'secondary' : 'ghost'}
                    aria-pressed={filter === value}
                    onClick={() => setFilter(value)}
                  >
                    {value === 'all' ? 'All' : value === 'new' ? 'New' : 'Accepted'}
                  </Button>
                ))}
                {scan.scan.acceptedCount > 0 && (
                  <Button size="sm" variant="ghost" onClick={() => void resetBaseline()}>
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Reset baseline
                  </Button>
                )}
              </div>
            </div>

            {findings.length === 0 ? (
              <EmptyState
                title={scan.scan.findings.length === 0 ? 'No secrets found' : 'Nothing in this filter'}
                description={
                  scan.scan.findings.length === 0
                    ? 'The scanner found no known key formats or high-entropy values in tracked text files.'
                    : 'Switch the filter to see the other findings.'
                }
                illustration={<CheckCircle2 className="h-10 w-10" aria-hidden="true" />}
              />
            ) : (
              <div className="space-y-4">
                {grouped.map(([file, fileFindings]) => (
                  <section key={file} aria-label={file}>
                    <h3 className="mb-1.5 flex items-center gap-1.5 font-mono-code text-xs font-semibold text-[var(--heading)]">
                      <FileWarning className="h-3.5 w-3.5 text-[var(--warn)]" aria-hidden="true" />
                      {file}
                    </h3>
                    <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)]">
                      {fileFindings.map((finding) => (
                        <li key={`${finding.id}:${finding.line}:${finding.column}`} className="flex flex-wrap items-center gap-2 bg-[var(--surface)] px-3 py-2">
                          <Badge tone={severityTone(finding.severity)}>{finding.severity}</Badge>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 text-sm text-[var(--text)]">
                              <span className="font-medium">{finding.title}</span>
                              <span className="text-xs text-[var(--text-muted)]">line {finding.line}</span>
                              {finding.accepted && <Badge tone="neutral">accepted</Badge>}
                            </div>
                            <code className="mt-0.5 block break-all font-mono-code text-xs text-[var(--text-muted)]">
                              {finding.masked}
                            </code>
                          </div>
                          {!finding.accepted && (
                            <Button size="sm" variant="secondary" onClick={() => void acceptFinding(finding)}>
                              Accept
                            </Button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <Dialog
        open={hookOpen}
        onOpenChange={setHookOpen}
        title="Optional pre-push hook"
        description="Soren does not install this hook. Save it as .git/hooks/pre-push and make it executable if you want a staged-file guard."
      >
        <pre className="max-h-72 overflow-auto rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-2)] p-3 font-mono-code text-xs text-[var(--text)]">
          {hook}
        </pre>
        <div className="mt-3 flex justify-end">
          <Button size="sm" variant="secondary" onClick={() => void copyHook()}>
            Copy hook
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
