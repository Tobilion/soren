// Phase 10c — port manager engine tests.
//
// Parser and policy tests use fixed command output. The only real process this
// file terminates is a dummy Node child spawned by the test itself.

import { spawn, type ChildProcess } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';
import {
  checkProtectedProcess,
  normalizeProcessName,
  parseNetstat,
  parseTasklistCsv,
} from '../netstat';
import { createPortsService, type PortsDeps } from '../processes';

const NETSTAT_SAMPLE = `
Active Connections

  Proto  Local Address          Foreign Address        State           PID
  TCP    0.0.0.0:135            0.0.0.0:0              LISTENING       944
  TCP    0.0.0.0:445            0.0.0.0:0              LISTENING       4
  TCP    127.0.0.1:5173         0.0.0.0:0              LISTENING       12345
  TCP    127.0.0.1:5173         127.0.0.1:52000        ESTABLISHED     12345
  TCP    [::]:3000              [::]:0                 LISTENING       777
  UDP    0.0.0.0:5353           *:*                                    1500
  UDP    [::]:5353              *:*                                    1500
`;

const TASKLIST_SAMPLE = [
  '"System Idle Process","0","Services","0","8 K"',
  '"node.exe","12345","Console","1","45,000 K"',
  '"Soren.exe","777","Console","1","120,000 K"',
  '"weird, name.exe","1500","Console","1","1,000 K"',
].join('\r\n');

describe('netstat and tasklist parsing', () => {
  it('keeps listening TCP and UDP sockets with their PIDs', () => {
    const ports = parseNetstat(NETSTAT_SAMPLE);
    expect(ports).toEqual([
      { protocol: 'TCP', localAddress: '0.0.0.0:135', port: 135, state: 'LISTENING', pid: 944, processName: '' },
      { protocol: 'TCP', localAddress: '0.0.0.0:445', port: 445, state: 'LISTENING', pid: 4, processName: '' },
      { protocol: 'TCP', localAddress: '[::]:3000', port: 3000, state: 'LISTENING', pid: 777, processName: '' },
      { protocol: 'TCP', localAddress: '127.0.0.1:5173', port: 5173, state: 'LISTENING', pid: 12345, processName: '' },
      { protocol: 'UDP', localAddress: '0.0.0.0:5353', port: 5353, state: 'BOUND', pid: 1500, processName: '' },
      { protocol: 'UDP', localAddress: '[::]:5353', port: 5353, state: 'BOUND', pid: 1500, processName: '' },
    ]);
  });

  it('parses CSV tasklist output including quoted commas', () => {
    const names = parseTasklistCsv(TASKLIST_SAMPLE);
    expect(names.get(12345)).toBe('node.exe');
    expect(names.get(777)).toBe('Soren.exe');
    expect(names.get(1500)).toBe('weird, name.exe');
    expect(names.get(0)).toBe('System Idle Process');
  });

  it('normalizes executable names for comparison', () => {
    expect(normalizeProcessName(' Node.EXE ')).toBe('node');
    expect(normalizeProcessName('soren')).toBe('soren');
  });
});

describe('protected process policy', () => {
  it('protects kernel, shell, Soren and unknown processes', () => {
    expect(checkProtectedProcess('System', 4, 100, 200).protected).toBe(true);
    expect(checkProtectedProcess('explorer.exe', 900, 100, 200).protected).toBe(true);
    expect(checkProtectedProcess('Soren.exe', 5000, 100, 200).protected).toBe(true);
    expect(checkProtectedProcess('node.exe', 100, 100, 200).protected).toBe(true);
    expect(checkProtectedProcess('node.exe', 200, 100, 200).protected).toBe(true);
    expect(checkProtectedProcess('', 3000, 100, 200).protected).toBe(true);
    expect(checkProtectedProcess('node.exe', 3000, 100, 200).protected).toBe(false);
  });
});

interface FakeState {
  tasklist: string;
  path: string | null;
  killed: number[];
}

