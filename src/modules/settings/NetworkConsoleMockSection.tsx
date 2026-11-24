import React from 'react';
import { useMockControlsStore } from '@/services/mockControls/mockControls.store';
import type {
  ConsoleFaultMode,
  NetworkTestFaultMode,
} from '@/services/mockControls/mockControls.types';
import { Badge, Segmented, Toggle } from '@/ui/primitives';

export function NetworkConsoleMockSection(): React.ReactElement {
  const breakNetwork = useMockControlsStore((s) => s.breakNetwork);
  const networkTestFault = useMockControlsStore((s) => s.networkTestFault);
  const consoleFaultMode = useMockControlsStore((s) => s.consoleFaultMode);

  const setBreakNetwork = useMockControlsStore((s) => s.setBreakNetwork);
  const setNetworkTestFault = useMockControlsStore((s) => s.setNetworkTestFault);
  const setConsoleFaultMode = useMockControlsStore((s) => s.setConsoleFaultMode);

  return (
    <div
      data-testid="dev-phase5-controls"
      className="space-y-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[var(--heading)]">
          Network &amp; Console Fault Controls
        </h3>
        <Badge tone={breakNetwork ? 'danger' : 'ok'}>
          {breakNetwork ? 'Network broken' : 'Link healthy'}
        </Badge>
      </div>

      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-[var(--text)]">Break the network</p>
          <p className="text-xs text-[var(--text-muted)]">
            Fails multi-target probes, opens an outage, fails speed tests, and marks TopBar &amp;
            Home Offline.
          </p>
        </div>
        <Toggle
          checked={breakNetwork}
          onCheckedChange={setBreakNetwork}
          ariaLabel="Break the network"
          data-testid="dev-break-network"
        />
      </div>

      <div className="space-y-1.5">
        <span className="text-xs font-medium text-[var(--text-muted)] block">
          Network test &amp; data fault
        </span>
        <Segmented<NetworkTestFaultMode>
          ariaLabel="Network test fault mode"
          value={networkTestFault}
          onValueChange={setNetworkTestFault}
          options={[
            { value: 'normal', label: 'Normal' },
            { value: 'partial-upload', label: 'Partial upload' },
            { value: 'fail-test', label: 'Fail test' },
            { value: 'empty', label: 'Empty' },
            { value: 'loading', label: 'Loading' },
            { value: 'error', label: 'Error' },
          ]}
        />
      </div>

      <div className="space-y-1.5">
        <span className="text-xs font-medium text-[var(--text-muted)] block">
          Console fault mode
        </span>
        <Segmented<ConsoleFaultMode>
          ariaLabel="Console fault mode"
          value={consoleFaultMode}
          onValueChange={setConsoleFaultMode}
          options={[
            { value: 'normal', label: 'Normal' },
            { value: 'empty', label: 'Empty' },
            { value: 'loading', label: 'Loading' },
            { value: 'error', label: 'Error' },
            { value: 'stream-fail', label: 'Stream fail' },
          ]}
        />
      </div>
    </div>
  );
}
