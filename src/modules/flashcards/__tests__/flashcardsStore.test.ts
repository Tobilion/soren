import { beforeEach, describe, expect, it } from 'vitest';
import { ok } from '@/contract';
import { resetServices, setServices } from '@/services';
import type {
  FlashcardsService,
  FlashcardsSnapshot,
} from '@/services/flashcards/flashcards.types';
import { MockStorageService } from '@/services/storage/storage.mock';
import { useFlashcardsStore } from '../flashcardsStore';

const snapshot: FlashcardsSnapshot = {
  version: 1,
  nodes: [
    {
      id: 'topic-1',
      parentId: null,
      kind: 'topic',
      name: 'Imported Deck',
      createdAt: 1,
      updatedAt: 1,
    },
  ],
  cards: [],
  reviewLog: [],
  settings: { leechThreshold: 5, fuzzEnabled: false },
};

const flashcards: FlashcardsService = {
  loadAll: async () => ok(snapshot),
  saveAll: async () => ok(undefined),
  pickStudyFlashImport: async () => ok(null),
  confirmStudyFlashImport: async () => {
    throw new Error('Not used in this test');
  },
  cancelStudyFlashImport: async () => ok(false),
};

beforeEach(() => {
  resetServices();
  setServices({ flashcards, storage: new MockStorageService() });
  useFlashcardsStore.setState({
    nodes: [],
    cards: [],
    reviewLog: [],
    settings: { leechThreshold: 5, fuzzEnabled: false },
    loadState: 'ready',
    loadError: null,
  });
});

describe('flashcards store silent reload', () => {
  it('refreshes data without switching the window to the loading skeleton', async () => {
    await useFlashcardsStore.getState().load(true, true);

    const state = useFlashcardsStore.getState();
    expect(state.loadState).toBe('ready');
    expect(state.nodes.map((node) => node.id)).toEqual(['topic-1']);
  });

  it('still shows the loading state for a normal reload', async () => {
    const pending = useFlashcardsStore.getState().load(true);
    expect(useFlashcardsStore.getState().loadState).toBe('loading');
    await pending;
    expect(useFlashcardsStore.getState().loadState).toBe('ready');
  });
});
