import { create } from 'zustand';
import { nowMs } from '@/core/clock';
import { searchIndex } from '@/core/search/searchIndex';
import { STORAGE_KEYS } from '@/core/storage';
import { registerLinkableProvider } from '@/core/study/linkableEntities';
import { getServices } from '@/services';
import type {
  CollectionKind,
  FlashcardItem,
  FlashcardNode,
  FlashcardRating,
  FlashcardsSettings,
  FlashcardsSnapshot,
  ReviewLogEntry,
} from '@/services/flashcards/flashcards.types';
import { pushToast } from '@/ui/primitives';
import { buildLinkableFlashcardEntities, createLiveFlashcardsSearchProvider } from './logic/markdown';
import {
  applySessionRating,
  applySessionUndo,
  buildFlashcardItem,
  createStudySession,
  mergeCardPatch,
  type ActiveStudySession,
  type UndoReviewSnapshot,
} from './logic/reviewTransitions';
import { buildStudySessionQueue, sanitizeImageDataUrl } from './logic/session';
import { DEFAULT_EASE_FACTOR, DEFAULT_LEECH_THRESHOLD } from '@/engines/studyflash/sm2';
import { canMoveNode, computeDeleteNodePlan } from './logic/tree';

export type FlashcardsViewMode = 'study' | 'library';
export type FlashcardsLoadState = 'idle' | 'loading' | 'ready' | 'error';
export type { ActiveStudySession, UndoReviewSnapshot };

interface PersistedUi {
  viewMode: FlashcardsViewMode;
  selectedNodeId: string | null;
}

interface FlashcardsStore {
  nodes: FlashcardNode[];
  cards: FlashcardItem[];
  reviewLog: ReviewLogEntry[];
  settings: FlashcardsSettings;
  viewMode: FlashcardsViewMode;
  selectedNodeId: string | null;
  selectedCardId: string | null;
  searchQuery: string;
  leechesFilter: boolean;
  cramMode: boolean;
  session: ActiveStudySession | null;
  loadState: FlashcardsLoadState;
  loadError: string | null;
  saveError: string | null;

  load: (force?: boolean, silent?: boolean) => Promise<void>;
  setViewMode: (mode: FlashcardsViewMode) => void;
  selectNode: (nodeId: string | null) => void;
  selectCard: (cardId: string | null) => void;
  setSearchQuery: (q: string) => void;
  setLeechesFilter: (v: boolean) => void;
  setCramMode: (v: boolean) => void;
  updateSettings: (patch: Partial<FlashcardsSettings>) => Promise<void>;

  createNode: (kind: CollectionKind, name: string, parentId: string | null) => FlashcardNode | null;
  renameNode: (nodeId: string, name: string) => void;
  moveNode: (nodeId: string, newParentId: string | null) => boolean;
  getDeletePlan: (nodeId: string) => { removedNodeIds: Set<string>; removedCardCount: number };
  deleteNode: (nodeId: string) => void;

  createCard: (input: {
    topicId: string;
    front: string;
    back: string;
    tags?: string[];
    frontImageDataUrl?: string;
    backImageDataUrl?: string;
  }) => FlashcardItem | null;
  updateCard: (
    cardId: string,
    patch: Partial<Pick<FlashcardItem, 'front' | 'back' | 'topicId' | 'tags' | 'frontImageDataUrl' | 'backImageDataUrl'>>,
  ) => void;
  deleteCard: (cardId: string) => void;
  toggleSuspend: (cardId: string) => void;
  bulkImportCards: (topicId: string, rows: Array<{ front: string; back: string; tags: string[] }>) => number;

  startSession: (opts?: { scopeNodeId?: string | null; cramMode?: boolean; leechesOnly?: boolean; limit?: number }) => void;
  flipCard: () => void;
  rateCurrentCard: (rating: FlashcardRating) => void;
  undoLastRating: () => void;
  closeSession: () => void;
  syncExternalBridges: () => void;
}

const DEFAULT_SETTINGS: FlashcardsSettings = {
  leechThreshold: DEFAULT_LEECH_THRESHOLD,
  fuzzEnabled: false,
};

