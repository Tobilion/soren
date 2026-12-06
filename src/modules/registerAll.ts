import type { AppDefinition } from '@/contract';
import { eventBus } from '@/core/eventBus';
import { registerApp } from '@/core/registry';
import { registerStarterSkills } from '@/core/skills/starterSkills';
import { registerDefaultMockSuggestions } from '@/services/suggestions/homeSuggestions.mock';
import { registerLinkableProvider } from '@/core/study/linkableEntities';
import { registerAllTools } from '@/tools/registerTools';
import { useFocusRuntime } from '@/services/focus/focusRuntime';
import { useTimersRuntime } from '@/services/focus/timersRuntime';
import { useNotificationStore } from '@/shell/Notifications/notificationStore';
import { consoleManifest } from './console/manifest';
import { suspendConsoleModule } from './console/consoleRuntime';
import { ConsoleWindow } from './console/Window';
import { flashcardsManifest } from './flashcards/manifest';
import { useFlashcardsStore } from './flashcards/flashcardsStore';
import { FlashcardsWidget } from './flashcards/FlashcardsWidget';
import { FlashcardsWindow } from './flashcards/Window';
import { focusManifest } from './focus/manifest';
import { FocusScreenOverlay } from './focus/FocusScreenOverlay';
import { FocusWidget } from './focus/FocusWidget';
import { FocusWindow } from './focus/Window';
import { logsManifest } from './logs/manifest';
import { setLogsSuspended } from './logs/logsRuntime';
import { LogsWindow } from './logs/Window';
import { launcherManifest } from './launcher/manifest';
import { LauncherWindow } from './launcher/Window';
import { networkManifest } from './network/manifest';
import { resumeNetworkModule, suspendNetworkModule } from './network/networkRuntime';
import { NetworkWidget, NetworkWindow } from './network/Window';
import { notesManifest } from './notes/manifest';
import { useNotesStore } from './notes/notesStore';
import { NotesWidget } from './notes/Widget';
import { NotesWindow } from './notes/Window';
import { portsManifest } from './ports/manifest';
import { PortsWindow } from './ports/Window';
import { remindersManifest } from './reminders/manifest';
import { useRemindersStore } from './reminders/remindersStore';
import { RemindersWidget, RemindersWindow } from './reminders/Window';
import { secretsManifest } from './secrets/manifest';
import { SecretsWindow } from './secrets/Window';
import { settingsManifest } from './settings/manifest';
import { SettingsWidget } from './settings/Widget';
import { SettingsWindow } from './settings/Window';
import { toolboxManifest } from './toolbox/manifest';
import { useToolboxStore } from './toolbox/toolboxStore';
import { ToolboxWindow } from './toolbox/Window';

export { FocusScreenOverlay };

function createNoopLifecycle(name: string) {
  return {
    onActivate: () => {},
    onSuspend: () => {},
    onResume: () => {},
    onDispose: () => {},
    _app: name,
  };
}

let registered = false;

