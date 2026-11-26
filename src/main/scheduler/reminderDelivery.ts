// Reminder action delivery queue (Phase 6e, item 3).
//
// The main scheduler fires native notifications even while the window is hidden or
// the renderer is reloading. Actions are queued until the renderer signals ready
// (`did-finish-load`), then flushed in order. Bounded so a long renderer outage
// cannot grow memory without limit.

import type { ReminderItem } from '@/services/reminders/reminders.types';
import { logMainEvent } from '../crash/crashLogging';

export const MAX_PENDING_ACTIONS = 50;

export interface ReminderActionDelivery {
  /** Queue (or send, when ready) one fired reminder's action. */
  enqueue(item: ReminderItem): void;
  /** Renderer ready state; flushes the queue when it becomes ready. */
  setReady(ready: boolean): void;
  /** Actions waiting for the renderer. */
  pendingCount(): number;
}

const occurrenceKey = (item: ReminderItem): string =>
  `${item.id}:${item.lastOccurrenceAt ?? item.dueAt}`;

export function createReminderActionDelivery(opts: {
  send: (item: ReminderItem) => void;
  maxQueue?: number;
}): ReminderActionDelivery {
  const maxQueue = opts.maxQueue ?? MAX_PENDING_ACTIONS;
  const queue: ReminderItem[] = [];
  let ready = false;

  function flush(): void {
    while (ready && queue.length > 0) {
      const item = queue.shift();
      if (!item) return;
      try {
        opts.send(item);
      } catch (error) {
        logMainEvent(`Reminder action delivery failed for ${item.id}: ${(error as Error).message}`);
      }
    }
  }

  return {
    enqueue(item) {
      // Never queue the same occurrence twice (fire + notification click).
      if (queue.some((queued) => occurrenceKey(queued) === occurrenceKey(item))) return;
      queue.push(item);
      if (queue.length > maxQueue) {
        const dropped = queue.shift();
        logMainEvent(`Reminder action queue full; dropped ${dropped?.id ?? 'unknown'}.`);
      }
      flush();
    },
    setReady(next) {
      ready = next;
      if (ready) flush();
    },
    pendingCount: () => queue.length,
  };
}
