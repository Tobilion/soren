import type { SearchDoc, SearchProvider } from '@/contract';
import { getMockControls } from '@/services/mockControls/mockControls.store';

const COURSES = ['CSC 301', 'CSC 311', 'ENG 204', 'GEC 210', 'MAT 221', 'CIT 305'];
const PROJECTS = ['Oja', 'Covenant Portal', 'NetPulse', 'Dream Kick', 'StudyFlash'];
const TOPICS = [
  'Balanced BST & AVL rotations',
  'Dynamic programming memoization',
  'TCP congestion window notes',
  'Lagos ISP latency benchmarks',
  'SQLite WAL offline sync queue',
  'React fiber reconciliation',
  'Thermodynamics entropy proofs',
  'Finite automata & regex engines',
  'MTN 4G nightly bundle tracking',
  'TypeScript discriminated unions',
];

function buildNotesDocs(onOpenNote: (docId: string) => void): SearchDoc[] {
  const featured: SearchDoc[] = [
    {
      id: 'note-study-plan-w3',
      group: 'note',
      title: 'Study plan, week 3',
      subtitle: 'CSC 301 · Revision & Past Questions',
      keywords: ['study', 'week 3', 'csc 301', 'exam'],
      body: 'Focus on graph traversals, Dijkstra priority queues, and 45-minute Study mode blocks.',
      icon: 'notes',
      onOpen: () => onOpenNote('note-study-plan-w3'),
    },
    {
      id: 'note-designing-soren',
      group: 'note',
      title: 'Designing Soren',
      subtitle: 'Architecture · Tokens & Glass Ladder',
      keywords: ['soren', 'design', 'glass', 'tokens'],
      body: 'Calm modular desktop shell built for offline speed and deterministic actions.',
      icon: 'notes',
      onOpen: () => onOpenNote('note-designing-soren'),
    },
    {
      id: 'note-oja-sprint',
      group: 'note',
      title: 'Oja Checkout Sprint',
      subtitle: 'Projects · Lagos Campus Delivery',
      keywords: ['oja', 'sprint', 'checkout', 'vite'],
      body: 'Resolve cart state race condition before Covenant University demo day.',
      icon: 'notes',
      onOpen: () => onOpenNote('note-oja-sprint'),
    },
  ];

  const generated: SearchDoc[] = Array.from({ length: 127 }, (_, idx) => {
    const course = COURSES[idx % COURSES.length]!;
    const topic = TOPICS[idx % TOPICS.length]!;
    const project = PROJECTS[idx % PROJECTS.length]!;
    const id = `note-gen-${idx + 1}`;
    return {
      id,
      group: 'note',
      title: `${course}: ${topic} #${idx + 1}`,
      subtitle: `Notes · ${project}`,
      keywords: [course.toLowerCase(), project.toLowerCase(), 'lecture', 'notes'],
      body: `Lecture summary ${idx + 1} covering ${topic} and practical benchmarks for ${project}.`,
      icon: 'notes',
      onOpen: () => onOpenNote(id),
    };
  });

  return [...featured, ...generated];
}

function buildFlashcardDocs(onOpenCard: (docId: string) => void): SearchDoc[] {
  const featured: SearchDoc[] = [
    {
      id: 'card-study-guide',
      group: 'card',
      title: 'Study guide',
      subtitle: 'CSC 301 Deck · 40 cards due',
      keywords: ['study', 'guide', 'flashcards', 'sm2'],
      body: 'Core Big-O complexity proofs, recurrence trees, and spaced repetition targets.',
      icon: 'flashcards',
      onOpen: () => onOpenCard('card-study-guide'),
    },
    {
      id: 'card-avl-balance',
      group: 'card',
      title: 'AVL Tree Balance Factor Formula',
      subtitle: 'Data Structures · Due today',
      keywords: ['avl', 'tree', 'csc 301', 'rotation'],
      body: 'height(left) - height(right) must stay in {-1, 0, +1}.',
      icon: 'flashcards',
      onOpen: () => onOpenCard('card-avl-balance'),
    },
  ];

  const generated: SearchDoc[] = Array.from({ length: 113 }, (_, idx) => {
    const course = COURSES[idx % COURSES.length]!;
    const topic = TOPICS[(idx + 3) % TOPICS.length]!;
    const id = `card-gen-${idx + 1}`;
    return {
      id,
      group: 'card',
      title: `${course} Card ${idx + 1}: ${topic}`,
      subtitle: idx % 4 === 0 ? 'Due today · SM-2' : 'Mastered deck',
      keywords: [course.toLowerCase(), 'card', 'sm2', idx % 4 === 0 ? 'due' : 'review'],
      body: `Question ${idx + 1} on ${topic}.`,
      icon: 'flashcards',
      onOpen: () => onOpenCard(id),
    };
  });

  return [...featured, ...generated];
}

