import React from 'react';
import { getServices } from '@/services';
import type {
  FlashcardsImportCounts,
  FlashcardsImportReport,
  FlashcardsImportResult,
} from '@/contract/flashcardsImport';
import { Button, Dialog, pushToast } from '@/ui/primitives';
import { useFlashcardsStore } from './flashcardsStore';

type Phase = 'idle' | 'picking' | 'report' | 'importing' | 'done' | 'error';

const COUNT_LABELS: Array<[keyof FlashcardsImportCounts, string]> = [
  ['years', 'Years'],
  ['semesters', 'Semesters'],
  ['courses', 'Courses'],
  ['topics', 'Topics'],
  ['cards', 'Cards'],
  ['reviews', 'Reviews'],
  ['sessions', 'Study sessions'],
  ['tags', 'Tags'],
  ['media', 'Media'],
];

function CountsTable({ counts }: { counts: FlashcardsImportCounts }): React.ReactElement {
  return (
    <table className="w-full text-xs">
      <thead>
        <tr className="text-[var(--text-muted)]">
          <th className="text-left font-medium py-1">Table</th>
          <th className="text-right font-medium py-1">Source rows</th>
        </tr>
      </thead>
      <tbody>
        {COUNT_LABELS.map(([key, label]) => (
          <tr key={key} className="border-t border-[var(--border)]">
            <td className="py-1">{label}</td>
            <td className="py-1 text-right tabular-nums">{counts[key]}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function shortHash(hash: string): string {
  return hash.length > 16 ? `${hash.slice(0, 8)}…${hash.slice(-8)}` : hash;
}

export function StudyFlashImportModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}): React.ReactElement {
  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()} title="Import StudyFlash Database">
      {open && <StudyFlashImportBody onClose={onClose} />}
    </Dialog>
  );
}

function StudyFlashImportBody({ onClose }: { onClose: () => void }): React.ReactElement {
  const load = useFlashcardsStore((state) => state.load);
  const [phase, setPhase] = React.useState<Phase>('idle');
  const [report, setReport] = React.useState<FlashcardsImportReport | null>(null);
  const [result, setResult] = React.useState<FlashcardsImportResult | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const cancelPending = async (): Promise<void> => {
    if (report) await getServices().flashcards.cancelStudyFlashImport(report.token);
  };

  const choose = async (): Promise<void> => {
    setPhase('picking');
    setError(null);
    const picked = await getServices().flashcards.pickStudyFlashImport();
    if (!picked.ok) {
      setError(picked.error.message);
      setPhase('error');
      return;
    }
    if (!picked.value) {
      setPhase('idle');
      pushToast({
        title: 'No StudyFlash database chosen',
        description: 'StudyFlash import is available only in the desktop app.',
        tone: 'info',
      });
      return;
    }
    setReport(picked.value);
    setPhase('report');
  };

  const confirm = async (): Promise<void> => {
    if (!report) return;
    setPhase('importing');
    setError(null);
    const confirmed = await getServices().flashcards.confirmStudyFlashImport(report.token);
    if (!confirmed.ok) {
      setError(confirmed.error.message);
      setPhase('error');
      return;
    }
    setResult(confirmed.value);
    setReport(null);
    setPhase('done');
    await load(true, true);
    pushToast({
      title: 'StudyFlash import complete',
      description: `${confirmed.value.inserted.cards} cards, ${confirmed.value.inserted.reviews} reviews added.`,
      tone: 'ok',
    });
  };

  const close = (): void => {
    void cancelPending();
    onClose();
  };

  if (phase === 'done' && result) {
    const checks: Array<[string, boolean]> = [
      ['Table counts match', result.verification.countsMatch],
      ['Sample cards identical', result.verification.samplesMatch],
      ['Review totals match', result.verification.reviewTotalsMatch],
      ['Original database unchanged', result.verification.sourceHashUnchanged],
    ];
    return (
      <div className="space-y-3" data-testid="studyflash-import-result">
        <div className="text-sm text-[var(--heading)]">Import verified</div>
        <CountsTable counts={result.inserted} />
        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-2.5 text-xs space-y-1">
          {checks.map(([label, ok]) => (
            <div key={label} className={ok ? 'text-[var(--ok)]' : 'text-[var(--danger)]'}>
              {ok ? '✓' : '✗'} {label}
            </div>
          ))}
          <div className="text-[var(--text-muted)]">
            {result.skippedExisting} existing rows skipped · {result.elapsedMs} ms
          </div>
          <div className="text-[var(--text-muted)] break-all">Backup: {result.backupPath}</div>
        </div>
        <div className="flex justify-end">
          <Button type="button" variant="primary" onClick={onClose}>Done</Button>
        </div>
      </div>
    );
  }

  if (report && (phase === 'report' || phase === 'importing')) {
    const confirming = phase === 'importing';
    return (
      <div className="space-y-3" data-testid="studyflash-import-report">
        <div className="text-xs text-[var(--text-muted)] space-y-0.5">
          <div>Source: <span className="text-[var(--text)]">{report.sourceName}</span></div>
          <div>
            SHA-256: <span className="font-mono-code text-[var(--text)]">{shortHash(report.sourceHash.db)}</span>
          </div>
          <div>
            A copy is reviewed below. The original file is never opened for writing, and
            Soren takes a backup before the import transaction.
          </div>
        </div>
        <CountsTable counts={report.mapped} />
        {!report.canImport && (
          <div className="text-xs text-[var(--danger)]">
            This database has no importable rows. Confirm is disabled.
          </div>
        )}
        {report.duplicates.length > 0 && (
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-2 text-xs max-h-28 overflow-y-auto">
            <div className="font-medium text-[var(--heading)] mb-1">
              Duplicate source keys ({report.duplicates.length})
            </div>
            {report.duplicates.slice(0, 20).map((duplicate) => (
              <div key={`${duplicate.table}:${duplicate.key}`} className="text-[var(--text-muted)]">
                {duplicate.table}: {duplicate.count} rows share key {duplicate.key.slice(0, 10)}…
              </div>
            ))}
          </div>
        )}
        {report.anomalies.length > 0 && (
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-2 text-xs max-h-28 overflow-y-auto">
            <div className="font-medium text-[var(--heading)] mb-1">
              Anomalies ({report.anomalies.length})
            </div>
            {report.anomalies.slice(0, 20).map((anomaly, index) => (
              <div key={`${anomaly.table}:${anomaly.kind}:${index}`} className="text-[var(--text-muted)]">
                {anomaly.table} · {anomaly.kind}: {anomaly.detail}
              </div>
            ))}
          </div>
        )}
        {Object.keys(report.unknownColumns).length > 0 && (
          <div className="text-xs text-[var(--text-muted)]">
            Unmapped columns preserved in `legacy_json`:{' '}
            {Object.entries(report.unknownColumns)
              .map(([table, columns]) => `${table}(${columns.join(', ')})`)
              .join('; ')}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" disabled={confirming} onClick={close}>Cancel</Button>
          <Button
            type="button"
            variant="primary"
            data-testid="studyflash-import-confirm"
            disabled={!report.canImport || confirming}
            onClick={() => void confirm()}
          >
            {confirming ? 'Importing…' : 'Confirm Import'}
          </Button>
        </div>
      </div>
    );
  }

  if (phase === 'error' && error) {
    return (
      <div className="space-y-3" data-testid="studyflash-import-error">
        <div className="text-sm text-[var(--danger)]">Import could not continue</div>
        <div className="text-xs text-[var(--text-muted)]">{error}</div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={close}>Close</Button>
          <Button type="button" variant="primary" onClick={() => void choose()}>Choose Again</Button>
        </div>
      </div>
    );
  }

  const busy = phase === 'picking' || phase === 'importing';
  return (
    <div className="space-y-3">
      <div className="text-xs text-[var(--text-muted)] space-y-1">
        <div>
          Choose the StudyFlash SQLite file (usually <span className="font-mono-code">studyflash.db</span>).
          Soren copies it and its <span className="font-mono-code">-wal</span> /{' '}
          <span className="font-mono-code">-shm</span> sidecars to a temporary folder, then reads only
          that copy.
        </div>
        <div>
          The next screen shows exact source counts, duplicate keys and anomalies before anything is
          written. Nothing is imported until you press Confirm Import, and a backup is taken first.
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
        <Button
          type="button"
          variant="primary"
          data-testid="studyflash-import-pick"
          disabled={busy}
          onClick={() => void choose()}
        >
          {phase === 'picking' ? 'Reading copy…' : 'Choose StudyFlash DB'}
        </Button>
      </div>
    </div>
  );
}
