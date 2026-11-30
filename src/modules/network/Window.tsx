import React from 'react';
import type { NetworkPulseSample, WidgetProps, WindowProps } from '@/contract';
import { cn } from '@/lib/utils';
import { getServices } from '@/services';
import { DEFAULT_NETWORK_SETTINGS } from '@/services/network/networkSeed';
import type {
  NetworkHistorySnapshot,
  NetworkLogEntry,
  NetworkLogFilter,
  NetworkOutage,
  NetworkRange,
  NetworkSettings,
  SpeedResult,
  SpeedTestProgress,
} from '@/services/network/network.types';
import { Button, Dialog, EmptyState, ErrorState, pushToast, Skeleton } from '@/ui/primitives';
import { LogTab } from './LogTab';
import { MeasureTab } from './MeasureTab';
import { OutagesTab } from './OutagesTab';
import { SettingsTab } from './SettingsTab';
import { TrendsTab } from './TrendsTab';
import { formatSpeedMbps } from './logic/units';
import { registerNetworkSubscription } from './networkRuntime';

type NetworkTabId = 'measure' | 'trends' | 'outages' | 'log' | 'settings';

const TABS: Array<{ id: NetworkTabId; label: string }> = [
  { id: 'measure', label: 'Measure' },
  { id: 'trends', label: 'Trends' },
  { id: 'outages', label: 'Outages' },
  { id: 'log', label: 'Log' },
  { id: 'settings', label: 'Settings' },
];

