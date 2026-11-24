import React from 'react';
import { ArrowLeftRight, Copy } from 'lucide-react';
import type { ToolProps } from '@/contract';
import { Badge, Button, Input, pushToast } from '@/ui/primitives';
import { useToolHistory } from '../shared/useToolHistory';
import { convertUnit, UNIT_CATEGORIES, type UnitCategory } from './logic';

export function UnitConverterTool(_props: ToolProps): React.ReactElement {
  const [category, setCategory] = React.useState<UnitCategory>('data');
  const [amount, setAmount] = React.useState('1');
  const [fromUnit, setFromUnit] = React.useState('KiB');
  const [toUnit, setToUnit] = React.useState('B');
  const { items, record } = useToolHistory('unit-converter');

  const catUnits = UNIT_CATEGORIES[category].units;

  const handleCategoryChange = (next: UnitCategory) => {
    setCategory(next);
    const list = UNIT_CATEGORIES[next].units;
    setFromUnit(list[0]!.id);
    setToUnit(list[1]?.id ?? list[0]!.id);
  };

  const numVal = Number(amount);
  const result = Number.isFinite(numVal) && amount.trim() !== '' ? convertUnit(category, numVal, fromUnit, toUnit) : Number.NaN;

  return (
    <div className="h-full flex flex-col gap-3 p-3.5 overflow-y-auto bg-[var(--surface)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <select
          aria-label="Unit category"
          value={category}
          onChange={(e) => handleCategoryChange(e.target.value as UnitCategory)}
          className="h-9 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-sm text-[var(--text)]"
        >
          {(Object.keys(UNIT_CATEGORIES) as UnitCategory[]).map((key) => (
            <option key={key} value={key}>{UNIT_CATEGORIES[key].label}</option>
          ))}
        </select>
        {category === 'currency' && <Badge tone="warn">Rates are offline snapshot</Badge>}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-2 items-end">
        <div className="space-y-1">
          <label className="text-xs text-[var(--text-muted)] block">From</label>
          <select
            aria-label="From unit"
            value={fromUnit}
            onChange={(e) => setFromUnit(e.target.value)}
            className="w-full h-9 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-2 text-xs text-[var(--text)]"
          >
            {catUnits.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
          </select>
          <Input value={amount} onChange={(e) => setAmount(e.target.value)} type="number" aria-label="Amount to convert" />
        </div>

        <Button
          size="sm"
          variant="secondary"
          aria-label="Swap units"
          onClick={() => {
            setFromUnit(toUnit);
            setToUnit(fromUnit);
          }}
        >
          <ArrowLeftRight className="w-4 h-4" />
        </Button>

        <div className="space-y-1">
          <label className="text-xs text-[var(--text-muted)] block">To</label>
          <select
            aria-label="To unit"
            value={toUnit}
            onChange={(e) => setToUnit(e.target.value)}
            className="w-full h-9 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-2 text-xs text-[var(--text)]"
          >
            {catUnits.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
          </select>
          <div className="h-9 px-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] flex items-center justify-between font-mono-code text-sm tabular-nums">
            <span>{Number.isFinite(result) ? String(result) : 'Invalid input'}</span>
            {Number.isFinite(result) && (
              <button
                type="button"
                aria-label="Copy converted output"
                onClick={() => {
                  void navigator.clipboard?.writeText(String(result));
                  void record(`${amount} ${fromUnit}`, `${result} ${toUnit}`);
                  pushToast({ title: 'Copied', tone: 'ok' });
                }}
                className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {items.length > 0 && (
        <div className="space-y-1 pt-2 border-t border-[var(--border)]">
          <span className="text-xs text-[var(--text-muted)]">Recent conversions</span>
          <div className="space-y-1 max-h-32 overflow-y-auto">
            {items.slice(0, 6).map((h) => (
              <div key={h.id} className="text-xs font-mono-code flex justify-between text-[var(--text-muted)]">
                <span>{h.input}</span>
                <span className="text-[var(--heading)]">= {h.output}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
