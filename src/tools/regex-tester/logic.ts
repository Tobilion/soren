export interface RegexMatchItem {
  index: number;
  match: string;
  groups: string[];
}

export interface RegexRunResult {
  ok: boolean;
  matches: RegexMatchItem[];
  timedOut?: boolean;
  error?: string;
}

export function executeRegexSync(pattern: string, flags: string, sample: string): RegexRunResult {
  if (!pattern) return { ok: true, matches: [] };
  try {
    const cleanFlags = [...new Set(flags.replace(/[^gimsuy]/g, '').split(''))].join('');
    const re = new RegExp(pattern, cleanFlags);
    const matches: RegexMatchItem[] = [];
    if (cleanFlags.includes('g')) {
      let guard = 0;
      let m: RegExpExecArray | null;
      while ((m = re.exec(sample)) !== null && guard < 200) {
        guard += 1;
        matches.push({ index: m.index, match: m[0], groups: m.slice(1).map((g) => g ?? '') });
        if (m[0].length === 0) re.lastIndex += 1;
      }
    } else {
      const m = re.exec(sample);
      if (m) matches.push({ index: m.index, match: m[0], groups: m.slice(1).map((g) => g ?? '') });
    }
    return { ok: true, matches };
  } catch (err) {
    return { ok: false, matches: [], error: err instanceof Error ? err.message : 'Invalid RegExp' };
  }
}

export function runRegexWithTimeout(
  pattern: string,
  flags: string,
  sample: string,
  timeoutMs = 250,
): Promise<RegexRunResult> {
  if (!pattern) return Promise.resolve({ ok: true, matches: [] });
  if (typeof Worker === 'undefined') {
    return Promise.resolve(executeRegexSync(pattern, flags, sample));
  }

  return new Promise((resolve) => {
    let settled = false;
    let worker: Worker | null = null;
    try {
      worker = new Worker(new URL('./regexWorker.ts', import.meta.url), { type: 'module' });
    } catch {
      resolve(executeRegexSync(pattern, flags, sample));
      return;
    }

    const timer = globalThis.setTimeout(() => {
      if (settled) return;
      settled = true;
      worker?.terminate();
      resolve({
        ok: false,
        matches: [],
        timedOut: true,
        error: `Execution timed out after ${timeoutMs}ms (possible catastrophic backtracking).`,
      });
    }, timeoutMs);

    worker.onmessage = (ev: MessageEvent<RegexRunResult>) => {
      if (settled) return;
      settled = true;
      globalThis.clearTimeout(timer);
      worker?.terminate();
      resolve(ev.data);
    };

    worker.onerror = (ev) => {
      if (settled) return;
      settled = true;
      globalThis.clearTimeout(timer);
      worker?.terminate();
      resolve({ ok: false, matches: [], error: ev.message || 'Worker error' });
    };

    worker.postMessage({ pattern, flags, sample });
  });
}

const REGEX_FLAGS_SET = new Set(['g', 'i', 'm', 's', 'u']);

export function formatRegexHistoryInput(pattern: string, flags: string[]): string {
  const cleanFlags = [...new Set(flags.filter((f) => REGEX_FLAGS_SET.has(f)))].join('');
  return `/${pattern}/${cleanFlags}`;
}

export function parseRegexHistoryInput(entry: string): { pattern: string; flags: string[] } {
  const lastSlash = entry.lastIndexOf('/');
  if (entry.startsWith('/') && lastSlash > 0) {
    const pattern = entry.slice(1, lastSlash);
    const flags = [...new Set(entry.slice(lastSlash + 1).split('').filter((f) => REGEX_FLAGS_SET.has(f)))];
    return { pattern, flags };
  }
  return { pattern: entry, flags: [] };
}
