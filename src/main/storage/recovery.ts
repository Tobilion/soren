// Corrupt-database recovery (Phase 6c fix).
//
// When `SqliteStore.open` fails (corrupt or unreadable database), the main process
// shows a recovery dialog. The corrupt files are moved aside as
// `<db>[-wal|-shm].corrupt-<timestamp>` (never deleted), the user chooses
// restore / start fresh / open the folder, and the decision is logged.

import fs from 'node:fs';
import path from 'node:path';
import { app, dialog, shell } from 'electron';
import { logMainEvent } from '../crash/crashLogging';
import { SqliteStore } from '@/core/storage/sqliteStore';

export interface RecoveryBackup {
  path: string;
  /** Migration version parsed from the backup file name (0 when not a migration backup). */
  version: number;
}

export interface MovedFile {
  original: string;
  target: string;
}

export type RecoveryDecision = 'restored' | 'fresh' | 'canceled';

function migrationBackupVersion(name: string): number | null {
  const match = /\.migrate-v(\d+)\.bak$/.exec(name);
  return match ? Number(match[1]) : null;
}

function corruptStamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
}

/**
 * All valid migration backups for `databaseFile`, newest version first.
 * Validated with `SqliteStore.isValidDatabaseFile` (quick_check).
 */
export function collectValidMigrationBackups(databaseFile: string): RecoveryBackup[] {
  const dir = path.dirname(databaseFile);
  let names: string[] = [];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return [];
  }
  return names
    .map((name) => ({ path: path.join(dir, name), version: migrationBackupVersion(name) }))
    .filter((entry): entry is { path: string; version: number } => entry.version !== null)
    .filter((entry) => SqliteStore.isValidDatabaseFile(entry.path))
    .sort((a, b) => b.version - a.version);
}

/**
 * Move the corrupt database (and its `-wal`/`-shm`) aside as
 * `soren.db.corrupt-<timestamp>`. Never deletes anything; returns the mapping.
 */
export function moveCorruptFilesAside(databaseFile: string): MovedFile[] {
  const stamp = corruptStamp();
  const moved: MovedFile[] = [];
  for (const suffix of ['', '-wal', '-shm']) {
    const original = databaseFile + suffix;
    if (!fs.existsSync(original)) continue;
    const target = databaseFile + `.corrupt-${stamp}` + suffix;
    fs.renameSync(original, target);
    moved.push({ original, target });
  }
  return moved;
}

/** Put moved-aside files back (used when the user cancels the recovery dialog). */
export function restoreMovedAside(moved: MovedFile[]): void {
  for (const { original, target } of moved) {
    if (fs.existsSync(target) && !fs.existsSync(original)) {
      fs.renameSync(target, original);
    }
  }
}

export interface RecoveryDialogInfo {
  databaseFile: string;
  corruptPaths: string[];
  backups: RecoveryBackup[];
}

/**
 * Recovery dialog. Returns the user's decision:
 *  - `restored` — copy the newest valid backup over the database path
 *  - `fresh` — start with a new database (corrupt files stay moved aside)
 *  - `canceled` — open the database folder; nothing else happens
 */
export function presentRecoveryDialog(info: RecoveryDialogInfo): Promise<RecoveryDecision> {
  const backupsText =
    info.backups.length > 0 ? info.backups.map((b) => path.basename(b.path)).join(', ') : 'none';
  const hasRestore = info.backups.length > 0;
  const buttons = hasRestore
    ? ['Restore newest backup', 'Start fresh', 'Open folder', 'Cancel']
    : ['Start fresh', 'Open folder', 'Cancel'];
  return dialog
    .showMessageBox({
      type: 'error',
      buttons,
      defaultId: hasRestore ? 0 : 1,
      cancelId: hasRestore ? 3 : 2,
      title: 'Soren database is corrupt',
      message: 'The Soren database is corrupt. The files were saved with a corruption suffix.',
      detail: `Corrupt files:\n${info.corruptPaths.map((p) => `  ${p}`).join('\n')}\n\nNewest valid backup: ${backupsText}`,
    })
    .then((result) => {
      if (result.response === 0) return 'restored';
      if (result.response === 1) return 'fresh';
      if (result.response === 2) {
        void shell.openPath(path.dirname(info.databaseFile));
      }
      return 'canceled';
    });
}

/**
 * Full recovery flow: collect backups, move corrupt files aside, log, show the
 * dialog. On `restored`, the newest valid backup is copied over the database path.
 * On `canceled`, the moved files are put back before returning.
 */
export async function recoverDatabase(databaseFile: string): Promise<RecoveryDecision> {
  const backups = collectValidMigrationBackups(databaseFile);
  const moved = moveCorruptFilesAside(databaseFile);
  logMainEvent(`Corrupt database moved aside: ${moved.map((m) => m.target).join(', ')}`);

  const decision = await presentRecoveryDialog({
    databaseFile,
    corruptPaths: moved.map((m) => m.target),
    backups,
  });

  if (decision === 'restored' && backups.length > 0) {
    fs.copyFileSync(backups[0].path, databaseFile);
    logMainEvent(`Restored database from backup: ${backups[0].path}`);
  } else if (decision === 'canceled') {
    restoreMovedAside(moved);
  }
  return decision;
}
