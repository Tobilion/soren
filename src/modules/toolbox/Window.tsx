import React from 'react';
import { ArrowLeft, ExternalLink, MoreVertical, Pin, PinOff, Star, Wrench } from 'lucide-react';
import type { ToolDefinition, WindowProps } from '@/contract';
import { getAllTools, getTool } from '@/core/registry';
import { eventBus } from '@/core/eventBus';
import { useMockControlsStore } from '@/services/mockControls/mockControls.store';
import { useDockStore } from '@/shell/Desk/dockStore';
import { AppIcon } from '@/ui/icons';
import { Badge, Button, EmptyState, ErrorState, Input, Menu, pushToast, Skeleton } from '@/ui/primitives';
import { useToolboxStore } from './toolboxStore';

export function ToolboxWindow(_props: WindowProps): React.ReactElement {
  const faultMode = useMockControlsStore((s) => s.toolboxFaultMode);
  const setFaultMode = useMockControlsStore((s) => s.setToolboxFaultMode);

  const hydrated = useToolboxStore((s) => s.hydrated);
  const favorites = useToolboxStore((s) => s.favorites);
  const recents = useToolboxStore((s) => s.recents);
  const activeToolId = useToolboxStore((s) => s.activeToolId);
  const searchQuery = useToolboxStore((s) => s.searchQuery);
  const hydrate = useToolboxStore((s) => s.hydrate);
  const setSearchQuery = useToolboxStore((s) => s.setSearchQuery);
  const openInlineTool = useToolboxStore((s) => s.openInlineTool);
  const toggleFavorite = useToolboxStore((s) => s.toggleFavorite);

  const entries = useDockStore((s) => s.entries);
  const pinTool = useDockStore((s) => s.pinTool);
  const unpinTool = useDockStore((s) => s.unpinTool);

  React.useEffect(() => {
    if (!hydrated) void hydrate();
  }, [hydrated, hydrate]);

  if (faultMode === 'loading') {
    return (
      <div className="p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
    );
  }

  if (faultMode === 'error') {
    return (
      <ErrorState
        title="Could not load Toolbox registry"
        message="Simulated fault mode prevented loading registered tools."
        onRetry={() => setFaultMode('normal')}
      />
    );
  }

  const allTools = faultMode === 'empty' ? [] : getAllTools();
  const activeTool = activeToolId ? getTool(activeToolId) : undefined;

  if (activeTool) {
    const ToolComponent = activeTool.Tool;
    return (
      <div className="h-full flex flex-col min-h-0 bg-[var(--surface)]" data-testid="toolbox-inline-runner">
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-[var(--border)]">
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={() => openInlineTool(null)}>
              <ArrowLeft className="w-3.5 h-3.5 mr-1" /> All Tools
            </Button>
            <span className="text-sm font-semibold text-[var(--heading)]">{activeTool.manifest.name}</span>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              eventBus.emit('tool.open', { toolId: activeTool.id, popOut: true });
              openInlineTool(null);
            }}
          >
            <ExternalLink className="w-3.5 h-3.5 mr-1" /> Pop out
          </Button>
        </div>
        <div className="flex-1 min-h-0">
          <ToolComponent toolId={activeTool.id} isPoppedOut={false} />
        </div>
      </div>
    );
  }

  const q = searchQuery.trim().toLowerCase();
  const filtered = allTools.filter((t) => {
    if (!q) return true;
    return `${t.manifest.name} ${t.manifest.description ?? ''} ${t.manifest.category ?? ''}`
      .toLowerCase()
      .includes(q);
  });

  const sorted = [...filtered].sort((a, b) => {
    const fa = favorites.includes(a.id) ? 0 : 1;
    const fb = favorites.includes(b.id) ? 0 : 1;
    if (fa !== fb) return fa - fb;
    return a.manifest.name.localeCompare(b.manifest.name);
  });

  const renderCard = (tool: ToolDefinition) => {
    const isFav = favorites.includes(tool.id);
    const isPinned = entries.some((e) => e.kind === 'tool' && e.id === tool.id);
    const isRecent = recents.includes(tool.id);

    return (
      <div
        key={tool.id}
        data-tool-card={tool.id}
        className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-2)] p-3 flex flex-col justify-between gap-2.5 hover:border-[var(--accent)] transition-colors"
      >
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => openInlineTool(tool.id)}
            className="flex items-start gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
          >
            <div className="w-9 h-9 rounded-[var(--radius-md)] bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
              <AppIcon id={tool.manifest.icon} className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[var(--heading)] truncate">{tool.manifest.name}</div>
              <div className="text-xs text-[var(--text-muted)] line-clamp-2">{tool.manifest.description ?? 'Utility tool'}</div>
            </div>
          </button>

          <Menu
            trigger={
              <button
                type="button"
                aria-label={`${tool.manifest.name} options`}
                className="h-8 w-8 inline-flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:bg-[var(--surface)] cursor-pointer shrink-0"
              >
                <MoreVertical className="w-3.5 h-3.5" />
              </button>
            }
            items={[
              { id: 'open', label: 'Open inline', onSelect: () => openInlineTool(tool.id) },
              { id: 'popout', label: 'Pop out window', onSelect: () => eventBus.emit('tool.open', { toolId: tool.id, popOut: true }) },
              {
                id: 'pin',
                label: isPinned ? 'Unpin from dock' : 'Pin to dock',
                onSelect: () => {
                  if (isPinned) {
                    unpinTool(tool.id);
                    pushToast({ title: `Unpinned ${tool.manifest.name}`, tone: 'info' });
                  } else {
                    pinTool(tool.id);
                    pushToast({ title: `Pinned ${tool.manifest.name} to dock`, tone: 'ok' });
                  }
                },
              },
              {
                id: 'fav',
                label: isFav ? 'Remove favorite' : 'Favorite tool',
                onSelect: () => toggleFavorite(tool.id),
              },
            ]}
          />
        </div>

        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border)]">
          <div className="flex items-center gap-1">
            {tool.manifest.category && <Badge tone="neutral">{tool.manifest.category}</Badge>}
            {isRecent && <Badge tone="accent">Recent</Badge>}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label={isFav ? `Unfavorite ${tool.manifest.name}` : `Favorite ${tool.manifest.name}`}
              onClick={() => toggleFavorite(tool.id)}
              className="h-7 w-7 inline-flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--warn)] cursor-pointer"
            >
              <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-current text-[var(--warn)]' : ''}`} />
            </button>
            {tool.manifest.pinnable !== false && (
              <button
                type="button"
                aria-label={isPinned ? `Unpin ${tool.manifest.name}` : `Pin ${tool.manifest.name} to dock`}
                onClick={() => (isPinned ? unpinTool(tool.id) : pinTool(tool.id))}
                className="h-7 w-7 inline-flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer"
              >
                {isPinned ? <PinOff className="w-3.5 h-3.5 text-[var(--accent)]" /> : <Pin className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="h-full flex flex-col gap-3 p-4 overflow-hidden bg-[var(--surface)]" data-testid="toolbox-window">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wrench className="w-4 h-4 text-[var(--accent)]" />
          <h2 className="font-serif-display text-base font-semibold text-[var(--heading)]">Toolbox</h2>
        </div>
        <div className="w-60 max-w-full">
          <Input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search utilities..." aria-label="Search tools" />
        </div>
      </div>

      {sorted.length === 0 ? (
        <EmptyState
          title="No tools match"
          description={allTools.length === 0 ? 'Toolbox registry is empty.' : 'Clear search query to see all utilities.'}
          actionLabel={searchQuery ? 'Clear Search' : undefined}
          onAction={searchQuery ? () => setSearchQuery('') : undefined}
        />
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 content-start">
          {sorted.map(renderCard)}
        </div>
      )}
    </div>
  );
}
