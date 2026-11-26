// Reminder action delivery queue tests (Phase 6e, item 3).
//
// The renderer reports ready on did-finish-load; actions fired while it is loading
// (startup, reload, hidden window) queue and flush in order. Nothing is lost.

import { describe, expect, it } from 'vitest';
import type { ReminderItem } from '@/services/reminders/reminders.types';
import { createReminderActionDelivery } from '../reminderDelivery';

const base = {
  title: 'Reminder',
  dueAt: 1_700_000_000_000,
  repeat: 'none',
  priority: 'medium',
  completedAt: null,
  snoozedUntil: null,
  firedAt: null,
  lastOccurrenceAt: null,
  missed: false,
  notifyBrowser: false,
  action: { type: 'none' },
  createdAt: 1_699_999_000_000,
  updatedAt: 1_700_000_000_000,
} as const;

function makeItem(id: string, overrides: Partial<ReminderItem> = {}): ReminderItem {
  return { id, ...base, ...overrides } as ReminderItem;
}

describe('reminder action delivery (Phase 6e item 3)', () => {
  it('queues while the renderer is not ready and flushes on ready (hidden -> shown)', () => {
    const sent: string[] = [];
    const delivery = createReminderActionDelivery({ send: (item) => sent.push(item.id) });

    delivery.enqueue(makeItem('first'));
    delivery.enqueue(makeItem('second'));
    expect(sent).toEqual([]);
    expect(delivery.pendingCount()).toBe(2);

    delivery.setReady(true);
    expect(sent).toEqual(['first', 'second']);
    expect(delivery.pendingCount()).toBe(0);
  });

  it('sends immediately once the renderer is ready', () => {
    const sent: string[] = [];
    const delivery = createReminderActionDelivery({ send: (item) => sent.push(item.id) });
    delivery.setReady(true);

    delivery.enqueue(makeItem('live'));
    expect(sent).toEqual(['live']);
    expect(delivery.pendingCount()).toBe(0);
  });

  it('queues again after a reload (ready -> loading -> ready)', () => {
    const sent: string[] = [];
    const delivery = createReminderActionDelivery({ send: (item) => sent.push(item.id) });
    delivery.setReady(true);
    delivery.enqueue(makeItem('before-reload'));
    delivery.setReady(false); // did-start-loading
    delivery.enqueue(makeItem('during-reload'));
    expect(sent).toEqual(['before-reload']);
    delivery.setReady(true); // did-finish-load
    expect(sent).toEqual(['before-reload', 'during-reload']);
  });

  it('never queues the same occurrence twice (fire + notification click)', () => {
    const sent: string[] = [];
    const delivery = createReminderActionDelivery({ send: (item) => sent.push(item.id) });
    const item = makeItem('dedupe', { lastOccurrenceAt: 1_700_000_000_000 });

    delivery.enqueue(item);
    delivery.enqueue(item);
    expect(delivery.pendingCount()).toBe(1);

    delivery.setReady(true);
    expect(sent).toEqual(['dedupe']);
  });

  it('bounds the queue, dropping the oldest action', () => {
    const sent: string[] = [];
    const delivery = createReminderActionDelivery({ send: (item) => sent.push(item.id), maxQueue: 2 });

    delivery.enqueue(makeItem('oldest'));
    delivery.enqueue(makeItem('middle'));
    delivery.enqueue(makeItem('newest'));
    expect(delivery.pendingCount()).toBe(2);

    delivery.setReady(true);
    expect(sent).toEqual(['middle', 'newest']);
  });
});
