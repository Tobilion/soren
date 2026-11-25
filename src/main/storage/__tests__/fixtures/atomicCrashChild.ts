// Fixture for atomicJson crash test: writes a temp file and kills the process
// (simulating a hard crash) before `commitTempFile` runs.

import { writeTempFile } from '../../atomicJson';

const file = process.argv[2];
if (!file) throw new Error('usage: atomicCrashChild <file>');
writeTempFile(file, { a: 1 });
process.kill(process.pid, 'SIGKILL');
