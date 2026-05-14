/**
 * Skeleton loaders M3.
 *
 * Variants:
 * - text       → línea de texto rectangular (3 alturas: sm/md/lg)
 * - card       → tarjeta rectangular grande
 * - list-row   → fila lista con avatar redondo + 2 lines text
 * - seat-map   → grid 4×6 de squares (placeholder mapa asientos)
 *
 * Animación shimmer respeta `useKioskReducedMotion`.
 */

import type { HTMLAttributes } from 'react';
import { useKioskReducedMotion } from '@/src/shared/a11y/useKioskReducedMotion';
import { cn } from './cn';

interface SkeletonProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'text' | 'card' | 'list-row' | 'seat-map';
  textSize?: 'sm' | 'md' | 'lg';
  rows?: number;
}

function Bone({
  className,
  reduced,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { reduced: boolean }) {
  return (
    <div
      aria-hidden
      className={cn(
        'rounded-md bg-surface-container-high',
        !reduced &&
          'relative overflow-hidden ' +
            'before:absolute before:inset-0 before:-translate-x-full ' +
            'before:bg-gradient-to-r before:from-transparent before:via-on-surface/[0.06] before:to-transparent ' +
            'before:animate-[shimmer_1.6s_ease-in-out_infinite]',
        className,
      )}
      {...rest}
    />
  );
}

export function Skeleton({
  variant = 'text',
  textSize = 'md',
  rows = 3,
  className,
  ...rest
}: SkeletonProps) {
  const reduced = useKioskReducedMotion();

  if (variant === 'card') {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label="Cargando…"
        className={cn('w-full', className)}
        {...rest}
      >
        <Bone reduced={reduced} className="h-48 w-full" />
      </div>
    );
  }

  if (variant === 'list-row') {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label="Cargando lista…"
        className={cn('flex w-full flex-col gap-3', className)}
        {...rest}
      >
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="flex items-center gap-4 rounded-lg bg-surface-container-low p-4"
          >
            <Bone reduced={reduced} className="h-14 w-14 rounded-full" />
            <div className="flex-1 space-y-2">
              <Bone reduced={reduced} className="h-4 w-3/4" />
              <Bone reduced={reduced} className="h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'seat-map') {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label="Cargando mapa de asientos…"
        className={cn('grid grid-cols-4 gap-3', className)}
        {...rest}
      >
        {Array.from({ length: 24 }).map((_, i) => (
          <Bone reduced={reduced} key={i} className="aspect-square w-full" />
        ))}
      </div>
    );
  }

  // text
  const sizeClass =
    textSize === 'sm' ? 'h-3' : textSize === 'lg' ? 'h-5' : 'h-4';
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Cargando…"
      className={cn('flex w-full flex-col gap-2', className)}
      {...rest}
    >
      {Array.from({ length: rows }).map((_, i) => (
        <Bone
          key={i}
          reduced={reduced}
          className={cn(sizeClass, i === rows - 1 ? 'w-2/3' : 'w-full')}
        />
      ))}
    </div>
  );
}