export function NetworkWindow(_props: WindowProps): React.ReactElement {
  const [activeTab, setActiveTab] = React.useState<NetworkTabId>('measure');
  const [range, setRange] = React.useState<NetworkRange>('24h');
  const [logFilter, setLogFilter] = React.useState<NetworkLogFilter>('all');

  const [loadState, setLoadState] = React.useState<'loading' | 'ready' | 'error'>('loading');
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [pulse, setPulse] = React.useState<NetworkPulseSample | null>(null);
  const [pulseError, setPulseError] = React.useState<string | null>(null);
  const [lastTest, setLastTest] = React.useState<SpeedResult | null>(null);
  const [history, setHistory] = React.useState<NetworkHistorySnapshot | null>(null);
  const [outages, setOutages] = React.useState<NetworkOutage[]>([]);
  const [logs, setLogs] = React.useState<NetworkLogEntry[]>([]);
  const [settings, setSettings] = React.useState<NetworkSettings>(DEFAULT_NETWORK_SETTINGS);

  const [testing, setTesting] = React.useState(false);
  const [progress, setProgress] = React.useState<SpeedTestProgress | null>(null);
  const [consentOpen, setConsentOpen] = React.useState(false);

  const [reloadTick, setReloadTick] = React.useState(0);

  const reloadData = React.useCallback(() => {
    setReloadTick((t) => t + 1);
  }, []);

  React.useEffect(() => {
    let active = true;
    const net = getServices().network;
    void Promise.all([
      net.getHistory(range),
      net.getOutages(activeTab === 'measure' ? '30d' : range),
      net.getLog(logFilter),
      net.getSettings(),
    ]).then(([histRes, outRes, logRes, setRes]) => {
      if (!active) return;
      if (!histRes.ok) {
        setLoadError(histRes.error.message);
        setLoadState('error');
        return;
      }
      setHistory(histRes.value);
      if (outRes.ok) setOutages(outRes.value);
      if (logRes.ok) setLogs(logRes.value);
      if (setRes.ok) setSettings(setRes.value);
      setLoadError(null);
      setLoadState('ready');
    });
    return () => {
      active = false;
    };
  }, [activeTab, logFilter, range, reloadTick]);

  React.useEffect(() => {
    const net = getServices().network;
    return registerNetworkSubscription(
      net,
      (res) => {
        if (res.ok) {
          setPulse(res.value);
          setPulseError(null);
        } else {
          setPulse(null);
          setPulseError(res.error.message);
        }
      },
      () => {
        reloadData();
      },
    );
  }, [reloadData]);

  const handleRunTest = async () => {
    // 7e: Ookla runs only on this click AND only after stored first-run consent.
    const consent = await getServices().network.getConsent?.();
    if (!consent?.ok || !consent.value.granted) {
      setConsentOpen(true);
      return;
    }
    await performTest();
  };

  const performTest = async () => {
    setTesting(true);
    setProgress({ phase: 'latency', percent: 10, currentMbps: 0 });
    const res = await getServices().network.runSpeedTest((p) => setProgress(p));
    setTesting(false);
    if (!res.ok) {
      pushToast({ title: 'Speed test error', description: res.error.message, tone: 'danger' });
      return;
    }
    setLastTest(res.value);
    reloadData();
  };

  const handleSaveSettings = async (patch: Partial<NetworkSettings>) => {
    const res = await getServices().network.setSettings(patch);
    if (res.ok) {
      setSettings(res.value);
    }
  };

  return (
    <div className="h-full flex flex-col bg-[var(--surface)]" data-testid="network-window">
      {/* Header matching 03-Network-App */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] px-5 pt-3 pb-0">
        <h2 className="font-serif-display text-2xl font-semibold text-[var(--heading)] pb-2.5">
          Network
        </h2>
        <nav aria-label="Network sections" className="flex items-center gap-1 overflow-x-auto">
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`network-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'min-h-8 px-3 pb-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer',
                  active
                    ? 'border-[var(--text)] text-[var(--heading)]'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]',
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-5">
        {loadState === 'loading' ? (
          <div className="space-y-4" data-testid="network-loading">
            <Skeleton className="h-56" />
            <div className="grid grid-cols-3 gap-3">
              <Skeleton className="h-20" />
              <Skeleton className="h-20" />
              <Skeleton className="h-20" />
            </div>
          </div>
        ) : loadState === 'error' ? (
          <ErrorState
            title="Could not load Network diagnostics"
            message="Mock network telemetry returned an error."
            details={loadError ?? undefined}
            onRetry={() => {
              setLoadState('loading');
              reloadData();
            }}
          />
        ) : history && history.points.length === 0 && !pulse && activeTab === 'measure' && outages.length === 0 ? (
          <EmptyState
            title="No network measurements yet"
            description="Run your first speed test to inspect Lagos latency trends, health breakdown, and plan headroom."
            actionLabel="Run first speed test"
            onAction={() => void handleRunTest()}
          />
        ) : activeTab === 'measure' ? (
          <MeasureTab
            pulse={pulse}
            pulseError={pulseError}
            lastTest={lastTest}
            history24h={history}
            outages30d={outages}
            settings={settings}
            testing={testing}
            progress={progress}
            onRunTest={() => void handleRunTest()}
            onOpenTab={(next) => setActiveTab(next)}
          />
        ) : activeTab === 'trends' ? (
          <TrendsTab
            range={range}
            onRangeChange={setRange}
            history={history}
            settings={settings}
          />
        ) : activeTab === 'outages' ? (
          <OutagesTab range={range} onRangeChange={setRange} outages={outages} />
        ) : activeTab === 'log' ? (
          <LogTab filter={logFilter} onFilterChange={setLogFilter} entries={logs} />
        ) : (
          <SettingsTab
            key={`${settings.probeIntervalSec}-${settings.planDownMbps}-${settings.planUpMbps}-${settings.latencyWarnMs}-${settings.lossWarnPct}-${settings.monthlyDataCapGb}`}
            settings={settings}
            onSave={handleSaveSettings}
          />
        )}
      </div>

      <Dialog
        open={consentOpen}
        onOpenChange={setConsentOpen}
        title="Run a real speed test?"
        description="Soren can use your installed Ookla Speedtest CLI. It transfers data to a test server; on a metered connection this may incur charges. Consent is stored on this device and is required before the CLI runs with license/GDPR acceptance flags. Without consent, the NetPulse fallback measures latency only."
      >
        <div className="flex flex-wrap justify-end gap-2 mt-2">
          <Button
            size="sm"
            variant="secondary"
            data-testid="speedtest-fallback-btn"
            onClick={() => {
              setConsentOpen(false);
              void performTest();
            }}
          >
            Use fallback (latency only)
          </Button>
          <Button
            size="sm"
            variant="primary"
            data-testid="speedtest-consent-btn"
            onClick={() => {
              setConsentOpen(false);
              void (async () => {
                const stored = await getServices().network.setConsent?.(true);
                if (!stored?.ok) {
                  pushToast({ title: 'Could not save consent', tone: 'danger' });
                  return;
                }
                await performTest();
              })();
            }}
          >
            Allow Ookla CLI once, remember choice
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

export function NetworkWidget({ onExpand }: WidgetProps): React.ReactElement {
  const [sample, setSample] = React.useState<NetworkPulseSample | null>(null);

  React.useEffect(() => {
    return registerNetworkSubscription(
      getServices().network,
      (res) => {
        if (res.ok) setSample(res.value);
        else setSample(null);
      },
      () => {},
    );
  }, []);

  const speed = sample ? formatSpeedMbps(sample.downMbps) : { value: '--', unit: 'Mbps' };

  return (
    <div className="p-4 flex flex-col justify-between h-full">
      <div className="flex items-center justify-between">
        <h3 className="font-serif-display text-lg font-semibold text-[var(--heading)]">Network</h3>
        <span className="text-xs tabular-nums text-[var(--text-muted)]">
          {sample ? `${sample.latencyMs} ms` : 'Offline'}
        </span>
      </div>
      <div>
        <p className="font-serif-display text-2xl font-semibold tabular-nums text-[var(--heading)]">
          {speed.value}{' '}
          <span className="text-sm font-normal text-[var(--text-muted)]">{speed.unit}</span>
        </p>
        <p className={cn('text-xs', sample ? (sample.status === 'degraded' ? 'text-[var(--warn)]' : 'text-[var(--ok)]') : 'text-[var(--danger)]')}>
          {sample ? (sample.status === 'degraded' ? 'Degraded' : 'Optimal') : 'Outage / Offline'}
        </p>
      </div>
      <Button size="sm" variant="ghost" onClick={onExpand}>
        Inspect
      </Button>
    </div>
  );
}
