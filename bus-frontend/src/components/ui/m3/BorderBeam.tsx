/**
 * BorderBeam — borde brillante animado tipo Apple Intelligence /
 * Magic UI. Se aplica a cualquier container para señalar que la IA
 * está actuando sobre él.
 *
 * Implementación: `@property --angle` + conic-gradient + Framer
 * Motion. GPU-cheap. Wrap `useKioskReducedMotion()` — fallback
 * `ring-4 ring-tertiary` static.
 *
 * Color por defecto: tertiary del brand (M3 AI accent role).
 *
 * Uso:
 * ```tsx
 * <div className="relative">
 *   <Input ... />
 *   {aiActive && <BorderBeam />}
 * </div>
 * ```
 */

import { motion } from 'motion/react';
import { useKioskReducedMotion } from '@/src/shared/a11y/useKioskReducedMotion';
import { cn } from './cn';

export interface BorderBeamProps {
  /** Tamaño del beam en px (largo del segmento brillante). */
  size?: number;
  /** Duración del giro completo en segundos. */
  duration?: number;
  /** Grosor del border en px (kiosk default 4 — más legible). */
  borderWidth?: number;
  /** Color inicio del gradient. Default tertiary-container. */
  colorFrom?: string;
  /** Color final del gradient. Default tertiary. */
  colorTo?: string;
  /** Delay antes de empezar (s). */
  delay?: number;
  /** Border radius del container target. Default `var(--radius-lg)`. */
  borderRadius?: string;
  className?: string;
}

export function BorderBeam({
  size = 200,
  duration = 4,
  borderWidth = 4,
  colorFrom = 'var(--color-tertiary-container)',
  colorTo = 'var(--color-tertiary)',
  delay = 0,
  borderRadius = 'var(--radius-lg)',
  className,
}: BorderBeamProps) {
  const reduced = useKioskReducedMotion();

  if (reduced) {
    // Fallback static: ring tertiary.
    return (
      <div
        aria-hidden
        className={cn(
          'pointer-events-none absolute inset-0 rounded-[inherit]',
          className,
        )}
        style={{
          borderRadius,
          boxShadow: `inset 0 0 0 ${borderWidth}px ${colorTo}`,
        }}
      />
    );
  }

  return (
    <motion.div
      aria-hidden
      className={cn(
        'pointer-events-none absolute inset-0 rounded-[inherit] overflow-hidden',
        className,
      )}
      style={{
        borderRadius,
        // CSS mask: solo deja ver el borde, no el centro.
        WebkitMask:
          `linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)`,
        WebkitMaskComposite: 'xor' as const,
        maskComposite: 'exclude',
        padding: borderWidth,
      }}
    >
      <motion.div
        className="absolute inset-0"
        style={{
          background: `conic-gradient(from 0deg at 50% 50%, transparent 0deg, ${colorFrom} 30deg, ${colorTo} 60deg, ${colorFrom} 90deg, transparent 120deg, transparent 360deg)`,
          filter: 'blur(0px)',
          opacity: 0.7,
        }}
        animate={{ rotate: 360 }}
        transition={{
          duration,
          repeat: Infinity,
          ease: 'linear',
          delay,
        }}
      />
    </motion.div>
  );
}
