/**
 * Card M3 — superficie tonal con jerarquía de elevación 3-tier.
 *
 * Variants:
 * - filled   → bg-surface-container (default)
 * - elevated → bg-surface-container-low + shadow-elevation-1
 * - outlined → bg-transparent + border outline
 */

import { forwardRef, type HTMLAttributes } from 'react';
import { cn } from './cn';

export type CardVariant = 'filled' | 'elevated' | 'outlined';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  interactive?: boolean;
}

const VARIANT_CLASSES: Record<CardVariant, string> = {
  filled: 'bg-surface-container text-on-surface',
  elevated:
    'bg-surface-container-low text-on-surface ' +
    'shadow-[var(--shadow-elevation-1)]',
  outlined:
    'bg-transparent text-on-surface border-2 border-outline-variant',
};

const PADDING_CLASSES: Record<NonNullable<CardProps['padding']>, string> = {
  none: 'p-0',
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-8',
};

export const Card = forwardRef<HTMLDivElement, CardProps>(function Card(
  {
    variant = 'filled',
    padding = 'md',
    interactive = false,
    className,
    children,
    ...rest
  },
  ref,
) {
  return (
    <div
      ref={ref}
      className={cn(
        'rounded-lg',
        VARIANT_CLASSES[variant],
        PADDING_CLASSES[padding],
        interactive &&
          'transition-[background,opacity,transform] duration-[var(--duration-short)] ' +
            'ease-[var(--ease-emphasized)] hover:opacity-95 active:scale-[0.99] ' +
            'cursor-pointer focus-visible:outline-none focus-visible:ring-4 ' +
            'focus-visible:ring-primary/30',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
});