function buildReminderDocs(onOpenReminder: (docId: string) => void): SearchDoc[] {
  const featured: SearchDoc[] = [
    {
      id: 'rem-study-session',
      group: 'reminder',
      title: 'Study session',
      subtitle: 'Today · 7:00 PM · Launch Study mode',
      keywords: ['study', 'session', 'today', 'due'],
      body: 'Open Flashcards and Notes for evening CSC 301 revision.',
      meta: 'due:today',
      icon: 'reminders',
      onOpen: () => onOpenReminder('rem-study-session'),
    },
    {
      id: 'rem-pay-data',
      group: 'reminder',
      title: 'Renew MTN 20GB campus data bundle',
      subtitle: 'Today · 9:00 PM · NGN 5,500',
      keywords: ['data', 'mtn', 'lagos', 'due', 'today'],
      body: 'Top up before NetPulse evening uptime test.',
      meta: 'due:today',
      icon: 'reminders',
      onOpen: () => onOpenReminder('rem-pay-data'),
    },
    {
      id: 'rem-submit-lab',
      group: 'reminder',
      title: 'Submit ENG 204 Mechanics lab sheet',
      subtitle: 'Tomorrow · 8:30 AM · Covenant Portal',
      keywords: ['eng 204', 'lab', 'due', 'tomorrow'],
      body: 'Upload PDF export to Covenant Portal.',
      meta: 'due:tomorrow',
      icon: 'reminders',
      onOpen: () => onOpenReminder('rem-submit-lab'),
    },
  ];

  const generated: SearchDoc[] = Array.from({ length: 67 }, (_, idx) => {
    const course = COURSES[idx % COURSES.length]!;
    const project = PROJECTS[idx % PROJECTS.length]!;
    const isDueToday = idx < 4;
    const id = `rem-gen-${idx + 1}`;
    return {
      id,
      group: 'reminder',
      title: `${course} checklist task #${idx + 1} (${project})`,
      subtitle: isDueToday ? 'Today · Evening' : 'Later this week',
      keywords: [course.toLowerCase(), project.toLowerCase(), isDueToday ? 'due' : 'scheduled'],
      meta: isDueToday ? 'due:today' : 'due:later',
      icon: 'reminders',
      onOpen: () => onOpenReminder(id),
    };
  });

  return [...featured, ...generated];
}

export function createMockSearchProviders(handlers: {
  openApp: (appId: string) => void;
}): SearchProvider[] {
  const shouldFail = (id: string) => {
    const target = getMockControls().failSearchProviderId;
    return target === 'all' || target === id;
  };

  const notesProvider: SearchProvider = {
    id: 'notes-mock',
    group: 'note',
    async *index() {
      if (shouldFail('notes-mock')) {
        throw new Error('Notes search provider failed (injected fault).');
      }
      for (const doc of buildNotesDocs(() => handlers.openApp('notes'))) {
        yield doc;
      }
    },
  };

  const cardsProvider: SearchProvider = {
    id: 'flashcards-mock',
    group: 'card',
    async *index() {
      if (shouldFail('flashcards-mock')) {
        throw new Error('Flashcards search provider failed (injected fault).');
      }
      for (const doc of buildFlashcardDocs(() => handlers.openApp('flashcards'))) {
        yield doc;
      }
    },
  };

  const remindersProvider: SearchProvider = {
    id: 'reminders-mock',
    group: 'reminder',
    async *index() {
      if (shouldFail('reminders-mock')) {
        throw new Error('Reminders search provider failed (injected fault).');
      }
      for (const doc of buildReminderDocs(() => handlers.openApp('reminders'))) {
        yield doc;
      }
    },
  };

  return [notesProvider, cardsProvider, remindersProvider];
}