export function registerAllApps(): void {
  if (registered) return;
  registered = true;

  const apps: AppDefinition[] = [
    {
      id: 'notes',
      manifest: notesManifest,
      Window: NotesWindow,
      Widget: NotesWidget,
      commands: [
        {
          id: 'notes.new',
          title: 'New Note',
          subtitle: 'Create a blank Markdown note',
          keywords: ['note', 'create', 'write', 'markdown'],
          run: () => {
            eventBus.emit('window.open', { appId: 'notes' });
            eventBus.emit('quickCapture.trigger', { source: 'command' as 'topbar' });
          },
        },
        {
          id: 'notes.folders',
          title: 'Notes: Toggle Folders View',
          subtitle: 'Browse glass folder cards',
          keywords: ['notes', 'folders', 'glassfolder'],
          run: () => {
            eventBus.emit('window.open', { appId: 'notes' });
            const st = useNotesStore.getState();
            st.setViewMode(st.viewMode === 'folders' ? 'list' : 'folders');
          },
        },
      ],
      lifecycle: createNoopLifecycle('notes'),
    },
    {
      id: 'reminders',
      manifest: remindersManifest,
      Window: RemindersWindow,
      Widget: RemindersWidget,
      commands: [
        {
          id: 'reminders.open',
          title: 'Open Reminders',
          subtitle: 'View Today, Tomorrow, and Missed items',
          keywords: ['reminders', 'tasks', 'due', 'schedule'],
          run: () => eventBus.emit('window.open', { appId: 'reminders' }),
        },
      ],
      lifecycle: createNoopLifecycle('reminders'),
    },
    {
      id: 'network',
      manifest: networkManifest,
      Window: NetworkWindow,
      Widget: NetworkWidget,
      commands: [
        {
          id: 'network.open',
          title: 'Open Network Monitor',
          subtitle: 'Measure Lagos download, latency, packet loss & outages',
          keywords: ['network', 'speed test', 'latency', 'outages'],
          run: () => eventBus.emit('window.open', { appId: 'network' }),
        },
      ],
      lifecycle: {
        onActivate: () => resumeNetworkModule(),
        onSuspend: () => suspendNetworkModule(),
        onResume: () => resumeNetworkModule(),
        onDispose: () => suspendNetworkModule(),
      },
    },
    {
      id: 'console',
      manifest: consoleManifest,
      Window: ConsoleWindow,
      commands: [
        {
          id: 'console.open',
          title: 'Open Console',
          subtitle: 'Deterministic command matcher, risk gates & secret redaction',
          keywords: ['console', 'terminal', 'command', 'shell', 'redact'],
          run: () => eventBus.emit('window.open', { appId: 'console' }),
        },
      ],
      lifecycle: {
        onActivate: () => {},
        onSuspend: () => suspendConsoleModule(),
        onResume: () => {},
        onDispose: () => suspendConsoleModule(),
      },
    },
    {
      id: 'flashcards',
      manifest: flashcardsManifest,
      Window: FlashcardsWindow,
      Widget: FlashcardsWidget,
      commands: [
        {
          id: 'flashcards.review',
          title: 'Flashcards: Start Due Review',
          subtitle: 'Begin spaced repetition review queue',
          keywords: ['flashcards', 'study', 'sm2', 'review'],
          run: () => {
            eventBus.emit('window.open', { appId: 'flashcards' });
            useFlashcardsStore.getState().startSession({ scopeNodeId: null, cramMode: false });
          },
        },
      ],
      lifecycle: createNoopLifecycle('flashcards'),
    },
    {
      id: 'focus',
      manifest: focusManifest,
      Window: FocusWindow,
      Widget: FocusWidget,
      commands: [
        {
          id: 'focus.start',
          title: 'Focus: Open & Start Session',
          subtitle: 'Start stopwatch, planned countdown, or linked course block',
          keywords: ['focus', 'pomodoro', 'timer', 'deep work'],
          run: () => eventBus.emit('window.open', { appId: 'focus' }),
        },
      ],
      lifecycle: createNoopLifecycle('focus'),
    },
    {
      id: 'toolbox',
      manifest: toolboxManifest,
      Window: ToolboxWindow,
      commands: [
        {
          id: 'toolbox.open',
          title: 'Open Toolbox',
          subtitle: 'Calculator, Unit Converter, JSON, Base64, Regex & Color',
          keywords: ['tools', 'utilities', 'calculator', 'json', 'regex', 'converter'],
          run: () => eventBus.emit('window.open', { appId: 'toolbox' }),
        },
      ],
      lifecycle: createNoopLifecycle('toolbox'),
    },
    {
      id: 'secrets',
      manifest: secretsManifest,
      Window: SecretsWindow,
      commands: [
        {
          id: 'secrets.open',
          title: 'Open Secret Scanner',
          subtitle: 'Scan a registered project for masked secrets',
          keywords: ['secret', 'scanner', 'key', 'token', 'leak'],
          run: () => eventBus.emit('window.open', { appId: 'secrets' }),
        },
      ],
      lifecycle: createNoopLifecycle('secrets'),
    },
    {
      id: 'logs',
      manifest: logsManifest,
      Window: LogsWindow,
      commands: [
        {
          id: 'logs.open',
          title: 'Open Log Watcher',
          subtitle: 'Tail a log file and group repeated errors',
          keywords: ['logs', 'tail', 'watch', 'errors', 'diagnostics'],
          run: () => eventBus.emit('window.open', { appId: 'logs' }),
        },
      ],
      lifecycle: {
        onActivate: () => setLogsSuspended(false),
        onSuspend: () => setLogsSuspended(true),
        onResume: () => setLogsSuspended(false),
        onDispose: () => setLogsSuspended(true),
      },
    },
    {
      id: 'launcher',
      manifest: launcherManifest,
      Window: LauncherWindow,
      commands: [
        {
          id: 'launcher.open',
          title: 'Open Project Launcher',
          subtitle: 'Git state, editor, and dev server for registered projects',
          keywords: ['launcher', 'projects', 'git', 'dev server', 'editor'],
          run: () => eventBus.emit('window.open', { appId: 'launcher' }),
        },
      ],
      lifecycle: createNoopLifecycle('launcher'),
    },
    {
      id: 'ports',
      manifest: portsManifest,
      Window: PortsWindow,
      commands: [
        {
          id: 'ports.open',
          title: 'Open Port Manager',
          subtitle: 'See listening ports and stop the owning process',
          keywords: ['ports', 'netstat', 'pid', 'process', 'kill'],
          run: () => eventBus.emit('window.open', { appId: 'ports' }),
        },
      ],
      lifecycle: createNoopLifecycle('ports'),
    },
    {
      id: 'settings',
      manifest: settingsManifest,
      Window: SettingsWindow,
      Widget: SettingsWidget,
      lifecycle: createNoopLifecycle('settings'),
    },
  ];

  for (const app of apps) {
    registerApp(app);
  }
  registerAllTools();
  registerStarterSkills();
  registerDefaultMockSuggestions();
}

