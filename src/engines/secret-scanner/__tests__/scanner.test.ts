// Phase 10b — secret scanner engine, baseline, gitignore and IPC tests.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { IpcMain } from 'electron';
import {
  SECRETS_ACCEPT,
  SECRETS_HOOK,
  SECRETS_RESET,
  SECRETS_SCAN,
  SecretScanResponseSchema,
  type SecretScanResponse,
} from '@/contract/powerSecrets';
import { createSecretBaselineStore } from '../baseline';
import { parseGitignore, isIgnoredByRules } from '../gitignore';
import { generatePrePushHook } from '../hook';
import { maskSecret, isAllowedSecretCandidate, shannonEntropy } from '../rules';
import { findSecretsInLine, scanProject } from '../scan';
import { registerSecretsIpcHandlers } from '@/main/power/secretsIpc';

const FIXTURE = path.resolve(__dirname, '../../../../test/fixtures/secret-scan-clean');
const PLANTED_AWS = 'AKIAZ7Q2X9K4M8N6P3R5';
const PLANTED_GITHUB = `ghp_${'A1b2C3d4E5f6G7h8I9j0'.repeat(2).slice(0, 36)}`;

const tempDirs: string[] = [];

async function makeTempRepo(prefix: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), `soren-${prefix}-`));
  tempDirs.push(dir);
  await fs.cp(FIXTURE, dir, { recursive: true });
  return dir;
}

function commitFixture(dir: string): string {
  execFileSync('git', ['init', '-q'], { cwd: dir });
  execFileSync('git', ['add', '-A'], { cwd: dir });
  execFileSync(
    'git',
    ['-c', 'user.email=soren-test@example.com', '-c', 'user.name=Soren Test', 'commit', '-qm', 'fixture'],
    { cwd: dir },
  );
  return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: dir, encoding: 'utf8' }).trim();
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true }).catch(() => {})),
  );
});

describe('secret scanner rules', () => {
  it('masks values and never returns the full candidate', () => {
    expect(maskSecret(PLANTED_AWS)).toBe('AKIA••••••••');
    expect(maskSecret(PLANTED_AWS)).not.toContain(PLANTED_AWS);
    expect(maskSecret('short')).toBe('••••••••');
  });

  it('allows documented examples, UUIDs, hashes and placeholders', () => {
    expect(isAllowedSecretCandidate('AKIAIOSFODNN7EXAMPLE')).toBe(true);
    expect(isAllowedSecretCandidate('wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY')).toBe(true);
    expect(isAllowedSecretCandidate('550e8400-e29b-41d4-a716-446655440000')).toBe(true);
    expect(
      isAllowedSecretCandidate('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'),
    ).toBe(true);
    expect(isAllowedSecretCandidate('your-token-goes-here')).toBe(true);
    expect(isAllowedSecretCandidate('${DB_PASSWORD}')).toBe(true);
    expect(isAllowedSecretCandidate(PLANTED_AWS)).toBe(false);
  });

  it('detects common key formats without duplicates', () => {
    const matches = findSecretsInLine(`const key = '${PLANTED_AWS}';`);
    expect(matches).toHaveLength(1);
    expect(matches[0]?.ruleId).toBe('aws-access-key');
    expect(matches[0]?.value).toBe(PLANTED_AWS);

    const github = findSecretsInLine(`token: ${PLANTED_GITHUB}`);
    expect(github.map((match) => match.ruleId)).toContain('github-token');

    const privateKey = findSecretsInLine('-----BEGIN RSA PRIVATE KEY-----');
    expect(privateKey[0]?.ruleId).toBe('private-key-block');

    const jwt = findSecretsInLine(
      'token=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijklmnop',
    );
    expect(jwt.map((match) => match.ruleId)).toContain('json-web-token');
  });

  it('uses entropy for assignments and rejects low-entropy placeholders', () => {
    const matches = findSecretsInLine('password = "hunter2hunter2"');
    expect(matches.map((match) => match.ruleId)).toContain('generic-quoted-assignment');
    expect(shannonEntropy('hunter2hunter2')).toBeGreaterThan(2.8);
    expect(findSecretsInLine('password = "example-password"')).toHaveLength(0);
  });
});

