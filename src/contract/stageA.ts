// Stage A (browser prototype) export/import — contract types (Phase 6d).
//
// Renderer-safe: Zod schemas, result types, and the pure `dryRunStageA`.
// Main-side engine functions live in `src/main/storage/stageAImport.ts`.

import { z } from 'zod';

export const STAGE_A_EXPORT_VERSION = 1;

export const StageAExportSchema = z.object({
  version: z.literal(STAGE_A_EXPORT_VERSION),
  exportedAt: z.string(),
  entries: z.array(z.object({ key: z.string().min(1), value: z.unknown() })),
});
export type StageAExport = z.infer<typeof StageAExportSchema>;

export interface StageAAnomaly {
  key: string;
  reason: string;
}

export interface StageADryRun {
  entries: Array<{ key: string; value: unknown }>;
  count: number;
  duplicateKeys: string[];
  anomalies: StageAAnomaly[];
}

export interface StageAImportResult {
  dryRun: StageADryRun;
  imported: number;
  /** Set() failures (e.g. keys rejected by the storage engine). */
  anomalies: StageAAnomaly[];
  missing: string[];
}

const stageAEntry = z.object({ key: z.string().min(1), value: z.unknown() });
export const stageADryRunSchema = z.object({
  entries: z.array(stageAEntry),
  count: z.number(),
  duplicateKeys: z.array(z.string()),
  anomalies: z.array(z.object({ key: z.string(), reason: z.string() })),
});
export const stageAImportResultSchema = z.object({
  dryRun: stageADryRunSchema,
  imported: z.number(),
  missing: z.array(z.string()),
  anomalies: z.array(z.object({ key: z.string(), reason: z.string() })),
});

/** Deduplicate entries (first wins); report duplicate keys and non-JSON-serializable values. */
export function dryRunStageA(exportData: StageAExport): StageADryRun {
  const seen = new Set<string>();
  const entries: Array<{ key: string; value: unknown }> = [];
  const duplicateKeys: string[] = [];
  const anomalies: StageAAnomaly[] = [];

  for (const entry of exportData.entries) {
    if (seen.has(entry.key)) {
      if (!duplicateKeys.includes(entry.key)) duplicateKeys.push(entry.key);
      continue;
    }
    seen.add(entry.key);
    if (JSON.stringify(entry.value) === undefined) {
      anomalies.push({ key: entry.key, reason: 'Value is not JSON-serializable' });
      continue;
    }
    entries.push({ key: entry.key, value: entry.value });
  }
  return { entries, count: entries.length, duplicateKeys, anomalies };
}
