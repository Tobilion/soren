import React from 'react';
import type { ResolvedWindowChromeStyle } from '@/contract';
import type { ChromeButtonId } from './chromeStyles';

export function ChromeSvgGlyph({
  kind,
  styleId,
  isFullscreen,
}: {
  kind: ChromeButtonId;
  styleId: ResolvedWindowChromeStyle;
  isFullscreen: boolean;
}): React.ReactElement {
  const stroke = styleId === 'mac' ? 2.1 : 1.35;
  if (kind === 'close') {
    return (
      <svg
        viewBox="0 0 12 12"
        className="w-3 h-3"
        fill="none"
        stroke="currentColor"
        strokeWidth={stroke}
        strokeLinecap="round"
        aria-hidden="true"
      >
        <path d="M2.5 2.5L9.5 9.5M9.5 2.5L2.5 9.5" />
      </svg>
    );
  }
  if (kind === 'minimize') {
    return (
      <svg
        viewBox="0 0 12 12"
        className="w-3 h-3"
        fill="none"
        stroke="currentColor"
        strokeWidth={stroke}
        strokeLinecap="round"
        aria-hidden="true"
      >
        <path d="M2.5 6H9.5" />
      </svg>
    );
  }
  if (isFullscreen) {
    return (
      <svg
        viewBox="0 0 12 12"
        className="w-3 h-3"
        fill="none"
        stroke="currentColor"
        strokeWidth={stroke}
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="2.2" y="4" width="5.8" height="5.8" rx="0.6" />
        <path d="M4.2 2.2H9.6V7.6" />
      </svg>
    );
  }
  if (styleId === 'mac') {
    return (
      <svg
        viewBox="0 0 12 12"
        className="w-2.5 h-2.5"
        fill="none"
        stroke="currentColor"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M3 9L9 3M6.2 3H9V5.8" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 12 12"
      className="w-3 h-3"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="2.3" y="2.3" width="7.4" height="7.4" rx="0.8" />
    </svg>
  );
}