export const useFlashcardsStore = create<FlashcardsStore>((set, get) => {
  const persistUi = () => {
    const s = get();
    void getServices().storage.set<PersistedUi>(STORAGE_KEYS.FLASHCARDS_UI, {
      viewMode: s.viewMode,
      selectedNodeId: s.selectedNodeId,
    });
  };

  const persistSnapshot = async (): Promise<boolean> => {
    const s = get();
    const snap: FlashcardsSnapshot = {
      version: 1,
      nodes: s.nodes,
      cards: s.cards,
      reviewLog: s.reviewLog,
      settings: s.settings,
    };
    const res = await getServices().flashcards.saveAll(snap);
    if (!res.ok) {
      set({ saveError: res.error.message });
      pushToast({ title: 'Flashcards save failed', description: res.error.message, tone: 'danger' });
      return false;
    }
    set({ saveError: null });
    get().syncExternalBridges();
    return true;
  };

  return {
    nodes: [],
    cards: [],
    reviewLog: [],
    settings: DEFAULT_SETTINGS,
    viewMode: 'study',
    selectedNodeId: null,
    selectedCardId: null,
    searchQuery: '',
    leechesFilter: false,
    cramMode: false,
    session: null,
    loadState: 'idle',
    loadError: null,
    saveError: null,

    syncExternalBridges: () => {
      searchIndex.registerProvider(
        createLiveFlashcardsSearchProvider(
          () => get().nodes,
          () => get().cards,
          (topicId, cardId) => set({ viewMode: 'library', selectedNodeId: topicId, selectedCardId: cardId }),
        ),
      );
      registerLinkableProvider('flashcards', () => buildLinkableFlashcardEntities(get().nodes));
    },

    load: async (force = false, silent = false) => {
      if (!force && get().loadState === 'loading') return;
      // A silent refresh keeps the current view mounted. The import modal uses it
      // so the success report is not replaced by the window's loading skeleton.
      if (!silent) set({ loadState: 'loading', loadError: null });
      const [res, uiRes] = await Promise.all([
        getServices().flashcards.loadAll(),
        getServices().storage.get<PersistedUi>(STORAGE_KEYS.FLASHCARDS_UI),
      ]);
      if (!res.ok) {
        if (silent) {
          set({ loadError: res.error.message });
          return;
        }
        set({ loadState: 'error', loadError: res.error.message });
        return;
      }
      const ui = uiRes.ok && uiRes.value ? uiRes.value : null;
      const validSelected =
        ui?.selectedNodeId && res.value.nodes.some((n) => n.id === ui.selectedNodeId)
          ? ui.selectedNodeId
          : null;
      set({
        nodes: res.value.nodes,
        cards: res.value.cards,
        reviewLog: res.value.reviewLog,
        settings: res.value.settings ?? DEFAULT_SETTINGS,
        viewMode: ui?.viewMode ?? 'study',
        selectedNodeId: validSelected,
        loadState: 'ready',
        loadError: null,
        saveError: null,
      });
      get().syncExternalBridges();
    },

    setViewMode: (mode) => {
      set({ viewMode: mode });
      persistUi();
    },

    selectNode: (nodeId) => {
      set({ selectedNodeId: nodeId, selectedCardId: null });
      persistUi();
    },

    selectCard: (cardId) => set({ selectedCardId: cardId }),
    setSearchQuery: (q) => set({ searchQuery: q }),
    setLeechesFilter: (v) => set({ leechesFilter: v }),
    setCramMode: (v) => set({ cramMode: v }),

    updateSettings: async (patch) => {
      set((s) => ({ settings: { ...s.settings, ...patch } }));
      await persistSnapshot();
    },

    createNode: (kind, name, parentId) => {
      const clean = name.trim();
      if (!clean) return null;
      const now = nowMs();
      const created: FlashcardNode = {
        id: `fc-node-${now}-${Math.random().toString(36).slice(2, 6)}`,
        parentId,
        kind,
        name: clean,
        createdAt: now,
        updatedAt: now,
      };
      set((s) => ({ nodes: [...s.nodes, created], selectedNodeId: created.id }));
      persistUi();
      void persistSnapshot();
      return created;
    },

    renameNode: (nodeId, name) => {
      const clean = name.trim();
      if (!clean) return;
      const now = nowMs();
      set((s) => ({
        nodes: s.nodes.map((n) => (n.id === nodeId ? { ...n, name: clean, updatedAt: now } : n)),
      }));
      void persistSnapshot();
    },

    moveNode: (nodeId, newParentId) => {
      const s = get();
      if (!canMoveNode(s.nodes, nodeId, newParentId)) return false;
      const now = nowMs();
      set({
        nodes: s.nodes.map((n) => (n.id === nodeId ? { ...n, parentId: newParentId, updatedAt: now } : n)),
      });
      void persistSnapshot();
      return true;
    },

    getDeletePlan: (nodeId) => computeDeleteNodePlan(get().nodes, get().cards, nodeId),

    deleteNode: (nodeId) => {
      const plan = computeDeleteNodePlan(get().nodes, get().cards, nodeId);
      set((s) => ({
        nodes: s.nodes.filter((n) => !plan.removedNodeIds.has(n.id)),
        cards: s.cards.filter((c) => !plan.removedNodeIds.has(c.topicId)),
        selectedNodeId:
          s.selectedNodeId && plan.removedNodeIds.has(s.selectedNodeId) ? null : s.selectedNodeId,
      }));
      persistUi();
      void persistSnapshot();
    },

    createCard: (input) => {
      const front = input.front.trim();
      const back = input.back.trim();
      if (!front || !back) return null;
      const now = nowMs();
      const item = buildFlashcardItem({
        id: `fc-card-${now}-${Math.random().toString(36).slice(2, 6)}`,
        topicId: input.topicId,
        front,
        back,
        frontImageDataUrl: sanitizeImageDataUrl(input.frontImageDataUrl),
        backImageDataUrl: sanitizeImageDataUrl(input.backImageDataUrl),
        tags: input.tags,
        defaultEf: DEFAULT_EASE_FACTOR,
        now,
      });
      set((s) => ({ cards: [item, ...s.cards], selectedCardId: item.id }));
      void persistSnapshot();
      return item;
    },

    updateCard: (cardId, patch) => {
      const now = nowMs();
      set((s) => ({
        cards: s.cards.map((c) => (c.id === cardId ? mergeCardPatch(c, patch, now) : c)),
      }));
      void persistSnapshot();
    },

    deleteCard: (cardId) => {
      set((s) => ({
        cards: s.cards.filter((c) => c.id !== cardId),
        selectedCardId: s.selectedCardId === cardId ? null : s.selectedCardId,
      }));
      void persistSnapshot();
    },

    toggleSuspend: (cardId) => {
      const now = nowMs();
      set((s) => ({
        cards: s.cards.map((c) =>
          c.id === cardId ? { ...c, suspended: !c.suspended, updatedAt: now } : c,
        ),
      }));
      void persistSnapshot();
    },

    bulkImportCards: (topicId, rows) => {
      const now = nowMs();
      const added = rows.map((r, i) =>
        buildFlashcardItem({
          id: `fc-imp-${now}-${i}-${Math.random().toString(36).slice(2, 5)}`,
          topicId,
          front: r.front,
          back: r.back,
          tags: r.tags,
          defaultEf: DEFAULT_EASE_FACTOR,
          now,
        }),
      );
      set((s) => ({ cards: [...added, ...s.cards] }));
      void persistSnapshot();
      return added.length;
    },

    startSession: (opts) => {
      const s = get();
      const now = nowMs();
      const scopeNodeId = opts?.scopeNodeId !== undefined ? opts.scopeNodeId : s.selectedNodeId;
      const cramMode = opts?.cramMode ?? s.cramMode;
      const leechesOnly = opts?.leechesOnly ?? false;
      const queue = buildStudySessionQueue(s.nodes, s.cards, {
        scopeNodeId,
        cramMode,
        leechesOnly,
        limit: opts?.limit ?? 40,
        leechThreshold: s.settings.leechThreshold,
        nowMs: now,
      });
      set({
        viewMode: 'study',
        cramMode,
        session: createStudySession({
          scopeNodeId,
          cramMode,
          leechesOnly,
          queueIds: queue.map((c) => c.id),
          now,
        }),
      });
      persistUi();
    },

    flipCard: () =>
      set((s) => (s.session && !s.session.finished ? { session: { ...s.session, flipped: !s.session.flipped } } : {})),

    rateCurrentCard: (rating) => {
      const s = get();
      if (!s.session || s.session.finished) return;
      const result = applySessionRating({
        cards: s.cards,
        reviewLog: s.reviewLog,
        session: s.session,
        settings: s.settings,
        rating,
        now: nowMs(),
      });
      set({ cards: result.cards, reviewLog: result.reviewLog, session: result.session });
      if (result.shouldPersist) void persistSnapshot();
    },

    undoLastRating: () => {
      const s = get();
      if (!s.session) return;
      const restored = applySessionUndo({
        cards: s.cards,
        reviewLog: s.reviewLog,
        session: s.session,
        now: nowMs(),
      });
      if (!restored) return;
      set(restored);
      void persistSnapshot();
    },

    closeSession: () => set({ session: null }),
  };
});
