// Phase 10d — tail-only reads and text decoding.
//
// A 500 MB log must not be loaded into memory. The watcher reads a bounded tail
// window and decodes it as UTF-8 or UTF-16; incremental reads use a streaming
// decoder so multi-byte characters split across chunks stay intact.

import fs from 'node:fs/promises';
import path from 'node:path';
import type { LogEncoding, LogSnapshot } from '@/contract/powerLogs';
import { groupLogLines, parseLogText } from './parse';

export const DEFAULT_TAIL_BYTES = 256 * 1024;
export const DEFAULT_TAIL_LINES = 500;
const HEAD_BYTES = 4096;

export interface TailRead {
  text: string;
  size: number;
  encoding: LogEncoding;
  /** True when the tail window dropped earlier bytes. */
  truncated: boolean;
}

export function detectLogEncoding(buffer: Buffer): LogEncoding {
  if (buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) {
    return 'utf8';
  }
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) return 'utf16le';
  if (buffer.length >= 2 && buffer[0] === 0xfe && buffer[1] === 0xff) return 'utf16be';

  const sample = buffer.subarray(0, Math.min(buffer.length, 512));
  if (sample.length >= 8) {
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
  }
  return 'utf8';
}

function decoderFor(encoding: LogEncoding): TextDecoder {
  const label = encoding === 'utf8' ? 'utf-8' : encoding === 'utf16le' ? 'utf-16le' : 'utf-16be';
  return new TextDecoder(label);
}

export function decodeText(buffer: Buffer, encoding: LogEncoding): string {
  return decoderFor(encoding).decode(buffer);
}

export function createStreamDecoder(encoding: LogEncoding): {
  decode(buffer: Buffer): string;
  end(): string;
} {
  const decoder = decoderFor(encoding);
  return {
    decode: (buffer) => decoder.decode(buffer, { stream: true }),
    end: () => decoder.decode(),
  };
}

async function readRange(file: string, start: number, length: number): Promise<Buffer> {
  const handle = await fs.open(file, 'r');
  try {
    const buffer = Buffer.alloc(length);
    const { bytesRead } = await handle.read(buffer, 0, length, start);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

async function readHead(file: string): Promise<Buffer> {
  return readRange(file, 0, HEAD_BYTES);
}

/** Drops the partial first line of a tail window that starts mid-file. */
function trimToLineBoundary(buffer: Buffer, encoding: LogEncoding): Buffer {
  if (encoding === 'utf8') {
    const newline = buffer.indexOf(0x0a);
    return newline === -1 ? Buffer.alloc(0) : buffer.subarray(newline + 1);
  }
  const step = 2;
  const firstNewline = encoding === 'utf16le' ? [0x0a, 0x00] : [0x00, 0x0a];
  for (let index = 0; index + 1 < buffer.length; index += step) {
    if (buffer[index] === firstNewline[0] && buffer[index + 1] === firstNewline[1]) {
      return buffer.subarray(index + 2);
    }
  }
  return Buffer.alloc(0);
}

export async function readTail(
  file: string,
  maxBytes = DEFAULT_TAIL_BYTES,
): Promise<TailRead> {
  const stat = await fs.stat(file);
  const start = Math.max(0, stat.size - maxBytes);
  const [head, body] = await Promise.all([
    start === 0 ? Promise.resolve<Buffer | null>(null) : readHead(file),
    readRange(file, start, stat.size - start),
  ]);
  const encoding = detectLogEncoding(head ?? body);
  const alignedStart = encoding === 'utf8' ? start : start - (start % 2);
  const alignedBody =
    alignedStart === start ? body : await readRange(file, alignedStart, stat.size - alignedStart);
  const window = start > 0 ? trimToLineBoundary(alignedBody, encoding) : alignedBody;
  return {
    text: decodeText(window, encoding),
    size: stat.size,
    encoding,
    truncated: start > 0,
  };
}

export async function buildLogSnapshot(
  file: string,
  maxLines = DEFAULT_TAIL_LINES,
  now: () => number = Date.now,
): Promise<LogSnapshot> {
  const tail = await readTail(file);
  const parsed = parseLogText(tail.text);
  const lines = parsed.slice(-maxLines);
  return {
    path: file,
    name: path.basename(file),
    size: tail.size,
    encoding: tail.encoding,
    capturedAt: now(),
    lines,
    groups: groupLogLines(lines),
    truncated: tail.truncated || parsed.length > maxLines,
  };
}
