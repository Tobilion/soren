// Phase 10c — pure netstat/tasklist parsers and the protected-process policy.
//
// Windows `netstat -ano` is used instead of a native module. Listening TCP
// sockets are recognized by a zero foreign port, which is language-independent
// (the State column itself is localized on some Windows installs).

import type { PortEntry } from '@/contract/powerPorts';

function parsePort(address: string): number | null {
  const match = /:(\d+)$/.exec(address.trim());
  if (!match) return null;
  const port = Number(match[1]);
  return Number.isInteger(port) && port >= 0 && port <= 65535 ? port : null;
}

function parseForeignPort(address: string): number | null {
  if (address.trim() === '*:*') return null;
  return parsePort(address);
}

export function parseNetstat(output: string): PortEntry[] {
  const entries: PortEntry[] = [];
  const seen = new Set<string>();
  for (const line of output.split(/\r?\n/)) {
    const tcp = /^\s*TCP\s+(\S+)\s+(\S+)\s+(\S+)\s+(\d+)\s*$/i.exec(line);
    if (tcp) {
      const [, local, foreign, state, pidText] = tcp;
      const port = parsePort(local);
      const foreignPort = parseForeignPort(foreign);
      // A listening socket has no foreign port. Established connections are
      // not what the port manager is for.
      if (port === null || foreignPort !== 0) continue;
      const pid = Number(pidText);
      const key = `TCP:${local}:${pid}`;
      if (seen.has(key)) continue;
      seen.add(key);
      entries.push({
        protocol: 'TCP',
        localAddress: local,
        port,
        state,
        pid,
        processName: '',
      });
      continue;
    }
    const udp = /^\s*UDP\s+(\S+)\s+(\S+)\s+(\d+)\s*$/i.exec(line);
    if (udp) {
      const [, local, , pidText] = udp;
      const port = parsePort(local);
      if (port === null) continue;
      const pid = Number(pidText);
      const key = `UDP:${local}:${pid}`;
      if (seen.has(key)) continue;
      seen.add(key);
      entries.push({
        protocol: 'UDP',
        localAddress: local,
        port,
        state: 'BOUND',
        pid,
        processName: '',
      });
    }
  }
  return entries.sort((a, b) => a.port - b.port || a.protocol.localeCompare(b.protocol));
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"') {
      if (quoted && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === ',' && !quoted) {
      fields.push(current);
      current = '';
    } else {
      current += character;
    }
  }
  fields.push(current);
  return fields;
}

export function parseTasklistCsv(output: string): Map<number, string> {
  const names = new Map<number, string>();
  for (const line of output.split(/\r?\n/)) {
    if (!line.trim() || /^INFO:/i.test(line.trim())) continue;
    const fields = parseCsvLine(line);
    if (fields.length < 2) continue;
    const name = fields[0]?.trim();
    const pid = Number(fields[1]?.trim());
    if (!name || !Number.isInteger(pid) || pid < 0) continue;
    names.set(pid, name);
  }
  return names;
}

export function normalizeProcessName(name: string): string {
  return name.trim().toLowerCase().replace(/\.exe$/i, '');
}

const PROTECTED_PROCESS_NAMES: Readonly<Record<string, string>> = {
  system: 'Windows kernel process',
  idle: 'Windows idle process',
  registry: 'Windows registry process',
  'memory compression': 'Windows memory manager',
  smss: 'Windows session manager',
  csrss: 'Windows client/server runtime',
  wininit: 'Windows initialization',
  winlogon: 'Windows logon',
  services: 'Windows service control manager',
  lsass: 'Windows security authority',
  lsaiso: 'Windows security isolation',
  svchost: 'Windows service host',
  spoolsv: 'Windows print spooler',
  fontdrvhost: 'Windows font driver host',
  dwm: 'Windows desktop window manager',
  sihost: 'Windows shell infrastructure',
  taskhostw: 'Windows task host',
  explorer: 'Windows shell',
  soren: 'Soren itself',
};

export interface ProtectionCheck {
  protected: boolean;
  reason?: string;
}

export function checkProtectedProcess(
  name: string,
  pid: number,
  selfPid = process.pid,
  parentPid = process.ppid,
): ProtectionCheck {
  if (pid === 0 || pid === 4) {
    return { protected: true, reason: 'Windows kernel process' };
  }
  if (pid === selfPid) return { protected: true, reason: 'Soren itself' };
  if (pid === parentPid) return { protected: true, reason: 'Soren parent process' };
  const normalized = normalizeProcessName(name);
  if (!normalized) return { protected: true, reason: 'Unknown process' };
  const reason = PROTECTED_PROCESS_NAMES[normalized];
  if (reason) return { protected: true, reason };
  return { protected: false };
}
