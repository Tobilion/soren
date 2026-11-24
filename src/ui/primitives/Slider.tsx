import React from 'react';
import * as RadixSlider from '@radix-ui/react-slider';
import { cn } from '@/lib/utils';

export interface SliderProps {
  value: number;
  onValueChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  ariaLabel: string;
  className?: string;
}

export function Slider({
  value,
  onValueChange,
  min,
  max,
  step = 1,
  ariaLabel,
  className,
}: SliderProps): React.ReactElement {
  return (
    <RadixSlider.Root
      value={[value]}
      onValueChange={(vals) => {
        const next = vals[0];
        if (typeof next === 'number') {
          onValueChange(next);
        }
      }}
      min={min}
      max={max}
      step={step}
      aria-label={ariaLabel}
      className={cn(
        'relative flex items-center select-none touch-none w-full h-8 cursor-pointer',
        className,
      )}
    >
      <RadixSlider.Track className="bg-[var(--surface-2)] border border-[var(--border)] relative grow rounded-full h-2">
        <RadixSlider.Range className="absolute bg-[var(--accent)] rounded-full h-full" />
      </RadixSlider.Track>
      <RadixSlider.Thumb
        aria-label={ariaLabel}
        className="block w-4 h-4 rounded-full bg-[var(--surface)] border-2 border-[var(--accent)] shadow-[var(--shadow-sm)] transition-transform duration-[var(--dur-fast)] hover:scale-110 focus:outline-none"
      />
    </RadixSlider.Root>
  );
}
