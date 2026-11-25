// Benchmark: SqliteStore.open() latency with ~50 MB of data (Phase 6c fix).
// Run with: npm run bench:db

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SqliteStore } from '../src/core/storage/sqliteStore';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-bench-'));
const file = path.join(dir, 'bench.db');

const ROWS = 2000;
const BATCH = 500;
const PAYLOAD = 'x'.repeat(50_000);

const seed = SqliteStore.open(file);
try {
  seed.migrate([
    { version: 1, name: 'bench', sql: 'CREATE TABLE IF NOT EXISTS bench (k TEXT PRIMARY KEY, v TEXT)' },
  ]);
  for (let i = 0; i < ROWS; i += BATCH) {
    seed.exec('BEGIN');
    for (let j = i; j < i + BATCH; j += 1) {
      seed.run('INSERT OR REPLACE INTO bench (k, v) VALUES (?, ?)', [`bench:${j}`, PAYLOAD]);
    }
    seed.exec('COMMIT');
  }
} finally {
  seed.close();
}

const opens: number[] = [];
for (let i = 0; i < 3; i += 1) {
  const start = performance.now();
  const store = SqliteStore.open(file);
  opens.push(performance.now() - start);
  store.close();
}

const sizeMB = (fs.statSync(file).size / 1024 / 1024).toFixed(1);
console.log(`DB size: ${sizeMB} MB (rows=${ROWS}, payload=${Math.round(PAYLOAD.length / 1024)} KB)`);
console.log(
  `SqliteStore.open: ${opens.map((n) => n.toFixed(1)).join(', ')} ms ` +
    `(quick_check every launch; full integrity_check only after unclean shutdown)`,
);
