// Stage A import/export (Phase 6d).
//
// Export: snapshot of every `soren:*` key (Stage A localStorage layout) as one JSON
// document. Import: validate (Zod), dry-run, then import non-destructively via
// `StorageService.set()` — re-importing the same export is idempotent. A post-import
// verification compares written counts against the dry-run counts.
//
// Contract types live in `src/contract/stageA.ts`.

import { err, type Result } from '@/contract/result';
import type { StorageService } from '@/contract/services';
import { dryRunStageA, STAGE_A_EXPORT_VERSION, type StageAExport } from '@/contract/stageA';

export { dryRunStageA, StageAExportSchema, STAGE_A_EXPORT_VERSION, type StageAExport } from '@/contract/stageA';

export async function importStageA(
  storage: StorageService,
  exportData: StageAExport,
): Promise<{ dryRun: ReturnType<typeof dryRunStageA>; imported: number; anomalies: Array<{ key: string; reason: string }> }> {
  const dryRun = dryRunStageA(exportData);
  const anomalies: Array<{ key: string; reason: string }> = [...dryRun.anomalies];
  let imported = 0;
  for (const entry of dryRun.entries) {
    const res = await storage.set(entry.key, entry.value);
    if (res.ok) {
      imported += 1;
    } else {
      anomalies.push({ key: entry.key, reason: res.error.message });
    }
  }
  return { dryRun, imported, anomalies };
}

/** Export: snapshot all `soren:*` keys. */
export async function exportStageA(storage: StorageService): Promise<Result<StageAExport>> {
  const keysRes = await storage.keys('soren:');
  if (!keysRes.ok) return keysRes;
  const entries: StageAExport['entries'] = [];
  for (const key of keysRes.value) {
    const valueRes = await storage.get(key);
    if (!valueRes.ok) {
      return err({
        code: 'INVALID',
        message: `Cannot read '${key}': ${valueRes.error.message}`,
        retryable: false,
      });
    }
    entries.push({ key, value: valueRes.value });
  }
  return {
    ok: true,
    value: { version: STAGE_A_EXPORT_VERSION, exportedAt: new Date().toISOString(), entries },
  };
}
