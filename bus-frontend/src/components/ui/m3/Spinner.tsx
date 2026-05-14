/**
 * Spinner M3 Expressive — morphing-polygon loader.
 *
 * Reemplaza spinner clásico circular por un blob orgánico que
 * cambia border-radius (M3 Expressive 35-shape morphing).
 *
 * Sizes: 32 / 48 / 64 px (sm / md / lg).
 *
 * Para reducción de motion → static dot pulsante.
 */

import { useKioskReducedMotion } from '@/src/shared/a11y/useKioskReducedMotion';
import { cn } from './cn';

export interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'morphing' | 'circular';
  className?: string;
  label?: string;
}

const SIZE_CLASSES = {
  sm: 'h-8 w-8',
  md: 'h-12 w-12',
  lg: 'h-16 w-16',
} as const;

export function Spinner({
  size = 'md',
  variant = 'morphing',
  className,
  label = 'Cargando…',
}: SpinnerProps) {
  const reduced = useKioskReducedMotion();

  if (reduced || variant === 'circular') {
    return (
      <div
        role="status"
        aria-label={label}
        className={cn(
          'inline-block rounded-full border-4 border-on-surface/[0.10]',
          'border-t-primary',
          !reduced && 'animate-spin',
          SIZE_CLASSES[size],
          className,
        )}
      />
    );
  }

  // M3 Expressive morphing-polygon.
  return (
    <div
      role="status"
      aria-label={label}
      className={cn(
        'inline-block bg-primary',
        'animate-[m3-loader-morph_2.4s_ease-in-out_infinite]',
        SIZE_CLASSES[size],
        className,
      )}
      style={{ borderRadius: '35% 65% 60% 40% / 50% 60% 40% 50%' }}
    />
  );
}
