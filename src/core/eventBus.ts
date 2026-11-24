export interface ShellEventMap {
  'window.open': { appId: string };
  'tool.open': { toolId: string; popOut?: boolean };
  'window.close': { windowId: string };
  'window.focus': { windowId: string };
  'quickCapture.trigger': { source: 'topbar' | 'shortcut' };
  'layout.reset': { reason: string };
  'theme.changed': { themeId: string; accentId: string };
  'settings.navigate': { page: string };
  'palette.open': { prefix?: '>' | '?' | '' };
  'scene.run': { sceneId: string };
  'home.show': { source: 'dock' | 'shortcut' | 'command' };
  'home.replayIntro': { source: 'settings' };
  'home.pulse': { source: 'ask' };
  'reminder.fired': { id: string; title: string };
  'notification.push': {
    title: string;
    description?: string;
    tone?: 'info' | 'ok' | 'warn' | 'danger';
  };
  'console.openCommand': { rawCommand: string; outputLines: string[] };
  'notes.openNote': { noteId: string };
  'notes.syncRequested': { noteId?: string };
  'reminders.openReminder': { reminderId: string };
  'focus.started': { sessionId: string; label: string; plannedMs?: number };
  'focus.paused': { sessionId: string; pausedAt: number };
  'focus.resumed': { sessionId: string; resumedAt: number };
  'focus.ended': { sessionId: string; label: string; durationMs: number };
  'timer.alarm': { timerId: string; label: string };
}

type Listener<T> = (payload: T) => void;

class EventBus {
  private listeners = new Map<keyof ShellEventMap, Set<Listener<never>>>();

  on<K extends keyof ShellEventMap>(event: K, listener: Listener<ShellEventMap[K]>): () => void {
    const set = this.listeners.get(event) ?? new Set();
    set.add(listener as Listener<never>);
    this.listeners.set(event, set);
    return () => {
      set.delete(listener as Listener<never>);
      if (set.size === 0) {
        this.listeners.delete(event);
      }
    };
  }

  emit<K extends keyof ShellEventMap>(event: K, payload: ShellEventMap[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const listener of set) {
      (listener as Listener<ShellEventMap[K]>)(payload);
    }
  }
}

export const eventBus = new EventBus();
