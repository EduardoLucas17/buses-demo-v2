/**
 * Chip M3 — small interactive elements para filters / suggestions.
 *
 * Variants:
 * - assist     → bg-surface-container-low + outline (informativo)
 * - filter     → toggle on/off, selected = bg-secondary-container
 * - input      → eliminable (con X), bg-surface-container
 * - suggestion → bg-tertiary-container
 *
 * Touch height = 48px (dentro M3 mín). Para grupos de chips
 * usar gap ≥12px (var(--touch-gap-px)).
 */

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from './cn';

export type ChipVariant = 'assist' | 'filter' | 'input' | 'suggestion';

interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ChipVariant;
  selected?: boolean;
  leftIcon?: ReactNode;
  onRemove?: () => void;
}

const VARIANT_CLASSES_UNSELECTED: Record<ChipVariant, string> = {
  assist:
    'bg-surface-container-low text-on-surface border-2 border-outline-variant',
  filter:
    'bg-surface-container text-on-surface border-2 border-outline-variant',
  input:
    'bg-surface-container text-on-surface border-2 border-outline-variant',
  suggestion:
    'bg-tertiary-container text-on-tertiary-container border-2 border-transparent',
};

const VARIANT_CLASSES_SELECTED: Record<ChipVariant, string> = {
  assist:
    'bg-primary-container text-on-primary-container border-2 border-primary',
  filter:
    'bg-secondary-container text-on-secondary-container border-2 border-secondary',
  input:
    'bg-secondary-container text-on-secondary-container border-2 border-secondary',
  suggestion:
    'bg-tertiary text-on-tertiary border-2 border-tertiary',
};

export const Chip = forwardRef<HTMLButtonElement, ChipProps>(function Chip(
  {
    variant = 'filter',
    selected = false,
    leftIcon,
    onRemove,
    className,
    children,
    type = 'button',
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-pressed={variant === 'filter' ? selected : undefined}
      className={cn(
        'inline-flex items-center gap-2 rounded-full',
        'h-12 min-h-12 px-4 text-label-medium font-medium select-none',
        'transition-[background,opacity,border-color,transform] duration-[var(--duration-short)]',
        'ease-[var(--ease-emphasized)]',
        'focus-visible:outline-none focus-visible:ring-4',
        'focus-visible:ring-primary/40 focus-visible:ring-offset-2',
        selected
          ? VARIANT_CLASSES_SELECTED[variant]
          : VARIANT_CLASSES_UNSELECTED[variant],
        className,
      )}
      {...rest}
    >
      {leftIcon && (
        <span aria-hidden className="-ml-1 inline-flex shrink-0">
          {leftIcon}
        </span>
      )}
      <span className="truncate">{children}</span>
      {onRemove && (
        <span
          role="button"
          aria-label="Eliminar"
          tabIndex={-1}
          onClick={e => {
            e.stopPropagation();
            onRemove();
          }}
          className="ml-1 inline-flex h-6 w-6 items-center justify-center rounded-full hover:bg-on-surface/[0.08]"
        >
          ×
        </span>
      )}
    </button>
  );
});
