export type StorageFaultMode = 'normal' | 'empty' | 'partial' | 'denied' | 'timeout' | 'malformed';

export type NetworkPulseFaultMode = 'normal' | 'slow' | 'offline' | 'denied';

export type NetworkTestFaultMode =
  | 'normal'
  | 'partial-upload'
  | 'fail-test'
  | 'empty'
  | 'loading'
  | 'error';

export type ConsoleFaultMode = 'normal' | 'empty' | 'loading' | 'error' | 'stream-fail';

export type CommandFaultMode = 'normal' | 'slow' | 'denied' | 'timeout';

export type DailyAppFaultMode = 'normal' | 'empty' | 'loading' | 'error' | 'fail-save';

export interface MockControlsState {
  slowStorageMs: number;
  failNextSave: boolean;
  corruptLayoutOnNextLoad: boolean;
  storageFaultMode: StorageFaultMode;
  networkPulseMode: NetworkPulseFaultMode;
  breakNetwork: boolean;
  networkTestFault: NetworkTestFaultMode;
  consoleFaultMode: ConsoleFaultMode;
  slowSearchMs: number;
  failSearchProviderId: string | null;
  throttleCpu: boolean;
  commandFaultMode: CommandFaultMode;
  clockOffsetMs: number;
  notesFaultMode: DailyAppFaultMode;
  remindersFaultMode: DailyAppFaultMode;
  flashcardsFaultMode: DailyAppFaultMode;
  toolboxFaultMode: DailyAppFaultMode;
  focusFaultMode: DailyAppFaultMode;
}
