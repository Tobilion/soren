import React from 'react';
import type { IconId, ResolvedWindowChromeStyle } from '@/contract';
import { cn } from '@/lib/utils';
import { AppIcon } from '@/ui/icons';
import {
  ChromeCaptionButtons,
  ChromeExtraActions,
  type WindowSnapActions,
} from './ChromeCaptionButtons';
import { CHROME_STYLES } from './chromeStyles';

export interface WindowChromeProps {
  styleId: ResolvedWindowChromeStyle;
  title: string;
  icon: IconId;
  isFocused: boolean;
  isFullscreen: boolean;
  isTerminal?: boolean;
  windowWidth?: number;
  preview?: boolean;
  snapActions?: WindowSnapActions;
  onDragStart?: (e: React.PointerEvent<HTMLDivElement>) => void;
  onDoubleClickTitleBar?: () => void;
  onClose?: () => void;
  onMinimize?: () => void;
  onToggleMaximize?: () => void;
}

const noop = () => {};

export function WindowChrome({
  styleId,
  title,
  icon,
  isFocused,
  isFullscreen,
  isTerminal = false,
  windowWidth = 640,
  preview = false,
  snapActions,
  onDragStart,
  onDoubleClickTitleBar,
  onClose = noop,
  onMinimize = noop,
  onToggleMaximize = noop,
}: WindowChromeProps): React.ReactElement {
  const spec = CHROME_STYLES[styleId];
  const collapsedActions = windowWidth < 320;
  const controlsFirst = spec.controlsSide === 'left';

  const titleColorCls = isTerminal
    ? isFocused
      ? 'text-[var(--terminal-text)]'
      : 'text-[var(--terminal-muted)]'
    : isFocused
      ? 'text-[var(--text)]'
      : 'text-[var(--text-muted)]';

  const controlsEl = (
    <ChromeCaptionButtons
      spec={spec}
      title={title}
      isFullscreen={isFullscreen}
      isFocused={isFocused}
      isTerminal={isTerminal}
      preview={preview}
      onClose={onClose}
      onMinimize={onMinimize}
      onToggleMaximize={onToggleMaximize}
    />
  );

  const extraEl = !preview && snapActions && (
    <ChromeExtraActions
      title={title}
      isTerminal={isTerminal}
      collapsed={collapsedActions}
      snapActions={snapActions}
    />
  );

  const titleBlock = (
    <div
      className={cn(
        'flex items-center gap-1.5 min-w-0 flex-1',
        spec.titleAlign === 'center' ? 'justify-center px-2' : 'justify-start pr-2',
      )}
    >
      {spec.showAppIcon && (
        <AppIcon
          id={icon}
          className={cn(
            'w-4 h-4 shrink-0',
            isTerminal ? 'text-[var(--terminal-muted)]' : 'text-[var(--text-muted)]',
          )}
        />
      )}
      <span data-chrome-title="true" className={cn('text-xs font-medium truncate', titleColorCls)}>
        {title}
      </span>
    </div>
  );

  return (
    <div
      data-window-chrome={spec.id}
      onPointerDown={onDragStart}
      onDoubleClick={(e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        onDoubleClickTitleBar?.();
      }}
      style={{ height: `${spec.titleBarHeightPx}px` }}
      className={cn(
        'flex items-center justify-between px-2.5 shrink-0 select-none border-b',
        !preview && 'cursor-grab active:cursor-grabbing',
        isTerminal ? 'border-[var(--terminal-border)]' : 'border-[var(--border)]',
      )}
    >
      {controlsFirst ? (
        <>
          {controlsEl}
          {titleBlock}
          {extraEl ?? <span className="w-8 shrink-0" aria-hidden="true" />}
        </>
      ) : (
        <>
          {titleBlock}
          <div className="flex items-center gap-1.5 shrink-0">
            {extraEl}
            {spec.hasDividerBeforeControls && extraEl && (
              <span
                aria-hidden="true"
                className={cn(
                  'w-px h-4 shrink-0',
                  isTerminal ? 'bg-[var(--terminal-border)]' : 'bg-[var(--border)]',
                )}
              />
            )}
            {controlsEl}
          </div>
        </>
      )}
    </div>
  );
}
