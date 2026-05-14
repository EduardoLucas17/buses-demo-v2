/**
 * Button primitivo M3 Expressive.
 *
 * Variants:
 * - primary    → CTAs principales (bg-primary text-on-primary)
 * - secondary  → CTAs secundarios (bg-secondary text-on-secondary)
 * - tonal      → acción tonal (bg-secondary-container)
 * - outlined   → low-emphasis con borde
 * - text       → solo texto, sin bg
 * - tertiary-ai → reservado IA agentic (bg-tertiary-container)
 *
 * Heights:
 * - sm:  56px
 * - md:  64px (default kiosk-grade ≥M3 48dp + margen)
 * - lg:  80px (CTAs primarios kiosk)
 *
 * Touch min via CSS var `--touch-min-px` (BrandProvider runtime).
 *
 * Accesibilidad: focus-visible ring, role/aria handled por <button>.
 */

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from './cn';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'tonal'
  | 'outlined'
  | 'text'
  | 'tertiary-ai';

export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-on-primary hover:opacity-95 active:opacity-90 ' +
    'shadow-[var(--shadow-elevation-1)]',
  secondary:
    'bg-secondary text-on-secondary hover:opacity-95 active:opacity-90 ' +
    'shadow-[var(--shadow-elevation-1)]',
  tonal:
    'bg-secondary-container text-on-secondary-container ' +
    'hover:opacity-95 active:opacity-90',
  outlined:
    'bg-transparent text-on-surface border-2 border-outline ' +
    'hover:bg-on-surface/[0.04] active:bg-on-surface/[0.08]',
  text:
    'bg-transparent text-primary hover:bg-primary/10 active:bg-primary/15',
  'tertiary-ai':
    'bg-tertiary-container text-on-tertiary-container ' +
    'hover:opacity-95 active:opacity-90',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-14 min-h-14 px-5 text-label-medium',
  md: 'h-16 min-h-16 px-7 text-label-large',
  lg: 'h-20 min-h-20 px-9 text-title-medium',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    leftIcon,
    rightIcon,
    fullWidth = false,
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
        'inline-flex items-center justify-center gap-2 rounded-full',
        'font-medium select-none',
        'transition-[background,opacity,transform] duration-[var(--duration-short)]',
        'ease-[var(--ease-emphasized)]',
        'focus-visible:outline-none focus-visible:ring-4',
        'focus-visible:ring-primary/40 focus-visible:ring-offset-2',
        'disabled:pointer-events-none disabled:opacity-40',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth && 'w-full',
        className,
      )}
      {...rest}
    >
      {leftIcon && <span aria-hidden className="-ml-1 inline-flex shrink-0">{leftIcon}</span>}
      <span className="truncate">{children}</span>
      {rightIcon && <span aria-hidden className="-mr-1 inline-flex shrink-0">{rightIcon}</span>}
    </button>
  );
});
