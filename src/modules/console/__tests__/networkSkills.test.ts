// Phase 8h — NetPulse chat skills: matching, outage filtering, consent gate,
// and the cards the chat renders. No engine internals are imported.

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { err, ok } from '@/contract';
import {
  createNetworkMessage,
  type ConsoleNetworkMessage,
} from '../logic/chat';
import {
  filterOutagesToday,
  formatOutageDuration,
  latestOutage,
  matchNetworkSkill,
  needsSpeedTestConsent,
  summarizeOutages,
} from '../logic/networkSkills';
import { NetworkCard } from '../NetworkCard';

const NOW = new Date(2026, 5, 15, 12, 0, 0).getTime();
const TODAY_9AM = new Date(2026, 5, 15, 9, 0, 0).getTime();
const YESTERDAY_11PM = new Date(2026, 5, 14, 23, 0, 0).getTime();
const TOMORROW_1AM = new Date(2026, 5, 16, 1, 0, 0).getTime();

const OUTAGES = [
  {
    id: 'out-today',
    startMs: TODAY_9AM,
    endMs: TODAY_9AM + 10 * 60_000,
    durationMs: 10 * 60_000,
    targetsFailed: ['cloudflare-1.1.1.1'],
  },
  {
    id: 'out-yesterday',
    startMs: YESTERDAY_11PM,
    endMs: YESTERDAY_11PM + 30 * 60_000,
    durationMs: 30 * 60_000,
    targetsFailed: ['google-8.8.8.8'],
  },
  {
    id: 'out-ongoing',
    startMs: YESTERDAY_11PM + 50 * 60_000,
    endMs: null,
    durationMs: 40 * 60_000,
    targetsFailed: ['lagos-ixp'],
  },
  {
    id: 'out-tomorrow',
    startMs: TOMORROW_1AM,
    endMs: TOMORROW_1AM + 5 * 60_000,
    durationMs: 5 * 60_000,
    targetsFailed: [],
  },
];

function render(message: ConsoleNetworkMessage, busy = false): string {
  return renderToStaticMarkup(
    createElement(NetworkCard, { message, busy, onRunSpeedTest: () => {} }),
  );
}

describe('NetPulse skill matching (Phase 8h)', () => {
  it('matches online/status phrases', () => {
    expect(matchNetworkSkill('am I online')).toBe('status');
    expect(matchNetworkSkill("how's my internet")).toBe('status');
    expect(matchNetworkSkill('how is my connection')).toBe('status');
    expect(matchNetworkSkill('check network status')).toBe('status');
  });

  it('matches last-outage and today phrases without overlap', () => {
    expect(matchNetworkSkill('when was the last outage?')).toBe('last_outage');
    expect(matchNetworkSkill('show me the latest outage')).toBe('last_outage');
    expect(matchNetworkSkill('show outages today')).toBe('outages_today');
    expect(matchNetworkSkill("today's outages")).toBe('outages_today');
  });

  it('matches speed-test phrases', () => {
    expect(matchNetworkSkill('run a speed test')).toBe('speed_test');
    expect(matchNetworkSkill('start speed test')).toBe('speed_test');
    expect(matchNetworkSkill('speed check')).toBe('speed_test');
  });

  it('leaves project commands and unrelated text to the command matcher', () => {
    expect(matchNetworkSkill('build the site')).toBeNull();
    expect(matchNetworkSkill('run the tests')).toBeNull();
    expect(matchNetworkSkill('how do I run tests')).toBeNull();
    expect(matchNetworkSkill('')).toBeNull();
  });
});

describe('NetPulse outage helpers (Phase 8h)', () => {
  it('keeps only outages that overlap the local day', () => {
    const ids = filterOutagesToday(OUTAGES, NOW).map((outage) => outage.id);
    expect(ids).toEqual(['out-today', 'out-ongoing']);
  });

  it('selects the most recent outage by start time', () => {
    expect(latestOutage(OUTAGES)?.id).toBe('out-tomorrow');
    expect(latestOutage([])).toBeNull();
  });

  it('sorts summaries newest first and copies targets', () => {
    const summaries = summarizeOutages(OUTAGES);
    expect(summaries.map((outage) => outage.id)).toEqual([
      'out-tomorrow',
      'out-today',
      'out-ongoing',
      'out-yesterday',
    ]);
    expect(summaries[0]!.targetsFailed).toEqual([]);
  });

  it('formats outage durations for the card', () => {
    expect(formatOutageDuration(15_000)).toBe('under a minute');
    expect(formatOutageDuration(10 * 60_000)).toBe('10m');
    expect(formatOutageDuration(65 * 60_000)).toBe('1h 5m');
    expect(formatOutageDuration(2 * 3_600_000)).toBe('2h');
  });
});

