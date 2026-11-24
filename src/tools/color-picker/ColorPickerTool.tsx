import React from 'react';
import { BookmarkPlus, Copy, History, Pipette } from 'lucide-react';
import type { ToolProps } from '@/contract';
import { Badge, Button, Input, pushToast } from '@/ui/primitives';
import { useToolHistory } from '../shared/useToolHistory';
import {
  computeContrastRatio,
  evaluateWcagContrast,
  formatColorHistoryEntry,
  hexToRgb,
  normalizeHex,
  parseColorHistoryInput,
  rgbToHsl,
} from './logic';

interface EyeDropperCtor {
  new (): { open: () => Promise<{ sRGBHex: string }> };
}

export function ColorPickerTool(_props: ToolProps): React.ReactElement {
  const [fgInput, setFgInput] = React.useState('#1F2937');
  const [bgInput, setBgInput] = React.useState('#F7F4ED');
  const [eyedropNote, setEyedropNote] = React.useState<string | null>(null);
  const [showHist, setShowHist] = React.useState(false);
  const { items, record, clear } = useToolHistory('color-picker');

  const fgHex = normalizeHex(fgInput) ?? '#1F2937';
  const bgHex = normalizeHex(bgInput) ?? '#F7F4ED';
  const fgRgb = hexToRgb(fgHex)!;
  const fgHsl = rgbToHsl(fgRgb);
  const ratio = computeContrastRatio(fgHex, bgHex) ?? 1;
  const wcag = evaluateWcagContrast(ratio);

  const hasEyeDropper = typeof window !== 'undefined' && 'EyeDropper' in window;

  const savePairToHistory = (fg = fgHex, bg = bgHex) => {
    const pairRatio = computeContrastRatio(fg, bg) ?? 1;
    const formatted = formatColorHistoryEntry(fg, bg, pairRatio);
    void record(formatted.input, formatted.output);
  };

  const pickWithEyeDropper = async () => {
    if (!hasEyeDropper) {
      setEyedropNote('Screen Eyedropper API is unsupported in this browser — use the native swatch picker.');
      return;
    }
    try {
      const Ctor = (window as unknown as { EyeDropper: EyeDropperCtor }).EyeDropper;
      const picked = await new Ctor().open();
      const nextFg = picked.sRGBHex.toUpperCase();
      setFgInput(nextFg);
      setEyedropNote(null);
      savePairToHistory(nextFg, bgHex);
    } catch {
      // Cancelled
    }
  };

  const copyValue = (val: string) => {
    void navigator.clipboard?.writeText(val);
    savePairToHistory();
    pushToast({ title: `Copied ${val}`, tone: 'ok' });
  };

  const rgbStr = `rgb(${fgRgb.r}, ${fgRgb.g}, ${fgRgb.b})`;
  const hslStr = `hsl(${fgHsl.h}deg ${fgHsl.s}% ${fgHsl.l}%)`;

  return (
    <div className="h-full flex flex-col gap-3 p-3.5 overflow-y-auto bg-[var(--surface)]" data-testid="tool-color-picker">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--text-muted)]">Contrast &amp; Color Inspector</span>
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => savePairToHistory()}
            aria-label="Save color pair to history"
          >
            <BookmarkPlus className="w-3.5 h-3.5 mr-1" /> Save
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setShowHist((v) => !v)}
            aria-label="Toggle color history"
            aria-expanded={showHist}
          >
            <History className="w-3.5 h-3.5 mr-1" /> {items.length}
          </Button>
        </div>
      </div>

      {showHist ? (
        <div className="flex-1 min-h-[140px] rounded-[var(--radius-md)] border border-[var(--border)] p-2.5 space-y-1.5 overflow-y-auto" data-testid="color-history-panel">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Last 20 colors</span>
            <Button size="sm" variant="ghost" onClick={() => void clear()}>Clear</Button>
          </div>
          {items.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Copy a value or press Save to store color pairs.</p>
          ) : (
            items.map((h) => {
              const parsed = parseColorHistoryInput(h.input);
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => {
                    if (parsed) {
                      setFgInput(parsed.fg);
                      if (parsed.bg) setBgInput(parsed.bg);
                    }
                    setShowHist(false);
                  }}
                  className="w-full text-left text-xs font-mono-code p-1.5 rounded-[var(--radius-sm)] hover:bg-[var(--surface-2)] cursor-pointer flex items-center justify-between gap-2"
                >
                  <span className="flex items-center gap-2 truncate text-[var(--heading)]">
                    {parsed && (
                      <span
                        aria-hidden="true"
                        className="inline-block w-3.5 h-3.5 rounded-sm border border-[var(--border)] shrink-0"
                        style={{ backgroundColor: parsed.fg }}
                      />
                    )}
                    <span className="truncate">{h.input}</span>
                  </span>
                  <span className="shrink-0 text-[var(--text-muted)]">{h.output}</span>
                </button>
              );
            })
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-muted)] block">Foreground</label>
              <div className="flex items-center gap-2">
                <input type="color" aria-label="Foreground swatch" value={fgHex} onChange={(e) => setFgInput(e.target.value.toUpperCase())} className="h-9 w-10 rounded border border-[var(--border)] bg-transparent cursor-pointer" />
                <Input value={fgInput} onChange={(e) => setFgInput(e.target.value)} className="font-mono-code text-xs" />
                <Button size="sm" variant="secondary" onClick={() => void pickWithEyeDropper()} aria-label="Pick color from screen">
                  <Pipette className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-muted)] block">Background</label>
              <div className="flex items-center gap-2">
                <input type="color" aria-label="Background swatch" value={bgHex} onChange={(e) => setBgInput(e.target.value.toUpperCase())} className="h-9 w-10 rounded border border-[var(--border)] bg-transparent cursor-pointer" />
                <Input value={bgInput} onChange={(e) => setBgInput(e.target.value)} className="font-mono-code text-xs" />
              </div>
            </div>
          </div>

          {eyedropNote && <p className="text-xs text-[var(--warn)]">{eyedropNote}</p>}

          <div className="space-y-1.5 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-2.5 text-xs font-mono-code">
            {[
              ['HEX', fgHex],
              ['RGB', rgbStr],
              ['HSL', hslStr],
            ].map(([label, value]) => (
              <div key={label} className="flex items-center justify-between">
                <span><span className="text-[var(--text-muted)]">{label}:</span> {value}</span>
                <Button size="sm" variant="ghost" onClick={() => copyValue(value)} aria-label={`Copy ${label}`}>
                  <Copy className="w-3.5 h-3.5" />
                </Button>
              </div>
            ))}
          </div>

          <div className="rounded-[var(--radius-md)] border border-[var(--border)] p-3 space-y-2" style={{ backgroundColor: bgHex, color: fgHex }}>
            <div className="text-sm font-semibold">Sample Preview Text · Contrast {ratio.toFixed(2)}:1</div>
            <div className="text-xs">Small body text legibility check against chosen background.</div>
          </div>

          <div className="flex flex-wrap gap-1.5" data-testid="wcag-badges">
            <Badge tone={wcag.aaNormal ? 'ok' : 'danger'}>AA Normal {wcag.aaNormal ? 'PASS' : 'FAIL'}</Badge>
            <Badge tone={wcag.aaLarge ? 'ok' : 'danger'}>AA Large {wcag.aaLarge ? 'PASS' : 'FAIL'}</Badge>
            <Badge tone={wcag.aaaNormal ? 'ok' : 'warn'}>AAA Normal {wcag.aaaNormal ? 'PASS' : 'FAIL'}</Badge>
          </div>
        </>
      )}
    </div>
  );
}
