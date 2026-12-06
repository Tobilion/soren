// Phase 10b — project secret scanner.
//
// Reads a registered project tree, respects .gitignore, skips binaries and
// node_modules, enforces a per-file and total size cap, and returns masked
// findings only. Raw matched values stay inside this module.

import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { SecretFinding, SecretScanResult } from '@/contract/powerSecrets';
import { isIgnoredByRules, parseGitignore, type IgnoreRule } from './gitignore';
import { SECRET_RULES, isAllowedSecretCandidate, maskSecret, shannonEntropy } from './rules';

export const DEFAULT_MAX_FILE_BYTES = 1024 * 1024;
export const DEFAULT_MAX_TOTAL_BYTES = 25 * 1024 * 1024;
export const DEFAULT_MAX_FILES = 5000;
export const MAX_FINDINGS = 2000;
const MAX_LINE_SCAN = 10_000;

const SKIP_DIRS = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  'out',
  'coverage',
  '.next',
  '.nuxt',
  '.cache',
  'release',
  'release-audit',
]);

const SKIP_FILES = new Set([
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'bun.lock',
  'Cargo.lock',
  'poetry.lock',
]);

const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.bmp', '.tif', '.tiff',
  '.woff', '.woff2', '.ttf', '.otf', '.eot',
  '.zip', '.gz', '.7z', '.rar', '.tar', '.pdf',
  '.exe', '.dll', '.so', '.dylib', '.bin', '.dat',
  '.db', '.sqlite', '.sqlite3', '.db-wal', '.db-shm',
  '.mp3', '.mp4', '.wav', '.webm', '.mov',
  '.min.js', '.map',
]);

export interface ScanProjectOptions {
  projectId: string;
  projectName: string;
  root: string;
  accepted?: ReadonlySet<string>;
  maxFileBytes?: number;
  maxTotalBytes?: number;
  maxFiles?: number;
  now?: () => number;
}

export interface LineMatch {
  ruleId: string;
  title: string;
  severity: SecretFinding['severity'];
  source: SecretFinding['source'];
  value: string;
  start: number;
  entropy?: number;
}

/** Stable baseline fingerprint: rule + project-relative file + value, no line number. */
export function findingFingerprint(ruleId: string, file: string, secret: string): string {
  return createHash('sha256')
    .update(`${ruleId}\0${file.replace(/\\/g, '/')}\0${secret}`)
    .digest('hex')
    .slice(0, 32);
}

export function findSecretsInLine(line: string): LineMatch[] {
  const scanText = line.length > MAX_LINE_SCAN ? line.slice(0, MAX_LINE_SCAN) : line;
  const matches: LineMatch[] = [];
  const occupied: Array<{ start: number; end: number }> = [];

  for (const rule of SECRET_RULES) {
    rule.pattern.lastIndex = 0;
    for (const match of scanText.matchAll(rule.pattern)) {
      const captureIndex = rule.capture ?? 0;
      const raw = match[captureIndex];
      if (!raw) continue;
      const value = raw.trim();
      if (value.length < 8) continue;
      if (isAllowedSecretCandidate(value)) continue;
      const entropy = shannonEntropy(value);
      if (rule.minEntropy !== undefined && entropy < rule.minEntropy) continue;

      const relativeStart = captureIndex === 0 ? 0 : match[0].indexOf(raw);
      const start = (match.index ?? 0) + Math.max(0, relativeStart);
      const end = start + value.length;
      if (occupied.some((range) => start < range.end && end > range.start)) continue;
      occupied.push({ start, end });
      matches.push({
        ruleId: rule.id,
        title: rule.title,
        severity: rule.severity,
        source: rule.source,
        value,
        start,
        entropy: rule.source === 'entropy' ? Number(entropy.toFixed(2)) : undefined,
      });
    }
  }

  return matches;
}

function isProbablyUtf16(buffer: Buffer): 'utf16le' | 'utf16be' | null {
  const sample = buffer.subarray(0, Math.min(buffer.length, 512));
  if (sample.length < 8) return null;
  let zeroEven = 0;
  let zeroOdd = 0;
  for (let index = 0; index < sample.length; index += 1) {
    if (sample[index] !== 0) continue;
    if (index % 2 === 0) zeroEven += 1;
    else zeroOdd += 1;
  }
  const half = sample.length / 2;
  if (zeroOdd > half * 0.35 && zeroEven < half * 0.1) return 'utf16le';
  if (zeroEven > half * 0.35 && zeroOdd < half * 0.1) return 'utf16be';
  return null;
}

