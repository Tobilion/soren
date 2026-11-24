import { err, ok, type Result, type StorageService } from '@/contract';
import { STORAGE_KEYS } from '@/core/storage';
import { getMockControls } from '@/services/mockControls/mockControls.store';
import {
  NotesSnapshotSchema,
  type NoteFolder,
  type NoteItem,
  type NotesService,
  type NotesSnapshot,
} from './notes.types';

export function createSeedNotesSnapshot(baseMs = 1_760_000_000_000): NotesSnapshot {
  const folders: NoteFolder[] = [
    {
      id: 'fld-courses',
      name: 'CSC Courses',
      parentId: null,
      accent: 'ember',
      createdAt: baseMs - 900_000,
    },
    {
      id: 'fld-algorithms',
      name: 'CSC 301 · DSA',
      parentId: 'fld-courses',
      accent: 'dusk',
      createdAt: baseMs - 850_000,
    },
    {
      id: 'fld-projects',
      name: 'Projects',
      parentId: null,
      accent: 'verdant',
      createdAt: baseMs - 800_000,
    },
    {
      id: 'fld-journal',
      name: 'Daily Journal',
      parentId: null,
      accent: 'aurora',
      createdAt: baseMs - 700_000,
    },
    {
      id: 'fld-soren',
      name: 'Soren Design',
      parentId: 'fld-projects',
      accent: 'glacier',
      createdAt: baseMs - 600_000,
    },
    {
      id: 'fld-reading',
      name: 'Reading Notes',
      parentId: null,
      accent: 'aurora',
      createdAt: baseMs - 500_000,
    },
  ];

  const notes: NoteItem[] = [
    {
      id: 'note-study-plan-w3',
      folderId: 'fld-algorithms',
      title: 'Study plan, week 3',
      tags: ['csc301', 'exam', 'study'],
      pinned: true,
      trashedAt: null,
      createdAt: baseMs - 400_000,
      updatedAt: baseMs - 60_000,
      content: `# Study plan, week 3

Focus this week on balanced trees, shortest-path relaxations, and timed past questions before Friday tutorial.

## Priority topics

- Compare [[AVL rotations]] against Red-Black invariants
- Re-derive Dijkstra priority queue complexity \`O((V + E) log V)\`
- Run 45-minute Study mode sessions linked with [[Oja Checkout Sprint]]

## Rotation snippet

\`\`\`ts
function balanceFactor(leftH: number, rightH: number): number {
  return leftH - rightH; // valid only in [-1, 0, +1]
}
\`\`\`

#csc301 #exam #study`,
    },
    {
      id: 'note-avl-rotations',
      folderId: 'fld-algorithms',
      title: 'AVL rotations',
      tags: ['csc301', 'trees'],
      pinned: false,
      trashedAt: null,
      createdAt: baseMs - 380_000,
      updatedAt: baseMs - 110_000,
      content: `# AVL rotations

Single LL/RR rotations restore height in O(1) pointer updates; LR/RL reduce to two single rotations.

## Exam checkpoints

- Height difference must remain within \`{-1, 0, +1}\`
- Reference problem set in [[Study plan, week 3]]

#csc301 #trees`,
    },
    {
      id: 'note-designing-soren',
      folderId: 'fld-soren',
      title: 'Designing Soren',
      tags: ['soren', 'architecture', 'tokens'],
      pinned: true,
      trashedAt: null,
      createdAt: baseMs - 340_000,
      updatedAt: baseMs - 90_000,
      content: `# Designing Soren

Calm modular desktop built for offline reliability and crisp typographic contrast across Cream, Graphite, and Midnight.

## Core constraints

- Separate pure logic under \`logic/\` from React windows
- Connect cross-app workflows via [[Study plan, week 3]] and event bus actions
- Keep paper surfaces warm in Notes while preserving 4.5:1 text contrast

#soren #architecture #tokens`,
    },
    {
      id: 'note-oja-sprint',
      folderId: 'fld-projects',
      title: 'Oja Checkout Sprint',
      tags: ['oja', 'sprint'],
      pinned: false,
      trashedAt: null,
      createdAt: baseMs - 300_000,
      updatedAt: baseMs - 120_000,
      content: `# Oja Checkout Sprint

Fix cart optimistic state before Covenant University demo day.

## Action checklist

- Verify local storage fallback when network drops on campus 4G
- Cross-check [[NetPulse Lagos Latency]] before running build verification
- Keep bundle notes synced with [[Designing Soren]]

#oja #sprint`,
    },
    {
      id: 'note-netpulse-latency',
      folderId: 'fld-projects',
      title: 'NetPulse Lagos Latency',
      tags: ['netpulse', 'lagos', 'networking'],
      pinned: false,
      trashedAt: null,
      createdAt: baseMs - 260_000,
      updatedAt: baseMs - 140_000,
      content: `# NetPulse Lagos Latency

Evening probe captures between 7 PM and 10 PM WAT:

- Baseline fiber/4G RTT: 38–52 ms
- Packet loss spike threshold: >= 2% over two consecutive checks
- Feeds demo notes in [[Oja Checkout Sprint]]

#netpulse #lagos #networking`,
    },
    {
      id: 'note-eng204-lab',
      folderId: 'fld-courses',
      title: 'ENG 204 Mechanics Notes',
      tags: ['eng204', 'lab'],
      pinned: false,
      trashedAt: null,
      createdAt: baseMs - 220_000,
      updatedAt: baseMs - 180_000,
      content: `# ENG 204 Mechanics Notes

Prepare equilibrium moments worksheet and upload PDF before tomorrow 8:30 AM.

- Pair review timer with [[Study plan, week 3]]

#eng204 #lab`,
    },
    {
      id: 'note-weekly-reflection',
      folderId: 'fld-journal',
      title: 'Week 3 Reflections',
      tags: ['journal', 'weekly'],
      pinned: false,
      trashedAt: null,
      createdAt: baseMs - 190_000,
      updatedAt: baseMs - 150_000,
      content: `# Week 3 Reflections

Shipping small modular slices daily beats late-night marathons. Tomorrow focus: [[Designing Soren]] and [[Oja Checkout Sprint]].

#journal #weekly`,
    },
    {
      id: 'note-systems-reading',
      folderId: 'fld-reading',
      title: 'Local-First Storage Notes',
      tags: ['reading', 'sqlite'],
      pinned: false,
      trashedAt: null,
      createdAt: baseMs - 170_000,
      updatedAt: baseMs - 160_000,
      content: `# Local-First Storage Notes

Key takeaway: make pure domain transforms deterministic first, then layer persistence behind a Result-returning interface. See [[Designing Soren]].

#reading #sqlite`,
    },
  ];

  return { version: 1, folders, notes };
}

