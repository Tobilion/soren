// Phase 10d — log watcher contracts.
//
// Main owns every file read. The renderer only receives decoded lines, grouped
// repeats and metadata; a path is readable only after the native picker chose
// that file or its parent folder.

import { z } from 'zod';
import { declareChannel } from './ipc';

export const LOGS_PICK_FILE = 'power:logs:pickFile';
export const LOGS_PICK_FOLDER = 'power:logs:pickFolder';
export const LOGS_LIST_FOLDER = 'power:logs:listFolder';
export const LOGS_OPEN = 'power:logs:open';
export const LOGS_WATCH_START = 'power:logs:watchStart';
export const LOGS_WATCH_STOP = 'power:logs:watchStop';
export const LOGS_EVENT = 'power:logs:event';

export const LogSeveritySchema = z.enum(['critical', 'error', 'warn', 'info', 'debug', 'unknown']);
export type LogSeverity = z.infer<typeof LogSeveritySchema>;

export const LogEncodingSchema = z.enum(['utf8', 'utf16le', 'utf16be']);
export type LogEncoding = z.infer<typeof LogEncodingSchema>;

export const LogLineSchema = z.object({
  line: z.number().int().positive(),
  raw: z.string().max(8192),
  patternId: z.string().nullable(),
  title: z.string().min(1),
  severity: LogSeveritySchema,
  explanation: z.string().nullable(),
  likelyCauses: z.array(z.string().max(400)).max(4),
  suggestedNextStep: z.string().max(400).nullable(),
  confidence: z.number().min(0).max(1),
});
export type LogLine = z.infer<typeof LogLineSchema>;

export const LogGroupSchema = z.object({
  key: z.string().min(1),
  patternId: z.string().nullable(),
  title: z.string().min(1),
  severity: LogSeveritySchema,
  explanation: z.string().nullable(),
  likelyCauses: z.array(z.string().max(400)).max(4),
  suggestedNextStep: z.string().max(400).nullable(),
  confidence: z.number().min(0).max(1),
  message: z.string().max(8192),
  count: z.number().int().positive(),
  firstLine: z.number().int().positive(),
  lastLine: z.number().int().positive(),
  samples: z.array(z.string().max(8192)).max(5),
});
export type LogGroup = z.infer<typeof LogGroupSchema>;

export const LogSnapshotSchema = z.object({
  path: z.string().min(1),
  name: z.string().min(1),
  size: z.number().int().nonnegative(),
  encoding: LogEncodingSchema,
  capturedAt: z.number().int().nonnegative(),
  lines: z.array(LogLineSchema).max(2000),
  groups: z.array(LogGroupSchema).max(2000),
  truncated: z.boolean(),
});
export type LogSnapshot = z.infer<typeof LogSnapshotSchema>;

export const LogFileSchema = z.object({
  path: z.string().min(1),
  name: z.string().min(1),
  size: z.number().int().nonnegative(),
  modifiedAt: z.number().int().nonnegative(),
});
export type LogFile = z.infer<typeof LogFileSchema>;

export const LogEventSchema = z.union([
  z.object({
    watchId: z.string().min(1),
    kind: z.literal('append'),
    groups: z.array(LogGroupSchema).max(2000),
    addedLines: z.number().int().nonnegative(),
  }),
  z.object({
    watchId: z.string().min(1),
    kind: z.literal('reset'),
    reason: z.enum(['truncated', 'rotated']),
    snapshot: LogSnapshotSchema,
  }),
  z.object({
    watchId: z.string().min(1),
    kind: z.literal('error'),
    message: z.string().min(1),
  }),
]);
export type LogEvent = z.infer<typeof LogEventSchema>;

const PickedSchema = z.object({
  canceled: z.boolean(),
  path: z.string().nullable(),
  name: z.string().nullable(),
});

declareChannel(LOGS_PICK_FILE, z.object({}), {
  response: PickedSchema,
  permissions: ['fs.read'],
  purpose: 'Pick one log file through the native dialog.',
});

declareChannel(LOGS_PICK_FOLDER, z.object({}), {
  response: PickedSchema,
  permissions: ['fs.read'],
  purpose: 'Pick a folder that may contain logs.',
});

declareChannel(LOGS_LIST_FOLDER, z.object({ folder: z.string().min(1) }), {
  response: z.union([
    z.object({ ok: z.literal(true), files: z.array(LogFileSchema).max(200) }),
    z.object({ ok: z.literal(false), message: z.string().min(1) }),
  ]),
  permissions: ['fs.read'],
  purpose: 'List recent .log/.txt files inside a folder the user picked.',
});

declareChannel(
  LOGS_OPEN,
  z.object({ path: z.string().min(1), maxLines: z.number().int().min(10).max(2000).optional() }),
  {
    response: z.union([
      z.object({ ok: z.literal(true), snapshot: LogSnapshotSchema }),
      z.object({ ok: z.literal(false), message: z.string().min(1) }),
    ]),
    permissions: ['fs.read'],
    purpose: 'Read the tail of a picked log file without loading the whole file.',
  },
);

declareChannel(LOGS_WATCH_START, z.object({ path: z.string().min(1) }), {
  response: z.union([
    z.object({ ok: z.literal(true), watchId: z.string().min(1) }),
    z.object({ ok: z.literal(false), message: z.string().min(1) }),
  ]),
  permissions: ['fs.read'],
  purpose: 'Start watching a picked log file with fs.watch and a polling fallback.',
});

declareChannel(LOGS_WATCH_STOP, z.object({ watchId: z.string().min(1) }), {
  response: z.object({ ok: z.boolean() }),
  permissions: ['fs.read'],
  purpose: 'Stop one log watch and clear every timer.',
});

declareChannel(LOGS_EVENT, LogEventSchema, {
  purpose: 'Main -> renderer: appended log groups or a rotation/truncation reset.',
});