export function startDailyAppSchedulers(): () => void {
  void useNotesStore.getState().load();
  void useFlashcardsStore.getState().load();
  void useToolboxStore.getState().hydrate();
  void useFocusRuntime.getState().load();
  let stopTimerSched: (() => void) | null = null;
  void useTimersRuntime
    .getState()
    .hydrate()
    .then(() => {
      stopTimerSched = useTimersRuntime.getState().startScheduler();
    });

  const unregisterNoteLinkables = registerLinkableProvider('notes', () =>
    useNotesStore
      .getState()
      .notes.filter((n) => n.trashedAt === null)
      .slice(0, 60)
      .map((n) => ({ type: 'note', id: n.id, label: n.title, subtitle: 'Note' })),
  );

  let prevDndBeforeFocus: boolean | null = null;
  const offFocusStart = eventBus.on('focus.started', () => {
    if (useFocusRuntime.getState().settings.dndDuringFocus) {
      prevDndBeforeFocus = useNotificationStore.getState().dnd;
      useNotificationStore.getState().setDnd(true);
    }
  });
  const offFocusEnd = eventBus.on('focus.ended', () => {
    if (prevDndBeforeFocus !== null) {
      useNotificationStore.getState().setDnd(prevDndBeforeFocus);
      prevDndBeforeFocus = null;
    }
  });

  const stopNotesSyncBridges = useNotesStore.getState().startSyncBridges();
  const offToolInline = eventBus.on('tool.open', ({ toolId, popOut }) => {
    if (!popOut) {
      useToolboxStore.getState().openInlineTool(toolId);
    }
  });
  const offNotesSync = eventBus.on('notes.syncRequested', ({ noteId }) => {
    void useNotesStore
      .getState()
      .load(true)
      .then(() => {
        if (noteId) useNotesStore.getState().selectNote(noteId);
      });
  });
  const offQuickCapture = eventBus.on('quickCapture.trigger', () => {
    const store = useNotesStore.getState();
    if (store.loadState !== 'ready') {
      void store.load().then(() => useNotesStore.getState().createNote());
    } else {
      store.createNote();
    }
  });
  const stopReminders = useRemindersStore.getState().startScheduler();
  return () => {
    unregisterNoteLinkables();
    offFocusStart();
    offFocusEnd();
    stopTimerSched?.();
    offToolInline();
    stopNotesSyncBridges();
    offNotesSync();
    offQuickCapture();
    stopReminders();
  };
}
