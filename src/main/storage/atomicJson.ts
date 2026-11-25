// Soren — atomic JSON file writes (Phase 6c).
//
// Order: write temp file → fsync → rename; keep a `.bak` copy of the previous file.
// Used for settings/themes/layouts (validated JSON) — every consumer re-validates
// on read (Zod), so atomic rename gives "all or nothing" semantics.
//
// Split into `writeTempFile` + `commitTempFile` so crash tests can kill a process
// between the temp write and the rename.

import fs from 'node:fs';
import path from 'node:path';

export function writeTempFile(file: string, value: unknown): string {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const json = JSON.stringify(value);
  const tmp = path.join(
    path.dirname(file),
    `${path.basename(file)}.${process.pid}.${Date.now()}.tmp`,
  );
  const handle = fs.openSync(tmp, 'w');
  try {
    fs.writeSync(handle, json, null, 'utf8');
    fs.fsyncSync(handle);
  } finally {
    fs.closeSync(handle);
  }
  return tmp;
}

export function commitTempFile(file: string, tmp: string): void {
  if (fs.existsSync(file)) {
    fs.copyFileSync(file, `${file}.bak`);
  }
  fs.renameSync(tmp, file);
}

export async function atomicWriteJson(file: string, value: unknown): Promise<void> {
  const tmp = writeTempFile(file, value);
  commitTempFile(file, tmp);
}