function fakeDeps(state: FakeState): PortsDeps {
  return {
    runNetstat: async () => NETSTAT_SAMPLE,
    runTasklist: async () => state.tasklist,
    fetchPath: async () => state.path,
    kill: async (pid) => {
      state.killed.push(pid);
    },
    now: () => 1000,
  };
}

describe('guarded kill', () => {
  it('lists ports joined with process names', async () => {
    const service = createPortsService(fakeDeps({ tasklist: TASKLIST_SAMPLE, path: null, killed: [] }));
    const result = await service.list();
    expect(result.capturedAt).toBe(1000);
    expect(result.ports.find((entry) => entry.port === 5173)?.processName).toBe('node.exe');
  });

  it('refuses protected processes without calling kill', async () => {
    const state = { tasklist: TASKLIST_SAMPLE, path: null, killed: [] as number[] };
    const service = createPortsService(fakeDeps(state));
    const result = await service.kill({ pid: 777, expectedName: 'Soren.exe' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('PROTECTED');
    expect(state.killed).toHaveLength(0);
  });

  it('refuses a recycled PID when the process name changed', async () => {
    const state = { tasklist: TASKLIST_SAMPLE, path: 'C:\\Apps\\other.exe', killed: [] as number[] };
    const service = createPortsService(fakeDeps(state));
    const result = await service.kill({ pid: 12345, expectedName: 'old-name.exe' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('PID_REUSED');
      expect(result.message).toContain('node.exe');
    }
    expect(state.killed).toHaveLength(0);
  });

  it('refuses a recycled PID when the executable path changed', async () => {
    const state = { tasklist: TASKLIST_SAMPLE, path: 'C:\\Apps\\other.exe', killed: [] as number[] };
    const service = createPortsService(fakeDeps(state));
    const result = await service.kill({
      pid: 12345,
      expectedName: 'node.exe',
      expectedPath: 'C:\\Program Files\\nodejs\\node.exe',
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('PID_REUSED');
    expect(state.killed).toHaveLength(0);
  });

  it('kills only after name and path match the confirmation', async () => {
    const state = { tasklist: TASKLIST_SAMPLE, path: 'C:\\Program Files\\nodejs\\node.exe', killed: [] as number[] };
    const service = createPortsService(fakeDeps(state));
    const result = await service.kill({
      pid: 12345,
      expectedName: 'node.exe',
      expectedPath: 'c:\\program files\\nodejs\\NODE.EXE',
    });
    expect(result).toEqual({ ok: true, pid: 12345 });
    expect(state.killed).toEqual([12345]);
  });
});

describe('dummy process kill', () => {
  let child: ChildProcess | null = null;

  afterEach(() => {
    if (child && child.exitCode === null) child.kill();
    child = null;
  });

  it.skipIf(process.platform !== 'win32')(
    'inspects and kills a dummy Node process it spawned',
    async () => {
      child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {
        stdio: 'ignore',
        windowsHide: true,
      });
      const pid = child.pid;
      expect(pid).toBeTypeOf('number');

      const service = createPortsService();
      let inspected = null;
      for (let attempt = 0; attempt < 20 && !inspected; attempt += 1) {
        inspected = await service.inspect(pid!);
        if (!inspected) await new Promise((resolve) => setTimeout(resolve, 100));
      }
      expect(inspected).not.toBeNull();
      expect(inspected?.pid).toBe(pid);
      expect(inspected?.name.toLowerCase()).toContain('node');
      expect(inspected?.protected).toBe(false);
      expect(inspected?.path).toBeTruthy();

      const result = await service.kill({
        pid: pid!,
        expectedName: inspected!.name,
        expectedPath: inspected!.path,
      });
      expect(result.ok).toBe(true);
      await new Promise<void>((resolve) => {
        if (child?.exitCode !== null) {
          resolve();
          return;
        }
        child?.once('exit', () => resolve());
      });
      expect(child?.exitCode).not.toBeNull();
    },
    20_000,
  );
});
