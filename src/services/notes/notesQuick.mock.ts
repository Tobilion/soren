import {
  err,
  ok,
  type NotesQuickService,
  type QuickNoteItem,
  type Result,
  type StorageService,
} from '@/contract';
import { eventBus } from '@/core/eventBus';
import { STORAGE_KEYS } from '@/core/storage';
import { getMockControls } from '@/services/mockControls/mockControls.store';
import { createSeedNotesSnapshot } from './notes.mock';
import { NotesSnapshotSchema, type NoteItem } from './notes.types';

export class MockNotesQuickService implements NotesQuickService {
  private notes: QuickNoteItem[] = [];

  constructor(private readonly getStorage?: () => StorageService) {}

  async createQuickNote(text: string): Promise<Result<QuickNoteItem>> {
    const clean = text.trim();
    if (!clean) {
      return err({ code: 'INVALID', message: 'Note text cannot be empty.', retryable: false });
    }
    if (getMockControls().failNextSave) {
      return err({
        code: 'UNKNOWN',
        message: 'Failed to save note (injected fault).',
        retryable: true,
      });
    }
    const now = Date.now();
    const item: QuickNoteItem = {
      id: `qnote-${now}-${Math.random().toString(36).slice(2, 6)}`,
      title: clean,
      createdAt: now,
    };
    this.notes.unshift(item);

    if (this.getStorage) {
      try {
        const storage = this.getStorage();
        const existing = await storage.get<unknown>(STORAGE_KEYS.NOTES);
        const parsed =
          existing.ok && existing.value !== null
            ? NotesSnapshotSchema.safeParse(existing.value)
            : null;
        const base = parsed?.success ? parsed.data : createSeedNotesSnapshot(now);
        const fullNote: NoteItem = {
          id: item.id,
          folderId: base.folders[0]?.id ?? 'fld-journal',
          title: clean,
          content: `# ${clean}\n\nCaptured via quick note.\n\n#quick`,
          tags: ['quick'],
          pinned: false,
          trashedAt: null,
          createdAt: now,
          updatedAt: now,
        };
        await storage.set(STORAGE_KEYS.NOTES, {
          ...base,
          notes: [fullNote, ...base.notes],
        });
        eventBus.emit('notes.syncRequested', { noteId: item.id });
      } catch {
        // Non-fatal in minimal mocks
      }
    }

    return ok(item);
  }

  async listQuickNotes(): Promise<Result<QuickNoteItem[]>> {
    return ok([...this.notes]);
  }
}
