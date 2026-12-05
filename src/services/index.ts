import type {
  AiService,
  CommandService,
  NetworkPulseService,
  NotesQuickService,
  PlatformService,
  StorageService,
} from '@/contract';
import { MockCommandService } from './command/command.mock';
import { MockConsoleService } from './console/console.mock';
import { RealConsoleService } from './console/console.real';
import type { ConsoleService } from './console/console.types';
import { MockFlashcardsService } from './flashcards/flashcards.mock';
import { RealFlashcardsService } from './flashcards/flashcards.real';
import type { FlashcardsService } from './flashcards/flashcards.types';
import { MockFocusService } from './focus/focus.mock';
import type { FocusService } from './focus/focus.types';
import { MockNetworkService } from './network/network.mock';
import { RealNetworkService } from './network/network.real';
import type { NetworkService } from './network/network.types';
import { MockNotesService } from './notes/notes.mock';
import type { NotesService } from './notes/notes.types';
import { MockNotesQuickService } from './notes/notesQuick.mock';
import { MockPlatformService } from './platform/platform.mock';
import { MockRemindersService } from './reminders/reminders.mock';
import type { RemindersService } from './reminders/reminders.types';
import { MockStorageService } from './storage/storage.mock';

export interface SorenServices {
  storage: StorageService;
  network: NetworkService;
  networkPulse: NetworkPulseService;
  command: CommandService;
  console: ConsoleService;
  notesQuick: NotesQuickService;
  notes: NotesService;
  reminders: RemindersService;
  flashcards: FlashcardsService;
  focus: FocusService;
  platform: PlatformService;
  ai?: AiService;
}

const getActiveStorage = () => activeServices.storage;

function buildDefaultServices(): SorenServices {
  // Electron renderer: real engine behind the unchanged NetworkService interface.
  // Browser preview / Node tests: existing mock (no main process to talk to).
  const hasMainBridge = typeof window !== 'undefined' && 'soren' in window;
  const network = hasMainBridge
    ? new RealNetworkService(window.soren)
    : new MockNetworkService(getActiveStorage);
  return {
    storage: new MockStorageService(),
    network,
    networkPulse: network,
    command: new MockCommandService(),
    console: hasMainBridge
      ? new RealConsoleService(window.soren)
      : new MockConsoleService(getActiveStorage),
    notesQuick: new MockNotesQuickService(getActiveStorage),
    notes: new MockNotesService(getActiveStorage),
    reminders: new MockRemindersService(),
    flashcards: hasMainBridge
      ? new RealFlashcardsService(window.soren)
      : new MockFlashcardsService(getActiveStorage),
    focus: new MockFocusService(getActiveStorage),
    platform: new MockPlatformService(),
    ai: undefined,
  };
}

let activeServices: SorenServices = buildDefaultServices();

export function getServices(): SorenServices {
  return activeServices;
}

export function setServices(next: Partial<SorenServices>): void {
  activeServices = { ...activeServices, ...next };
}

export function resetServices(): void {
  activeServices = buildDefaultServices();
}
