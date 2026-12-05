// Renderer service-status store tests (Phase 6g).

import { describe, expect, it, vi } from 'vitest';
import { SERVICES_RETRY_CHANNEL, SUPERVISED_SERVICE_IDS, type ServiceStatus } from '@/contract/serviceStatus';
import { useServiceStatusStore } from '../serviceStatusStore';

describe('service status store (Phase 6g)', () => {
  it('treats every service as ready in the browser preview (no main process)', async () => {
    useServiceStatusStore.setState({ statuses: [], hydrated: false });
    await useServiceStatusStore.getState().hydrate();
    const state = useServiceStatusStore.getState();
    expect(state.hydrated).toBe(true);
    expect(state.statuses).toHaveLength(SUPERVISED_SERVICE_IDS.length);
    expect(state.statuses.every((s) => s.state === 'ready')).toBe(true);
  });

  it('mirrors the main IPC stream and routes Retry', async () => {
    const holder: { watch?: (statuses: ServiceStatus[]) => void } = {};
    const invoke = vi.fn(async (channel: string) => {
      if (channel === 'services:status') return [];
      return { ok: true };
    });
    (globalThis as unknown as { window: unknown }).window = {
      soren: {
        invoke,
        on: (_channel: string, cb: (statuses: ServiceStatus[]) => void) => {
          holder.watch = cb;
          return () => undefined;
        },
      },
    };
    useServiceStatusStore.setState({ statuses: [], hydrated: false });
    await useServiceStatusStore.getState().hydrate();

    holder.watch?.([{ id: 'console', state: 'starting', since: 1, retryable: false }]);
    expect(useServiceStatusStore.getState().statuses[0]?.state).toBe('starting');

    useServiceStatusStore.getState().retry('console');
    expect(invoke).toHaveBeenCalledWith(SERVICES_RETRY_CHANNEL, { id: 'console' });

    delete (globalThis as unknown as { window?: unknown }).window;
  });
});
