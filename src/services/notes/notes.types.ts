import { z } from 'zod';
import type { Result } from '@/contract';

export const NoteFolderAccentSchema = z.enum(['aurora', 'ember', 'dusk', 'glacier', 'verdant']);

export type NoteFolderAccent = z.infer<typeof NoteFolderAccentSchema>;

export const NoteFolderSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  parentId: z.string().nullable().default(null),
  accent: NoteFolderAccentSchema.default('aurora'),
  createdAt: z.number().int().nonnegative(),
});

export type NoteFolder = z.infer<typeof NoteFolderSchema>;

export const NoteItemSchema = z.object({
  id: z.string().min(1),
  folderId: z.string().min(1),
  title: z.string().min(1),
  content: z.string(),
  tags: z.array(z.string()).default([]),
  pinned: z.boolean().default(false),
  trashedAt: z.number().nullable().default(null),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});

export type NoteItem = z.infer<typeof NoteItemSchema>;

export const NotesSnapshotSchema = z.object({
  version: z.literal(1),
  folders: z.array(NoteFolderSchema),
  notes: z.array(NoteItemSchema),
});

export type NotesSnapshot = z.infer<typeof NotesSnapshotSchema>;

export interface NotesService {
  loadAll(): Promise<Result<NotesSnapshot>>;
  saveAll(snapshot: NotesSnapshot): Promise<Result<void>>;
}
