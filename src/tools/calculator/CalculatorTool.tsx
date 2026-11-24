import React from 'react';
import { Check, Copy, Delete, History } from 'lucide-react';
import type { ToolProps } from '@/contract';
import { cn } from '@/lib/utils';
import { Button, Input, Segmented } from '@/ui/primitives';
import { useToolHistory } from '../shared/useToolHistory';
import {
  evaluateExpression,
  formatProgrammerRepresentations,
  type BitWidth,
  type CalcMode,
} from './logic';

const STD_BUTTONS = ['7', '8', '9', '/', '4', '5', '6', '*', '1', '2', '3', '-', '0', '.', '(', ')'];
const SCI_FUNCS = ['sin(', 'cos(', 'tan(', 'sqrt(', 'log(', 'ln(', 'pi', '^'];

export function CalculatorTool(_props: ToolProps): React.ReactElement {
  const [mode, setMode] = React.useState<CalcMode>('standard');
  const [bitWidth, setBitWidth] = React.useState<BitWidth>(32);
  const [expr, setExpr] = React.useState('0.1 + 0.2');
  const [copied, setCopied] = React.useState(false);
  const [showHist, setShowHist] = React.useState(false);
  const { items, record, clear } = useToolHistory('calculator');

  const evaluated = React.useMemo(() => evaluateExpression(expr), [expr]);
  const progReps = React.useMemo(() => {
    if (!evaluated.ok) return null;
    return formatProgrammerRepresentations(evaluated.value, bitWidth);
  }, [evaluated, bitWidth]);

  const handleEquals = () => {
    if (!evaluated.ok) return;
    void record(expr, evaluated.formatted);
    setExpr(evaluated.formatted);
  };

  const appendToken = (t: string) => setExpr((prev) => (prev === '0' && /[0-9]/.test(t) ? t : prev + t));

  return (
    <div className="h-full flex flex-col gap-2.5 p-3 overflow-y-auto bg-[var(--surface)]" data-testid="tool-calculator">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented<CalcMode>
          ariaLabel="Calculator mode"
          value={mode}
          onValueChange={setMode}
          options={[
            { value: 'standard', label: 'Std' },
            { value: 'scientific', label: 'Sci' },
            { value: 'programmer', label: 'Prog' },
          ]}
        />
        <Button size="sm" variant="ghost" onClick={() => setShowHist((v) => !v)} aria-label="Toggle history">
          <History className="w-3.5 h-3.5 mr-1" /> {items.length}
        </Button>
      </div>

      {/* Display */}
      <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-2.5 space-y-1.5">
        <Input
          aria-label="Calculator expression"
          value={expr}
          onChange={(e) => setExpr(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleEquals();
            }
          }}
          className="font-mono-code text-right text-sm"
        />
        <div className="flex items-center justify-between gap-2 min-h-[28px]">
          <span
            data-testid="calc-result"
            className={cn(
              'text-lg font-mono-code font-semibold tabular-nums truncate',
              evaluated.ok ? 'text-[var(--heading)]' : 'text-[var(--danger)] text-xs',
            )}
          >
            {evaluated.ok ? `= ${evaluated.formatted}` : evaluated.error}
          </span>
          <Button
            size="sm"
            variant="ghost"
            disabled={!evaluated.ok}
            onClick={() => {
              if (!evaluated.ok) return;
              void navigator.clipboard?.writeText(evaluated.formatted);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1200);
            }}
            aria-label="Copy result"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[var(--ok)]" /> : <Copy className="w-3.5 h-3.5" />}
          </Button>
        </div>
      </div>

      {mode === 'programmer' && (
        <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
          <div className="flex items-center justify-between gap-1 text-xs">
            <span className="text-[var(--text-muted)]">Bit width</span>
            <Segmented<string>
              ariaLabel="Bit width"
              value={String(bitWidth)}
              onValueChange={(v) => setBitWidth(Number(v) as BitWidth)}
              options={[
                { value: '8', label: '8' },
                { value: '16', label: '16' },
                { value: '32', label: '32' },
                { value: '64', label: '64' },
              ]}
            />
          </div>
          {progReps && (
            <div className="grid grid-cols-2 gap-1.5 text-xs font-mono-code">
              <div><span className="text-[var(--text-muted)]">HEX:</span> {progReps[16]}</div>
              <div><span className="text-[var(--text-muted)]">DEC:</span> {progReps[10]}</div>
              <div><span className="text-[var(--text-muted)]">OCT:</span> {progReps[8]}</div>
              <div className="col-span-2 truncate"><span className="text-[var(--text-muted)]">BIN:</span> {progReps[2]}</div>
            </div>
          )}
        </div>
      )}

      {mode === 'scientific' && (
        <div className="grid grid-cols-4 gap-1">
          {SCI_FUNCS.map((fn) => (
            <Button key={fn} size="sm" variant="secondary" onClick={() => appendToken(fn)} className="font-mono-code text-xs">
              {fn.replace('(', '')}
            </Button>
          ))}
        </div>
      )}

      {showHist ? (
        <div className="flex-1 min-h-[120px] rounded-[var(--radius-md)] border border-[var(--border)] p-2 space-y-1.5 overflow-y-auto">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Last 20 calculations</span>
            <Button size="sm" variant="ghost" onClick={() => void clear()}>Clear</Button>
          </div>
          {items.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Press = or Enter to save to history.</p>
          ) : (
            items.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => {
                  setExpr(h.input);
                  setShowHist(false);
                }}
                className="w-full text-left text-xs font-mono-code p-1.5 rounded-[var(--radius-sm)] hover:bg-[var(--surface-2)] cursor-pointer flex justify-between"
              >
                <span className="truncate text-[var(--text-muted)]">{h.input}</span>
                <span className="font-semibold text-[var(--heading)]">= {h.output}</span>
              </button>
            ))
          )}
        </div>
      ) : (
        <div className="grid grid-cols-4 gap-1.5 flex-1">
          <Button variant="ghost" onClick={() => setExpr('')} aria-label="Clear expression">C</Button>
          <Button variant="ghost" onClick={() => setExpr((e) => e.slice(0, -1))} aria-label="Backspace">
            <Delete className="w-4 h-4" />
          </Button>
          <Button variant="ghost" onClick={() => appendToken('%')}>%</Button>
          <Button variant="secondary" onClick={() => appendToken('+')}>+</Button>
          {STD_BUTTONS.map((btn) => (
            <Button
              key={btn}
              variant={/[+\-*/]/.test(btn) ? 'secondary' : 'ghost'}
              onClick={() => appendToken(btn)}
              className="font-mono-code text-sm"
            >
              {btn}
            </Button>
          ))}
          <Button variant="primary" onClick={handleEquals} data-testid="calc-equals-btn" className="col-span-4">
            =
          </Button>
        </div>
      )}
    </div>
  );
}