describe('gitignore matcher', () => {
  it('applies directory, glob and negation rules', () => {
    const rules = parseGitignore(
      ['dist/', 'node_modules/', '*.log', '!src/keep.log', 'src/generated/', '**/temp'].join('\n'),
    );
    expect(isIgnoredByRules(rules, 'dist/bundle.js', false)).toBe(true);
    expect(isIgnoredByRules(rules, 'node_modules/pkg/index.js', false)).toBe(true);
    expect(isIgnoredByRules(rules, 'debug.log', false)).toBe(true);
    expect(isIgnoredByRules(rules, 'src/keep.log', false)).toBe(false);
    expect(isIgnoredByRules(rules, 'src/generated/key.ts', false)).toBe(true);
    expect(isIgnoredByRules(rules, 'a/b/temp/file.txt', false)).toBe(true);
    expect(isIgnoredByRules(rules, 'src/app.ts', false)).toBe(false);
  });

  it('applies nested rules relative to their directory', () => {
    const rootRules = parseGitignore('*.tmp');
    const nestedRules = [...rootRules, ...parseGitignore('*.tmp\n!keep.tmp', 'src')];
    expect(isIgnoredByRules(nestedRules, 'src/x.tmp', false)).toBe(true);
    expect(isIgnoredByRules(nestedRules, 'src/keep.tmp', false)).toBe(false);
    expect(isIgnoredByRules(nestedRules, 'x.tmp', false)).toBe(true);
  });
});

describe('project scanner', () => {
  it('reports zero findings on a named, committed clean fixture repo', async () => {
    const dir = await makeTempRepo('secret-clean');
    const commit = commitFixture(dir);
    const result = await scanProject({
      projectId: 'clean-fixture',
      projectName: 'soren-secret-scan-clean',
      root: dir,
    });
    // Evidence for the Phase 10 audit: repo, commit and count.
    console.log(
      `secret-scan clean repo=${dir} commit=${commit} findings=${result.findings.length} files=${result.filesScanned}`,
    );
    expect(result.findings).toHaveLength(0);
    expect(result.filesScanned).toBeGreaterThan(0);
  });

  it('finds a planted key, skips ignored/binary/oversized files and decodes UTF-16', async () => {
    const dir = await makeTempRepo('secret-planted');
    await fs.mkdir(path.join(dir, 'src'), { recursive: true });
    await fs.writeFile(path.join(dir, 'src', 'config.ts'), `export const key = '${PLANTED_AWS}';\n`);
    await fs.writeFile(path.join(dir, 'src', 'keep.log'), `token=${PLANTED_GITHUB}\n`);
    await fs.mkdir(path.join(dir, 'node_modules', 'pkg'), { recursive: true });
    await fs.writeFile(path.join(dir, 'node_modules', 'pkg', 'index.js'), `const k = '${PLANTED_AWS}';\n`);
    await fs.mkdir(path.join(dir, 'dist'), { recursive: true });
    await fs.writeFile(path.join(dir, 'dist', 'bundle.js'), `const k = '${PLANTED_AWS}';\n`);
    await fs.mkdir(path.join(dir, 'src', 'generated'), { recursive: true });
    await fs.writeFile(path.join(dir, 'src', 'generated', 'ignored.ts'), `const k = '${PLANTED_AWS}';\n`);
    await fs.mkdir(path.join(dir, 'assets'), { recursive: true });
    await fs.writeFile(
      path.join(dir, 'assets', 'data.bin'),
      Buffer.concat([Buffer.from([0, 1, 2, 3, 0]), Buffer.from(PLANTED_AWS)]),
    );
    const utf16 = Buffer.concat([
      Buffer.from([0xff, 0xfe]),
      Buffer.from(`const key = '${PLANTED_AWS}';\n`, 'utf16le'),
    ]);
    await fs.writeFile(path.join(dir, 'src', 'utf16.txt'), utf16);
    await fs.writeFile(path.join(dir, 'src', 'large.txt'), `${'x'.repeat(2048)}${PLANTED_AWS}`);

    const result = await scanProject({
      projectId: 'planted-fixture',
      projectName: 'soren-secret-scan-planted',
      root: dir,
      maxFileBytes: 1024,
    });
    const files = result.findings.map((finding) => finding.file);
    expect(files).toContain('src/config.ts');
    expect(files).toContain('src/keep.log');
    expect(files).toContain('src/utf16.txt');
    expect(files).not.toContain('node_modules/pkg/index.js');
    expect(files).not.toContain('dist/bundle.js');
    expect(files).not.toContain('src/generated/ignored.ts');
    expect(files).not.toContain('assets/data.bin');
    expect(files).not.toContain('src/large.txt');
    expect(result.findings.every((finding) => !finding.masked.includes(PLANTED_AWS))).toBe(true);
    expect(result.filesSkipped).toBeGreaterThanOrEqual(1);
  });

  it('accepts findings through a fingerprint-only baseline', async () => {
    const dir = await makeTempRepo('secret-baseline');
    await fs.writeFile(path.join(dir, 'src', 'config.ts'), `export const key = '${PLANTED_AWS}';\n`);
    const baselineDir = await fs.mkdtemp(path.join(os.tmpdir(), 'soren-secret-baseline-'));
    tempDirs.push(baselineDir);
    const store = createSecretBaselineStore(baselineDir);
    const first = await scanProject({
      projectId: 'baseline-fixture',
      projectName: 'baseline',
      root: dir,
      accepted: store.load('baseline-fixture'),
    });
    expect(first.findings[0]?.accepted).toBe(false);
    const finding = first.findings[0];
    expect(finding).toBeDefined();
    store.accept('baseline-fixture', finding!.id);
    const baselineText = await fs.readFile(path.join(baselineDir, 'baseline-fixture.json'), 'utf8');
    expect(baselineText).not.toContain(PLANTED_AWS);
    expect(baselineText).toContain(finding!.id);

    const second = await scanProject({
      projectId: 'baseline-fixture',
      projectName: 'baseline',
      root: dir,
      accepted: store.load('baseline-fixture'),
    });
    expect(second.findings[0]?.accepted).toBe(true);
    expect(second.acceptedCount).toBe(1);
    expect(store.reset('baseline-fixture')).toBe(0);
  });
});

