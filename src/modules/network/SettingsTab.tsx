import React from 'react';
import type { NetworkSettings } from '@/services/network/network.types';
import { Button, Input, pushToast } from '@/ui/primitives';

export interface SettingsTabProps {
  settings: NetworkSettings;
  onSave: (patch: Partial<NetworkSettings>) => Promise<void>;
}

export function SettingsTab({ settings, onSave }: SettingsTabProps): React.ReactElement {
  const [probeIntervalSec, setProbeIntervalSec] = React.useState(String(settings.probeIntervalSec));
  const [planDownMbps, setPlanDownMbps] = React.useState(String(settings.planDownMbps));
  const [planUpMbps, setPlanUpMbps] = React.useState(String(settings.planUpMbps));
  const [latencyWarnMs, setLatencyWarnMs] = React.useState(String(settings.latencyWarnMs));
  const [lossWarnPct, setLossWarnPct] = React.useState(String(settings.lossWarnPct));
  const [monthlyDataCapGb, setMonthlyDataCapGb] = React.useState(String(settings.monthlyDataCapGb));
  const [saving, setSaving] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await onSave({
      probeIntervalSec: Number(probeIntervalSec) || settings.probeIntervalSec,
      planDownMbps: Number(planDownMbps) || settings.planDownMbps,
      planUpMbps: Number(planUpMbps) || settings.planUpMbps,
      latencyWarnMs: Number(latencyWarnMs) || settings.latencyWarnMs,
      lossWarnPct: Number(lossWarnPct) || settings.lossWarnPct,
      monthlyDataCapGb: Number(monthlyDataCapGb) || settings.monthlyDataCapGb,
    });
    setSaving(false);
    pushToast({ title: 'Network settings saved', tone: 'ok' });
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 max-w-lg">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input
          label="Probe interval (sec)"
          type="number"
          min={1}
          max={60}
          value={probeIntervalSec}
          onChange={(e) => setProbeIntervalSec(e.target.value)}
        />
        <Input
          label="Plan download (Mbps)"
          type="number"
          min={1}
          max={10000}
          value={planDownMbps}
          onChange={(e) => setPlanDownMbps(e.target.value)}
        />
        <Input
          label="Plan upload (Mbps)"
          type="number"
          min={1}
          max={10000}
          value={planUpMbps}
          onChange={(e) => setPlanUpMbps(e.target.value)}
        />
        <Input
          label="Latency alert threshold (ms)"
          type="number"
          min={20}
          max={1000}
          value={latencyWarnMs}
          onChange={(e) => setLatencyWarnMs(e.target.value)}
        />
        <Input
          label="Packet loss warning (%)"
          type="number"
          min={0.1}
          max={25}
          step={0.1}
          value={lossWarnPct}
          onChange={(e) => setLossWarnPct(e.target.value)}
        />
        <Input
          label="Monthly data cap (GB)"
          type="number"
          min={10}
          max={5000}
          value={monthlyDataCapGb}
          onChange={(e) => setMonthlyDataCapGb(e.target.value)}
        />
      </div>

      <Button type="submit" variant="primary" size="sm" disabled={saving}>
        {saving ? 'Saving…' : 'Save network settings'}
      </Button>
    </form>
  );
}
