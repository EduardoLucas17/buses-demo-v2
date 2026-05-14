/**
 * IconButton M3 — botón circular sin texto, solo icono.
 *
 * Variants:
 * - filled     → bg-primary
 * - tonal      → bg-secondary-container
 * - outlined   → border outlined
 * - text       → transparente
 *
 * Sizes (kiosk-grade): 56 / 64 px square. Cumple M3 ≥48dp.
 */

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from './cn';

export type IconButtonVariant = 'filled' | 'tonal' | 'outlined' | 'text';
export type IconButtonSize = 'sm' | 'md';

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  /** Texto accesible (obligatorio para a11y). */
  'aria-label': string;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<IconButtonVariant, string> = {
  filled: 'bg-primary text-on-primary hover:opacity-95 active:opacity-90',
  tonal:
    'bg-secondary-container text-on-secondary-container ' +
    'hover:opacity-95 active:opacity-90',
  outlined:
    'bg-transparent text-on-surface border-2 border-outline ' +
    'hover:bg-on-surface/[0.04] active:bg-on-surface/[0.08]',
  text: 'bg-transparent text-on-surface hover:bg-on-surface/[0.06]',
};

const SIZE_CLASSES: Record<IconButtonSize, string> = {
  sm: 'h-14 w-14 min-h-14 min-w-14',
  md: 'h-16 w-16 min-h-16 min-w-16',
};

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton(
    {
      variant = 'tonal',
      size = 'md',
      className,
      children,
      disabled,
      type = 'button',
      ...rest
    },
    ref,
  ) {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled}
        className={cn(
          'inline-flex items-center justify-center rounded-full',
          'select-none',
          'transition-[background,opacity,transform] duration-[var(--duration-short)]',
          'ease-[var(--ease-emphasized)]',
          'focus-visible:outline-none focus-visible:ring-4',
          'focus-visible:ring-primary/40 focus-visible:ring-offset-2',
          'disabled:pointer-events-none disabled:opacity-40',
          VARIANT_CLASSES[variant],
          SIZE_CLASSES[size],
          className,
        )}
        {...rest}
      >
        {children}
      </button>
    );
  },
);
