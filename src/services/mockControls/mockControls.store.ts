import { create } from 'zustand';
import type {
  CommandFaultMode,
  ConsoleFaultMode,
  DailyAppFaultMode,
  MockControlsState,
  NetworkPulseFaultMode,
  NetworkTestFaultMode,
  StorageFaultMode,
} from './mockControls.types';

interface MockControlsStore extends MockControlsState {
  setSlowStorageMs: (ms: number) => void;
  setFailNextSave: (fail: boolean) => void;
  setCorruptLayoutOnNextLoad: (corrupt: boolean) => void;
  setStorageFaultMode: (mode: StorageFaultMode) => void;
  setNetworkPulseMode: (mode: NetworkPulseFaultMode) => void;
  setBreakNetwork: (broken: boolean) => void;
  setNetworkTestFault: (mode: NetworkTestFaultMode) => void;
  setConsoleFaultMode: (mode: ConsoleFaultMode) => void;
  setSlowSearchMs: (ms: number) => void;
  setFailSearchProviderId: (providerId: string | null) => void;
  setThrottleCpu: (throttle: boolean) => void;
  setCommandFaultMode: (mode: CommandFaultMode) => void;
  setClockOffsetMs: (ms: number) => void;
  advanceClockMs: (deltaMs: number) => void;
  setNotesFaultMode: (mode: DailyAppFaultMode) => void;
  setRemindersFaultMode: (mode: DailyAppFaultMode) => void;
  setFlashcardsFaultMode: (mode: DailyAppFaultMode) => void;
  setToolboxFaultMode: (mode: DailyAppFaultMode) => void;
  setFocusFaultMode: (mode: DailyAppFaultMode) => void;
  resetAll: () => void;
}

const INITIAL_STATE: MockControlsState = {
  slowStorageMs: 0,
  failNextSave: false,
  corruptLayoutOnNextLoad: false,
  storageFaultMode: 'normal',
  networkPulseMode: 'normal',
  breakNetwork: false,
  networkTestFault: 'normal',
  consoleFaultMode: 'normal',
  slowSearchMs: 0,
  failSearchProviderId: null,
  throttleCpu: false,
  commandFaultMode: 'normal',
  clockOffsetMs: 0,
  notesFaultMode: 'normal',
  remindersFaultMode: 'normal',
  flashcardsFaultMode: 'normal',
  toolboxFaultMode: 'normal',
  focusFaultMode: 'normal',
};

export const useMockControlsStore = create<MockControlsStore>((set) => ({
  ...INITIAL_STATE,
  setSlowStorageMs: (slowStorageMs) => set({ slowStorageMs }),
  setFailNextSave: (failNextSave) => set({ failNextSave }),
  setCorruptLayoutOnNextLoad: (corruptLayoutOnNextLoad) => set({ corruptLayoutOnNextLoad }),
  setStorageFaultMode: (storageFaultMode) => set({ storageFaultMode }),
  setNetworkPulseMode: (networkPulseMode) => set({ networkPulseMode }),
  setBreakNetwork: (breakNetwork) => set({ breakNetwork }),
  setNetworkTestFault: (networkTestFault) => set({ networkTestFault }),
  setConsoleFaultMode: (consoleFaultMode) => set({ consoleFaultMode }),
  setSlowSearchMs: (slowSearchMs) => set({ slowSearchMs }),
  setFailSearchProviderId: (failSearchProviderId) => set({ failSearchProviderId }),
  setThrottleCpu: (throttleCpu) => set({ throttleCpu }),
  setCommandFaultMode: (commandFaultMode) => set({ commandFaultMode }),
  setClockOffsetMs: (clockOffsetMs) => set({ clockOffsetMs }),
  advanceClockMs: (deltaMs) => set((s) => ({ clockOffsetMs: s.clockOffsetMs + deltaMs })),
  setNotesFaultMode: (notesFaultMode) => set({ notesFaultMode }),
  setRemindersFaultMode: (remindersFaultMode) => set({ remindersFaultMode }),
  setFlashcardsFaultMode: (flashcardsFaultMode) => set({ flashcardsFaultMode }),
  setToolboxFaultMode: (toolboxFaultMode) => set({ toolboxFaultMode }),
  setFocusFaultMode: (focusFaultMode) => set({ focusFaultMode }),
  resetAll: () => set(INITIAL_STATE),
}));

export function getMockControls(): MockControlsState {
  return useMockControlsStore.getState();
}