describe('NetPulse consent gate (Phase 8h)', () => {
  it('requires consent when it is absent, failed or denied', () => {
    expect(needsSpeedTestConsent(undefined)).toBe(true);
    expect(
      needsSpeedTestConsent(
        err({ code: 'DENIED', message: 'no consent', retryable: false }),
      ),
    ).toBe(true);
    expect(needsSpeedTestConsent(ok({ granted: false, at: null }))).toBe(true);
  });

  it('allows a run only when stored consent is granted', () => {
    expect(needsSpeedTestConsent(ok({ granted: true, at: 1 }))).toBe(false);
  });
});

describe('NetPulse chat cards (Phase 8h)', () => {
  it('renders latest ping and the engine label', () => {
    const message: ConsoleNetworkMessage = {
      ...createNetworkMessage('status', 'ready', NOW),
      status: {
        latencyMs: 42.4,
        downMbps: 88.2,
        status: 'active',
        timestamp: NOW,
        engine: 'NetPulse',
      },
    };
    const html = render(message);
    expect(html).toContain('You are online');
    expect(html).toContain('console-network-latency');
    expect(html).toContain('42 ms');
    expect(html).toContain('88.2 Mbps');
    expect(html).toContain('Engine: NetPulse');
  });

  it('renders a last outage with duration and failed probes', () => {
    const message: ConsoleNetworkMessage = {
      ...createNetworkMessage('last_outage', 'ready', NOW),
      outages: summarizeOutages([OUTAGES[0]!]),
    };
    const html = render(message);
    expect(html).toContain('Last outage');
    expect(html).toContain('10m');
    expect(html).toContain('cloudflare-1.1.1.1');
  });

  it('renders an empty today result clearly', () => {
    const message: ConsoleNetworkMessage = {
      ...createNetworkMessage('outages_today', 'ready', NOW),
      outages: [],
    };
    expect(render(message)).toContain('No outages today.');
  });

  it('renders a speed-test action card with Run and the metered note', () => {
    const message = createNetworkMessage('speed_test', 'proposed', NOW);
    const html = render(message);
    expect(html).toContain('console-speedtest-run-btn');
    expect(html).toContain('Run speed test');
    expect(html).toContain('metered connection');
    expect(html).toContain('Ookla runs only after your stored consent');
    expect(html).not.toContain('console-speedtest-running');
  });

  it('renders speed-test progress and a completed result', () => {
    const running: ConsoleNetworkMessage = {
      ...createNetworkMessage('speed_test', 'running', NOW),
      speedTest: {
        progress: { phase: 'download', percent: 55, currentMbps: 72.1 },
      },
    };
    const runningHtml = render(running);
    expect(runningHtml).toContain('console-speedtest-progress');
    expect(runningHtml).toContain('55%');
    expect(runningHtml).toContain('download');

    const done: ConsoleNetworkMessage = {
      ...createNetworkMessage('speed_test', 'done', NOW),
      state: 'done',
      speedTest: {
        result: {
          status: 'complete',
          downMbps: 88.2,
          upMbps: 21.4,
          latencyMs: 38,
          jitterMs: 3,
          lossPct: 0.2,
          timestamp: NOW,
          engine: 'NetPulse',
        },
      },
    };
    const doneHtml = render(done);
    expect(doneHtml).toContain('88.2 Mbps');
    expect(doneHtml).toContain('21.4 Mbps');
    expect(doneHtml).toContain('38 ms');
    expect(doneHtml).toContain('0.2%');
    expect(doneHtml).toContain('Engine: NetPulse');
    expect(doneHtml).not.toContain('console-speedtest-run-btn');
  });

  it('renders a speed-test error without hiding the metered note', () => {
    const message: ConsoleNetworkMessage = {
      ...createNetworkMessage('speed_test', 'error', NOW),
      error: 'Ookla CLI is not installed.',
    };
    const html = render(message);
    expect(html).toContain('Ookla CLI is not installed.');
    expect(html).toContain('metered connection');
  });
});
