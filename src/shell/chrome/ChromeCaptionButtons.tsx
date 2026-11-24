import React from 'react';
import { Columns2, MoreHorizontal, PanelLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Menu, Tooltip } from '@/ui/primitives';
import type { ChromeButtonId, ChromeStyleSpec } from './chromeStyles';
import { ChromeSvgGlyph } from './ChromeSvgGlyph';

export interface WindowSnapActions {
  isFullscreen: boolean;
  isCompact: boolean;
  hasWidget: boolean;
  fullscreenShortcut?: string;
  onToggleCompact: () => void;
  onSnap: (
    target:
      | 'snapped-left'
      | 'snapped-right'
      | 'snapped-left-third'
      | 'snapped-center-third'
      | 'snapped-right-third'
      | 'fullscreen',
  ) => void;
}

export function ChromeCaptionButtons({
  spec,
  title,
  isFullscreen,
  isFocused,
  isTerminal,
  preview = false,
  onClose,
  onMinimize,
  onToggleMaximize,
}: {
  spec: ChromeStyleSpec;
  title: string;
  isFullscreen: boolean;
  isFocused: boolean;
  isTerminal: boolean;
  preview?: boolean;
  onClose: () => void;
  onMinimize: () => void;
  onToggleMaximize: () => void;
}): React.ReactElement {
  const [hoveredGroup, setHoveredGroup] = React.useState(false);

  const getLabel = (btn: ChromeButtonId) => {
    if (btn === 'close') return { short: 'Close', aria: `Close window (${title})` };
    if (btn === 'minimize') return { short: 'Minimize', aria: `Minimize window (${title})` };
    return isFullscreen
      ? { short: 'Restore', aria: `Restore window (${title})` }
      : { short: spec.id === 'mac' ? 'Zoom' : 'Maximize', aria: `Maximize window (${title})` };
  };

  const handleClick = (btn: ChromeButtonId) => {
    if (btn === 'close') onClose();
    else if (btn === 'minimize') onMinimize();
    else onToggleMaximize();
  };

  return (
    <div
      data-chrome-controls={spec.id}
      className={cn(
        'flex items-center shrink-0',
        spec.id === 'mac' ? 'gap-0.5' : spec.id === 'windows' ? 'gap-0 -mr-2.5' : 'gap-0.5',
        !isFocused && 'opacity-70 hover:opacity-100',
      )}
      onMouseEnter={() => setHoveredGroup(true)}
      onMouseLeave={() => setHoveredGroup(false)}
    >
      {spec.buttonOrder.map((btn) => {
        const meta = getLabel(btn);

        if (spec.id === 'mac') {
          const dotBg =
            btn === 'close'
              ? 'bg-[var(--chrome-close)]'
              : btn === 'minimize'
                ? 'bg-[var(--chrome-min)]'
                : 'bg-[var(--chrome-zoom)]';

          const visual = (
            <span
              className={cn(
                'soren-chrome-dot flex items-center justify-center w-3.5 h-3.5 rounded-full',
                dotBg,
                'text-[var(--chrome-fg)] transition-transform duration-[var(--dur-fast)] group-hover:scale-110',
              )}
            >
              <span
                className={cn(
                  'inline-flex items-center justify-center transition-opacity duration-[var(--dur-fast)]',
                  hoveredGroup ? 'opacity-95' : 'opacity-0 group-focus-visible:opacity-95',
                )}
              >
                <ChromeSvgGlyph kind={btn} styleId={spec.id} isFullscreen={isFullscreen} />
              </span>
            </span>
          );

          if (preview) {
            return (
              <span
                key={btn}
                className="inline-flex items-center justify-center w-5 h-5"
                aria-hidden="true"
              >
                {visual}
              </span>
            );
          }

          return (
            <Tooltip key={btn} content={meta.short} side="bottom">
              <button
                type="button"
                data-hit-target="win-control"
                data-chrome-action={btn}
                aria-label={meta.aria}
                onClick={() => handleClick(btn)}
                className="soren-chrome-btn group relative inline-flex items-center justify-center w-8 h-8 -my-1 cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-[var(--focus)]"
              >
                {visual}
              </button>
            </Tooltip>
          );
        }

        if (spec.id === 'windows') {
          const hoverCls =
            btn === 'close'
              ? 'soren-chrome-btn--close-hover'
              : isTerminal
                ? 'soren-chrome-btn--terminal-hover'
                : 'soren-chrome-btn--hover';
          const textCls = isTerminal ? 'text-[var(--terminal-text)]' : 'text-[var(--text)]';

          if (preview) {
            return (
              <span
                key={btn}
                aria-hidden="true"
                className={cn('inline-flex items-center justify-center w-7 h-5', textCls)}
              >
                <ChromeSvgGlyph kind={btn} styleId={spec.id} isFullscreen={isFullscreen} />
              </span>
            );
          }

          return (
            <Tooltip key={btn} content={meta.short} side="bottom">
              <button
                type="button"
                data-hit-target="win-control"
                data-chrome-action={btn}
                aria-label={meta.aria}
                onClick={() => handleClick(btn)}
                className={cn(
                  'soren-chrome-btn inline-flex items-center justify-center min-w-[46px] h-8 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--focus)]',
                  textCls,
                  hoverCls,
                )}
              >
                <ChromeSvgGlyph kind={btn} styleId={spec.id} isFullscreen={isFullscreen} />
              </button>
            </Tooltip>
          );
        }

        // minimal
        const innerBox = (
          <span
            className={cn(
              'inline-flex items-center justify-center w-7 h-7 rounded-[var(--radius-sm)] border border-transparent',
              isTerminal ? 'text-[var(--terminal-text)]' : 'text-[var(--text)]',
              btn === 'close'
                ? 'group-hover:bg-[var(--chrome-close-hover)] group-hover:text-[var(--chrome-close-hover-fg)]'
                : isTerminal
                  ? 'group-hover:bg-[var(--chrome-terminal-hover)] group-hover:border-[var(--terminal-border)]'
                  : 'group-hover:bg-[var(--chrome-hover)] group-hover:border-[var(--border)]',
            )}
          >
            <ChromeSvgGlyph kind={btn} styleId={spec.id} isFullscreen={isFullscreen} />
          </span>
        );

        if (preview) {
          return (
            <span
              key={btn}
              aria-hidden="true"
              className="inline-flex items-center justify-center w-6 h-6"
            >
              {innerBox}
            </span>
          );
        }

        return (
          <Tooltip key={btn} content={meta.short} side="bottom">
            <button
              type="button"
              data-hit-target="win-control"
              data-chrome-action={btn}
              aria-label={meta.aria}
              onClick={() => handleClick(btn)}
              className="soren-chrome-btn group inline-flex items-center justify-center w-8 h-8 cursor-pointer rounded-[var(--radius-sm)] focus-visible:outline-2 focus-visible:outline-[var(--focus)]"
            >
              {innerBox}
            </button>
          </Tooltip>
        );
      })}
    </div>
  );
}

