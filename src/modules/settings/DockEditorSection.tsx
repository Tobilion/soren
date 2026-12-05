import React from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, RotateCcw, Trash2 } from 'lucide-react';
import type { DockVisibility } from '@/contract';
import { getApp, getTool } from '@/core/registry';
import { entryKey, useDockStore } from '@/shell/Desk/dockStore';
import { Badge, Button, pushToast, Segmented } from '@/ui/primitives';

export function DockEditorSection(): React.ReactElement {
  const entries = useDockStore((s) => s.entries);
  const visibility = useDockStore((s) => s.visibility);
  const setVisibility = useDockStore((s) => s.setVisibility);
  const reorderEntry = useDockStore((s) => s.reorderEntry);
  const toggleHidden = useDockStore((s) => s.toggleHidden);
  const unpinTool = useDockStore((s) => s.unpinTool);
  const resetDock = useDockStore((s) => s.resetDock);

  const [dragIdx, setDragIdx] = React.useState<number | null>(null);

  return (
    <section
      data-testid="settings-dock-editor"
      className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)]/60 p-4"
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h3 className="text-sm font-semibold text-[var(--text)]">Dock Order &amp; Pinned Tools</h3>
          <p className="text-xs text-[var(--text-muted)]">
            Home stays first. Up to 9 items show on the dock; extras move to the overflow menu.
          </p>
        </div>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            resetDock();
            pushToast({ title: 'Dock reset to defaults', tone: 'ok' });
          }}
        >
          <RotateCcw className="w-3.5 h-3.5 mr-1" /> Reset Dock
        </Button>
      </div>

      <div
        data-testid="settings-dock-visibility"
        className="flex items-center justify-between gap-3 flex-wrap rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
      >
        <div className="min-w-0">
          <span className="text-xs font-medium text-[var(--text)]">Visibility</span>
          <p className="text-xs text-[var(--text-muted)]">
            Auto-hide reveals the Dock when you move the pointer to the bottom edge or focus it
            with the keyboard.
          </p>
        </div>
        <Segmented<DockVisibility>
          ariaLabel="Dock visibility"
          value={visibility}
          onValueChange={setVisibility}
          options={[
            { value: 'always', label: 'Always show' },
            { value: 'auto-hide', label: 'Auto-hide' },
            { value: 'hidden', label: 'Hidden' },
          ]}
        />
      </div>

      <div className="space-y-1.5">
        {entries.map((entry, idx) => {
          const meta =
            entry.kind === 'app'
              ? getApp(entry.id)?.manifest.name
              : getTool(entry.id)?.manifest.name;
          return (
            <div
              key={entryKey(entry)}
              draggable
              onDragStart={() => setDragIdx(idx)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragIdx !== null && dragIdx !== idx) {
                  reorderEntry(dragIdx, idx);
                }
                setDragIdx(null);
              }}
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)]"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Badge tone={entry.kind === 'tool' ? 'accent' : 'neutral'}>
                  {entry.kind === 'tool' ? 'Tool' : 'App'}
                </Badge>
                <span className="text-sm font-medium text-[var(--text)] truncate">
                  {meta ?? entry.id}
                </span>
                {entry.hidden && <Badge tone="warn">Hidden</Badge>}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Move ${meta ?? entry.id} left`}
                  disabled={idx === 0}
                  onClick={() => reorderEntry(idx, idx - 1)}
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Move ${meta ?? entry.id} right`}
                  disabled={idx === entries.length - 1}
                  onClick={() => reorderEntry(idx, idx + 1)}
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={entry.hidden ? `Show ${meta ?? entry.id}` : `Hide ${meta ?? entry.id}`}
                  onClick={() => toggleHidden(entry.kind, entry.id)}
                >
                  {entry.hidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </Button>
                {entry.kind === 'tool' && (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Unpin ${meta ?? entry.id}`}
                    onClick={() => unpinTool(entry.id)}
                  >
                    <Trash2 className="w-3.5 h-3.5 text-[var(--danger)]" />
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
