// Perf-only suite: ConsoleService DENIED stub swap with server-rendered UI.
// Kept out of the default suite because its dynamic UI imports can time out
// under full-suite parallel load; assertions are unchanged.

import { beforeEach, describe, expect, it } from 'vitest';
import { err, ok } from '@/contract';
import { getServices, resetServices, setServices } from '@/services';
import type { ConsoleService } from '@/services/console/console.types';
import { interpretConsoleInput } from '../logic/matcher';
import { RiskPlanCard } from '../RiskPlanCard';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

describe('Console DENIED stub swap (perf suite)', () => {
  beforeEach(() => {
    resetServices();
  });

  it('supports ConsoleService DENIED stub swap via setServices and renders blocked state', async () => {
    const deniedStub: ConsoleService = {
      interpret: async (text) => ok(interpretConsoleInput(text)),
      preflight: async (plan) => ok({ ok: true, cwd: plan.cwd }),
      run: (_plan, onEvent) => {
        onEvent?.({ type: 'error', message: 'Denied by stub policy' });
        return {
          cancel: () => {},
          done: Promise.resolve(err({ code: 'DENIED', message: 'Denied by stub policy', retryable: false })),
        };
      },
      createCheckpoint: async (project) => ok({ id: 'ckpt-stub', project, createdAt: 1, label: 'Stub' }),
      getProjects: () => [],
      refreshProjects: async () => ok([]),
      registerPickedProject: async () => ok(null),
      removeProject: async () => err({ code: 'NOT_FOUND', message: 'stub', retryable: false }),
      getHistory: async () => ok([]),
      togglePinHistory: async () => ok([]),
      clearHistory: async () => ok(undefined),
    };

    setServices({ console: deniedStub });
    const planRes = await getServices().console.interpret('git status');
    expect(planRes.ok && planRes.value.status === 'matched').toBe(true);
    if (!planRes.ok || planRes.value.status !== 'matched') return;

    const runRes = await getServices().console.run(planRes.value.plan).done;
    expect(runRes.ok).toBe(false);
    if (!runRes.ok) {
      expect(runRes.error.code).toBe('DENIED');
      const blockedHtml = renderToStaticMarkup(
        createElement(RiskPlanCard, {
          plan: { ...planRes.value.plan, risk: 'blocked', reason: runRes.error.message },
          running: false,
          onRun: () => {},
          onCancel: () => {},
        }),
      );
      expect(blockedHtml).toContain('Risk: Blocked');
      expect(blockedHtml).toContain('Denied by stub policy');
      expect(blockedHtml).not.toContain('console-low-run-btn');
    }
  });
});
