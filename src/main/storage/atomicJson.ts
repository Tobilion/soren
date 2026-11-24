// Atomic JSON file writes (Soren Stage B, Phase 6c).
//
// Order: write temp file → fsync → rename; keep a `.bak` copy of the previous file.
// Used for settings/themes/layouts (validated JSON) — every consumer re-validates
// on read (Zod), so atomic rename gives "all or nothing" semantics.

import fs from 'node:fs';
import path from 'node:path';

export async function atomicWriteJson(file: string, value: unknown): Promise<void> {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const json = JSON.stringify(value, null, 2);
  const tmp = path.join(path.dirname(file), `${path.basename(file)}.${process.pid}.${Date.now()}.tmp`);
  const handle = await fs.promises.open(tmp, 'w');
  try {
    await handle.writeFile(json, 'utf8');
    await handle.sync(); // fsync before rename
  } finally {
    await handle.close();
  }
  if (fs.existsSync(file)) {
    fs.copyFileSync(file, `${file}.bak`);
  }
  fs.renameSync(tmp, file);
}
