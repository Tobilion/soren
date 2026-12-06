// Phase 10b — accepted-findings baseline.
//
// The baseline stores only opaque fingerprints (rule + file + value hash).
// It never stores the secret value, so copying the baseline cannot leak a key.

import fs from 'node:fs';
import path from 'node:path';

interface BaselineFile {
  version: 1;
  projectId: string;
  accepted: string[];
}

export interface SecretBaselineStore {
  load(projectId: string): Set<string>;
  accept(projectId: string, findingId: string): number;
  reset(projectId: string): number;
}

function isSafeProjectId(projectId: string): boolean {
  return /^[a-z0-9][a-z0-9:_-]{0,120}$/i.test(projectId);
}

export function createSecretBaselineStore(directory: string): SecretBaselineStore {
  const fileFor = (projectId: string): string => {
    if (!isSafeProjectId(projectId)) {
      throw new Error('Invalid project id for a secrets baseline');
    }
    return path.join(directory, `${projectId}.json`);
  };

  const read = (projectId: string): Set<string> => {
    try {
      const parsed = JSON.parse(fs.readFileSync(fileFor(projectId), 'utf8')) as Partial<BaselineFile>;
      if (parsed.version !== 1 || !Array.isArray(parsed.accepted)) return new Set();
      return new Set(parsed.accepted.filter((value): value is string => typeof value === 'string'));
    } catch {
      return new Set();
    }
  };

  const write = (projectId: string, accepted: Set<string>): void => {
    fs.mkdirSync(directory, { recursive: true });
    const file = fileFor(projectId);
    const temporary = `${file}.tmp`;
    const payload: BaselineFile = {
      version: 1,
      projectId,
      accepted: [...accepted].sort(),
    };
    fs.writeFileSync(temporary, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(temporary, file);
  };

  return {
    load(projectId) {
      return read(projectId);
    },
    accept(projectId, findingId) {
      const accepted = read(projectId);
      accepted.add(findingId);
      write(projectId, accepted);
      return accepted.size;
    },
    reset(projectId) {
      const accepted = new Set<string>();
      write(projectId, accepted);
      return 0;
    },
  };
}
