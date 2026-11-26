import React from 'react';
import { Download, Upload } from 'lucide-react';
import { z } from 'zod';
import {
  AppearanceSettingsSchema,
  SceneSchema,
  WindowSettingsSchema,
  WorkspaceSnapshotSchema,
} from '@/contract';
import type { StageAExport, StageAImportResult } from '@/contract/stageA';
import { useSceneStore } from '@/core/scenes/sceneStore';
import type { ShortcutId } from '@/core/shortcutDefaults';
import { useWindowSettingsStore } from '@/shell/chrome/windowSettingsStore';
import { useLayoutStore } from '@/shell/layout/layoutStore';
import { useShortcutStore } from '@/shell/shortcuts/shortcutStore';
import { useThemeStore } from '@/shell/theme/themeStore';
import { Badge, Button, pushToast } from '@/ui/primitives';

const SettingsBackupSchema = z.object({
  version: z.literal(1),
  exportedAt: z.string(),
  appearance: AppearanceSettingsSchema.optional(),
  windows: WindowSettingsSchema.optional(),
  workspaces: z.array(WorkspaceSnapshotSchema).optional(),
  shortcutOverrides: z.record(z.string(), z.string()).optional(),
  scenes: z.array(SceneSchema).optional(),
});

export function BackupPage(): React.ReactElement {
  const appearance = useThemeStore((s) => s.settings);
  const restoreAppearanceFromBackup = useThemeStore((s) => s.restoreAppearanceFromBackup);
  const windowSettings = useWindowSettingsStore((s) => s.settings);
  const restoreWindowsFromBackup = useWindowSettingsStore((s) => s.restoreFromBackup);
  const workspaces = useLayoutStore((s) => s.workspaces);
  const restoreWorkspaceSnapshot = useLayoutStore((s) => s.restoreWorkspaceSnapshot);
  const bindings = useShortcutStore((s) => s.bindings);
  const rebindShortcut = useShortcutStore((s) => s.rebind);
  const scenes = useSceneStore((s) => s.scenes);
  const createScene = useSceneStore((s) => s.createScene);
  const updateScene = useSceneStore((s) => s.updateScene);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const stageAFileRef = React.useRef<HTMLInputElement | null>(null);
  const [lastSummary, setLastSummary] = React.useState<string | null>(null);
  const [stageAStatus, setStageAStatus] = React.useState<string | null>(null);

  const handleExport = () => {
    const shortcutOverrides: Record<string, string> = {};
    for (const b of bindings) {
      if (b.combo !== b.defaultCombo) shortcutOverrides[b.id] = b.combo;
    }
    const payload = {
      version: 1 as const,
      exportedAt: new Date().toISOString(),
      appearance,
      windows: windowSettings,
      workspaces,
      shortcutOverrides,
      scenes,
    };
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `soren-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setLastSummary(
      `Exported appearance, window style (${windowSettings.style}), ${workspaces.length} workspaces, and ${scenes.length} scenes.`,
    );
    pushToast({ title: 'Backup exported', tone: 'ok' });
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = SettingsBackupSchema.safeParse(JSON.parse(await file.text()));
      if (!parsed.success) {
        pushToast({
          title: 'Invalid backup archive',
          description: 'JSON failed schema validation.',
          tone: 'danger',
        });
        return;
      }

      const data = parsed.data;
      let restoredParts = 0;
      if (data.appearance && restoreAppearanceFromBackup(data.appearance)) restoredParts++;
      if (data.windows && restoreWindowsFromBackup(data.windows)) restoredParts++;
      if (data.workspaces) {
        for (const ws of data.workspaces) {
          if (restoreWorkspaceSnapshot(ws)) restoredParts++;
        }
      }
      if (data.shortcutOverrides) {
        for (const [id, combo] of Object.entries(data.shortcutOverrides)) {
          rebindShortcut(id as ShortcutId, combo);
        }
        restoredParts++;
      }
      if (data.scenes) {
        const existingIds = new Set(scenes.map((s) => s.id));
        for (const sc of data.scenes) {
          if (existingIds.has(sc.id)) {
            updateScene(sc.id, sc);
          } else {
            createScene({
              name: sc.name,
              icon: sc.icon,
              description: sc.description,
              actions: sc.actions,
            });
          }
        }
        restoredParts++;
      }

      setLastSummary(`Restored ${restoredParts} section(s) from ${file.name}.`);
      pushToast({ title: 'Backup restored', description: file.name, tone: 'ok' });
    } catch {
      pushToast({
        title: 'Import failed',
        description: 'Could not read or parse backup JSON.',
        tone: 'danger',
      });
    } finally {
      e.target.value = '';
    }
  };

  // Stage A (browser prototype) data lives in the SQLite KV store; export/import
  // uses the typed IPC bridge (`storage:stageA:*`). Moved here from the Notes top bar.
  const handleExportStageA = async (): Promise<void> => {
    setStageAStatus('Exporting Stage A data…');
    try {
      const res = await window.soren.invoke<StageAExport>('storage:stageA:export', {});
      const blob = new Blob([JSON.stringify(res, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `soren-stageA-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setStageAStatus(`Exported ${res.entries.length} entries.`);
    } catch (error) {
      setStageAStatus(`Export failed: ${(error as Error).message}`);
    }
  };

  const handleImportStageA = async (file: File): Promise<void> => {
    setStageAStatus('Reading Stage A export…');
    try {
      const data = JSON.parse(await file.text());
      const res = await window.soren.invoke<StageAImportResult>('storage:stageA:import', { data });
      const anomalies = res.anomalies?.length ? `, ${res.anomalies.length} anomalies` : '';
      setStageAStatus(`Imported ${res.imported} entries${anomalies}.`);
    } catch (error) {
      setStageAStatus(`Import failed: ${(error as Error).message}`);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-serif-display text-2xl font-semibold text-[var(--heading)]">
          Backup &amp; Export
        </h2>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Export or restore your Soren shell configuration: appearance, window style, workspaces,
          shortcuts, and scenes.
        </p>
      </div>

      <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)]/60 p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="neutral">Theme: {appearance.themeId}</Badge>
          <Badge tone="neutral">Window Style: {windowSettings.style}</Badge>
          <Badge tone="neutral">{workspaces.length} Workspaces</Badge>
          <Badge tone="neutral">{scenes.length} Scenes</Badge>
        </div>

        <div className="flex items-center gap-2 flex-wrap pt-1">
          <Button
            size="sm"
            variant="primary"
            data-testid="backup-export-btn"
            onClick={handleExport}
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON Backup
          </Button>
          <Button
            size="sm"
            variant="secondary"
            data-testid="backup-import-btn"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="w-3.5 h-3.5" />
            Import Backup
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            data-testid="backup-file-input"
            className="hidden"
            onChange={handleImport}
          />
        </div>

        {lastSummary && (
          <p className="text-xs text-[var(--text-muted)]" data-testid="backup-status">
            {lastSummary}
          </p>
        )}
      </div>

      <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)]/60 p-4 space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-[var(--heading)]">Stage A prototype data</h3>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Export a JSON snapshot of the browser prototype keys, or import one
            non-destructively (idempotent, with a dry-run report available in the main process).
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            size="sm"
            variant="secondary"
            data-testid="backup-stage-a-export"
            onClick={() => void handleExportStageA()}
          >
            <Download className="w-3.5 h-3.5" />
            Export Stage A
          </Button>
          <Button
            size="sm"
            variant="secondary"
            data-testid="backup-stage-a-import"
            onClick={() => stageAFileRef.current?.click()}
          >
            <Upload className="w-3.5 h-3.5" />
            Import Stage A
          </Button>
          <input
            ref={stageAFileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) {
                void handleImportStageA(file);
                event.target.value = '';
              }
            }}
          />
        </div>
        {stageAStatus && (
          <p className="text-xs text-[var(--text-muted)]" data-testid="backup-stage-a-status">
            {stageAStatus}
          </p>
        )}
      </div>
    </div>
  );
}