/** Decodes UTF-8/UTF-16 text, or returns null when the buffer is binary. */
export function decodeTextBuffer(buffer: Buffer): string | null {
  if (buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) {
    return buffer.subarray(3).toString('utf8');
  }
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
    return buffer.subarray(2).toString('utf16le');
  }
  if (buffer.length >= 2 && buffer[0] === 0xfe && buffer[1] === 0xff) {
    const body = Buffer.from(buffer.subarray(2));
    for (let index = 0; index + 1 < body.length; index += 2) {
      const low = body[index];
      body[index] = body[index + 1];
      body[index + 1] = low;
    }
    return body.toString('utf16le');
  }
  const utf16 = isProbablyUtf16(buffer);
  if (utf16 === 'utf16le') return buffer.toString('utf16le');
  if (utf16 === 'utf16be') {
    const body = Buffer.from(buffer);
    for (let index = 0; index + 1 < body.length; index += 2) {
      const low = body[index];
      body[index] = body[index + 1];
      body[index + 1] = low;
    }
    return body.toString('utf16le');
  }
  if (buffer.includes(0)) return null;
  return buffer.toString('utf8');
}

interface WalkState {
  filesScanned: number;
  filesSkipped: number;
  bytesScanned: number;
  truncated: boolean;
  findings: SecretFinding[];
}

async function readIgnoreRules(dir: string, relativeDir: string, parent: IgnoreRule[]): Promise<IgnoreRule[]> {
  try {
    const content = await fs.readFile(path.join(dir, '.gitignore'), 'utf8');
    return [...parent, ...parseGitignore(content, relativeDir)];
  } catch {
    return parent;
  }
}

async function scanFile(
  filePath: string,
  relativePath: string,
  options: ScanProjectOptions,
  state: WalkState,
): Promise<void> {
  const extension = path.extname(relativePath).toLowerCase();
  if (BINARY_EXTENSIONS.has(extension) || SKIP_FILES.has(path.basename(relativePath))) {
    state.filesSkipped += 1;
    return;
  }
  let stat;
  try {
    stat = await fs.stat(filePath);
  } catch {
    state.filesSkipped += 1;
    return;
  }
  const maxFileBytes = options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES;
  const maxTotalBytes = options.maxTotalBytes ?? DEFAULT_MAX_TOTAL_BYTES;
  if (stat.size > maxFileBytes || state.bytesScanned + stat.size > maxTotalBytes) {
    state.filesSkipped += 1;
    if (state.bytesScanned + stat.size > maxTotalBytes) state.truncated = true;
    return;
  }
  let buffer: Buffer;
  try {
    buffer = await fs.readFile(filePath);
  } catch {
    state.filesSkipped += 1;
    return;
  }
  const text = decodeTextBuffer(buffer);
  if (text === null) {
    state.filesSkipped += 1;
    return;
  }
  state.filesScanned += 1;
  state.bytesScanned += buffer.length;

  const accepted = options.accepted ?? new Set<string>();
  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    if (state.findings.length >= MAX_FINDINGS) {
      state.truncated = true;
      return;
    }
    const line = lines[index];
    if (!line || line.length < 8) continue;
    for (const match of findSecretsInLine(line)) {
      const file = relativePath.replace(/\\/g, '/');
      const id = findingFingerprint(match.ruleId, file, match.value);
      state.findings.push({
        id,
        ruleId: match.ruleId,
        title: match.title,
        file,
        line: index + 1,
        column: match.start + 1,
        masked: maskSecret(match.value),
        severity: match.severity,
        source: match.source,
        entropy: match.entropy,
        accepted: accepted.has(id),
      });
    }
  }
}

async function walk(
  dir: string,
  relativeDir: string,
  rules: IgnoreRule[],
  options: ScanProjectOptions,
  state: WalkState,
): Promise<void> {
  if (state.truncated) return;
  const localRules = await readIgnoreRules(dir, relativeDir, rules);
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (state.truncated) return;
    const relativePath = relativeDir ? `${relativeDir}/${entry.name}` : entry.name;
    const isDirectory = entry.isDirectory();
    if (entry.isSymbolicLink()) continue;
    if (isIgnoredByRules(localRules, relativePath, isDirectory)) continue;
    if (isDirectory) {
      if (SKIP_DIRS.has(entry.name.toLowerCase())) continue;
      await walk(path.join(dir, entry.name), relativePath, localRules, options, state);
      continue;
    }
    if (!entry.isFile()) continue;
    if (state.filesScanned >= (options.maxFiles ?? DEFAULT_MAX_FILES)) {
      state.truncated = true;
      return;
    }
    await scanFile(path.join(dir, entry.name), relativePath, options, state);
  }
}

export async function scanProject(options: ScanProjectOptions): Promise<SecretScanResult> {
  const startedAt = (options.now ?? Date.now)();
  const state: WalkState = {
    filesScanned: 0,
    filesSkipped: 0,
    bytesScanned: 0,
    truncated: false,
    findings: [],
  };
  await walk(options.root, '', [], options, state);
  state.findings.sort(
    (a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.column - b.column,
  );
  return {
    projectId: options.projectId,
    projectName: options.projectName,
    scannedAt: startedAt,
    durationMs: Math.max(0, (options.now ?? Date.now)() - startedAt),
    filesScanned: state.filesScanned,
    filesSkipped: state.filesSkipped,
    bytesScanned: state.bytesScanned,
    truncated: state.truncated,
    findings: state.findings,
    acceptedCount: state.findings.filter((finding) => finding.accepted).length,
  };
}