class FakeIpcMain {
  handlers = new Map<string, (event: unknown, input: unknown) => Promise<unknown>>();
  handle(channel: string, fn: (event: unknown, input: unknown) => Promise<unknown>): void {
    this.handlers.set(channel, fn);
  }
}

describe('secret scanner IPC', () => {
  it('returns masked payloads only, logs counts, and never installs the hook', async () => {
    const dir = await makeTempRepo('secret-ipc');
    await fs.writeFile(path.join(dir, 'src', 'config.ts'), `export const key = '${PLANTED_AWS}';\n`);
    const baselineDir = await fs.mkdtemp(path.join(os.tmpdir(), 'soren-secret-ipc-'));
    tempDirs.push(baselineDir);
    const logs: string[] = [];
    const fake = new FakeIpcMain();
    registerSecretsIpcHandlers({
      registry: {
        find: (id) =>
          id === 'ipc-fixture'
            ? {
                id: 'ipc-fixture',
                name: 'ipc-fixture',
                path: dir,
                stack: 'TypeScript',
                localPathHint: 'ipc-fixture',
                devCommand: 'npm run dev',
                aliases: ['ipc-fixture'],
                scripts: {
                  dev: 'npm run dev',
                  build: 'npm run build',
                  test: 'npm test',
                  lint: 'npm run lint',
                  install: 'npm install',
                },
              }
            : null,
      },
      baselineDir,
      logger: { info: (message) => logs.push(message) },
      ipcMain: fake as unknown as IpcMain,
    });

    const response = (await fake.handlers.get(SECRETS_SCAN)?.({}, { projectId: 'ipc-fixture' })) as SecretScanResponse;
    expect(response.ok).toBe(true);
    expect(SecretScanResponseSchema.safeParse(response).success).toBe(true);
    const serialized = JSON.stringify(response);
    expect(serialized).not.toContain(PLANTED_AWS);
    expect(serialized).toContain('AKIA••••••••');
    expect(logs.join('\n')).not.toContain(PLANTED_AWS);
    expect(logs.join('\n')).toContain('1 findings');

    const findingId = response.ok ? response.scan.findings[0]?.id : undefined;
    expect(findingId).toBeDefined();
    const accepted = (await fake.handlers.get(SECRETS_ACCEPT)?.(
      {},
      { projectId: 'ipc-fixture', findingId },
    )) as { ok: boolean; acceptedCount: number };
    expect(accepted).toEqual({ ok: true, acceptedCount: 1 });

    const reset = (await fake.handlers.get(SECRETS_RESET)?.(
      {},
      { projectId: 'ipc-fixture' },
    )) as { ok: boolean; acceptedCount: number };
    expect(reset).toEqual({ ok: true, acceptedCount: 0 });

    const hook = (await fake.handlers.get(SECRETS_HOOK)?.({}, {})) as { hook: string };
    expect(hook.hook).toContain('git diff --cached');
    expect(hook.hook).toContain('••••••••');
    await expect(
      fs.stat(path.join(dir, '.git', 'hooks', 'pre-push')),
    ).rejects.toThrow();
    expect(generatePrePushHook()).toBe(hook.hook);
  });
});