export class MockNotesService implements NotesService {
  constructor(private readonly getStorage: () => StorageService) {}

  async loadAll(): Promise<Result<NotesSnapshot>> {
    const controls = getMockControls();
    if (controls.notesFaultMode === 'loading') {
      for (let i = 0; i < 40; i += 1) {
        if (getMockControls().notesFaultMode !== 'loading') break;
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
    } else if (controls.slowStorageMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, controls.slowStorageMs));
    }

    const active = getMockControls().notesFaultMode;
    if (active === 'error') {
      return err({
        code: 'UNKNOWN',
        message: 'Notes index failed to load (injected Mock error).',
        details:
          'MockNotesService: faultMode=error. Switch Developer -> Notes fault mode back to Normal and click Retry.',
        retryable: true,
      });
    }
    if (active === 'empty') {
      return ok({ version: 1, folders: [], notes: [] });
    }

    const res = await this.getStorage().get<unknown>(STORAGE_KEYS.NOTES);
    if (!res.ok) {
      return err(res.error);
    }
    if (res.value === null) {
      return ok(createSeedNotesSnapshot());
    }
    const parsed = NotesSnapshotSchema.safeParse(res.value);
    if (!parsed.success) {
      return err({
        code: 'INVALID',
        message: 'Saved notes payload was invalid; reset to defaults to recover.',
        retryable: true,
      });
    }
    return ok(parsed.data);
  }

  async saveAll(snapshot: NotesSnapshot): Promise<Result<void>> {
    const controls = getMockControls();
    if (controls.notesFaultMode === 'fail-save') {
      return err({
        code: 'DENIED',
        message: 'Storage full: unable to autosave notes (simulated fault).',
        retryable: true,
      });
    }
    return this.getStorage().set(STORAGE_KEYS.NOTES, snapshot);
  }
}