export function ChromeExtraActions({
  title,
  isTerminal,
  collapsed,
  snapActions,
}: {
  title: string;
  isTerminal: boolean;
  collapsed: boolean;
  snapActions: WindowSnapActions;
}): React.ReactElement {
  const { isFullscreen, isCompact, hasWidget, fullscreenShortcut, onToggleCompact, onSnap } =
    snapActions;

  const snapItems = [
    ...(hasWidget && collapsed
      ? [
          {
            id: 'compact',
            label: isCompact ? 'Expand Window' : 'Compact Widget',
            onSelect: onToggleCompact,
          },
        ]
      : []),
    { id: 'left', label: 'Snap Left Half', onSelect: () => onSnap('snapped-left') },
    { id: 'right', label: 'Snap Right Half', onSelect: () => onSnap('snapped-right') },
    { id: 't1', label: 'Left Third', onSelect: () => onSnap('snapped-left-third') },
    { id: 't2', label: 'Center Third', onSelect: () => onSnap('snapped-center-third') },
    { id: 't3', label: 'Right Third', onSelect: () => onSnap('snapped-right-third') },
    {
      id: 'fs',
      label: isFullscreen ? 'Restore Window' : 'Fullscreen',
      shortcut: fullscreenShortcut,
      onSelect: () => onSnap('fullscreen'),
    },
  ];

  const btnCls = cn(
    'soren-chrome-btn inline-flex items-center justify-center w-8 h-8 rounded-[var(--radius-sm)] cursor-pointer',
    isTerminal
      ? 'text-[var(--terminal-muted)] soren-chrome-btn--terminal-hover'
      : 'text-[var(--text-muted)] soren-chrome-btn--hover',
  );

  if (collapsed) {
    return (
      <div className="flex items-center shrink-0">
        <Menu
          trigger={
            <button
              type="button"
              data-hit-target="win-action"
              data-chrome-overflow="true"
              aria-label={`More window actions for ${title}`}
              className={btnCls}
            >
              <MoreHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          }
          items={snapItems}
        />
      </div>
    );
  }

  return (
    <div className="flex items-center gap-0.5 shrink-0">
      {hasWidget && (
        <Tooltip content={isCompact ? 'Expand' : 'Compact widget'} side="bottom">
          <button
            type="button"
            data-hit-target="win-action"
            aria-label={isCompact ? `Expand ${title}` : `Compact ${title}`}
            onClick={onToggleCompact}
            className={btnCls}
          >
            <PanelLeft className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </Tooltip>
      )}
      <Menu
        trigger={
          <button
            type="button"
            data-hit-target="win-action"
            aria-label={`Snap options for ${title}`}
            className={btnCls}
          >
            <Columns2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        }
        items={snapItems}
      />
    </div>
  );
}
