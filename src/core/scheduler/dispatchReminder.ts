import { commandRegistry } from '@/core/commands';
import { eventBus } from '@/core/eventBus';
import { getApp, getTool } from '@/core/registry';
import { useSceneStore } from '@/core/scenes/sceneStore';
import { findMockProject } from '@/services/projects/projects.mock';
import type { ReminderAction, ReminderItem } from '@/services/reminders/reminders.types';
import { useNotificationStore } from '@/shell/Notifications/notificationStore';
import { pushToast } from '@/ui/primitives';

export function formatReminderActionSummary(action: ReminderAction): string {
  switch (action.type) {
    case 'none':
      return 'No action';
    case 'openApp':
      return `Open ${getApp(action.appId)?.manifest.name ?? action.appId}`;
    case 'openTool':
      return `Open tool: ${getTool(action.toolId)?.manifest.name ?? action.toolId}`;
    case 'runScene': {
      const scene = useSceneStore.getState().scenes.find((s) => s.id === action.sceneId);
      return `Run scene: ${scene?.name ?? action.sceneId}`;
    }
    case 'runCommand':
      return action.label;
  }
}

export async function executeReminderAction(action: ReminderAction): Promise<boolean> {
  if (action.type === 'none') return false;

  if (action.type === 'openApp') {
    if (!getApp(action.appId)) {
      pushToast({
        title: 'Reminder action unavailable',
        description: `App "${action.appId}" is not available.`,
        tone: 'warn',
        source: 'reminders',
      });
      return false;
    }
    eventBus.emit('window.open', { appId: action.appId });
    return true;
  }

  if (action.type === 'runScene') {
    const result = await useSceneStore.getState().runScene(action.sceneId);
    return result.completedActions > 0;
  }

  if (action.type === 'openTool') {
    const tool = getTool(action.toolId);
    if (!tool) {
      pushToast({
        title: 'Reminder action unavailable',
        description: `Tool "${action.toolId}" is unavailable.`,
        tone: 'warn',
        source: 'reminders',
      });
      return false;
    }
    eventBus.emit('tool.open', { toolId: tool.id });
    return true;
  }

  if (action.type === 'runCommand') {
    if (action.projectId) {
      const project = findMockProject(action.projectId);
      if (project) {
        eventBus.emit('console.openCommand', {
          rawCommand: action.rawCommand ?? project.devCommand,
          outputLines: [
            `[mock project] Opening ${project.name} (${project.stack})`,
            `cwd: ~/${project.localPathHint}`,
            `$ ${project.devCommand}`,
            'Mock ready: dev server launch stays simulated until Stage B.',
          ],
        });
        eventBus.emit('window.open', { appId: 'console' });
        pushToast({
          title: `Opened project: ${project.name}`,
          description: `${project.localPathHint} · ${project.devCommand}`,
          tone: 'ok',
          source: 'reminders',
        });
        return true;
      }
    }

    if (action.rawCommand) {
      const executed = await commandRegistry.execute(action.rawCommand);
      if (executed) return true;
    }

    pushToast({
      title: action.label,
      description: 'Command queued in mock registry.',
      tone: 'info',
      source: 'reminders',
    });
    return true;
  }

  return false;
}

export interface DispatchReminderOptions {
  /**
   * Show a browser `Notification`. Stage B main sends the native notification, so
   * the renderer passes false to avoid a duplicate (Phase 6e, item 3).
   */
  browserNotification?: boolean;
}

export function dispatchFiredReminder(
  item: ReminderItem,
  triggerAction = true,
  options: DispatchReminderOptions = {},
): void {
  const actionSummary =
    item.action.type !== 'none' ? ` · ${formatReminderActionSummary(item.action)}` : '';
  const title = item.missed ? `Missed: ${item.title}` : item.title;
  const description = item.missed
    ? `Scheduled time passed${actionSummary}`
    : `Reminder due now${actionSummary}`;

  // pushToast feeds ToastViewport + NotificationCenter via connectNotificationToastBridge()
  pushToast({
    title,
    description,
    tone: item.missed ? 'warn' : 'info',
    priority: item.priority === 'high' ? 'high' : 'normal',
    source: 'reminders',
    actionLabel: item.action.type !== 'none' ? formatReminderActionSummary(item.action) : undefined,
    onAction:
      item.action.type !== 'none'
        ? () => {
            void executeReminderAction(item.action);
          }
        : undefined,
  });

  eventBus.emit('reminder.fired', { id: item.id, title: item.title });

  // Fire optional browser Notification if permitted and not suppressed by DND.
  // Main owns native notifications in Stage B; callers can opt out (item 3).
  const browserNotification = options.browserNotification ?? true;
  const dnd = useNotificationStore.getState().dnd;
  if (
    browserNotification &&
    item.notifyBrowser &&
    !dnd &&
    typeof window !== 'undefined' &&
    'Notification' in window &&
    window.Notification.permission === 'granted'
  ) {
    try {
      new window.Notification(title, { body: description });
    } catch {
      // Ignore restricted headless contexts safely
    }
  }

  if (triggerAction && item.action.type !== 'none') {
    void executeReminderAction(item.action);
  }
}
