import { motion, useReducedMotion } from 'motion/react';
import { KioskCompanyLogo } from '@/src/components/branding/KioskCompanyLogo';

type Size = 'default' | 'compact';

export type KioskBrandedLoadingProps = {
  title: string;
  hint: string;
  /** `default`: splash de ruta; `compact`: mapa de asientos / bloques más pequeños */
  size?: Size;
  className?: string;
  /** Texto solo para lectores de pantalla */
  srHint?: string;
};

/**
 * Marca + titular + puntos animados (mismo lenguaje visual que el splash de rutas lazy).
 */
export function KioskBrandedLoading({
  title,
  hint,
  size = 'default',
  className = '',
  srHint,
}: KioskBrandedLoadingProps) {
  const reduceMotion = useReducedMotion();
  const compact = size === 'compact';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={`relative flex min-h-0 flex-col items-center justify-center overflow-hidden text-center ${compact ? 'gap-5 py-6' : 'gap-8'} ${className}`}
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,rgba(15,91,62,0.12),transparent)]" />

      <motion.div
        className={`relative z-[1] flex max-w-md flex-col items-center ${compact ? 'gap-5' : 'gap-8'}`}
        initial={reduceMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.4, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="flex flex-col items-center gap-5">
          <div
            className={`rounded-3xl border-2 border-primary/25 bg-surface-container-lowest ${compact ? 'px-6 py-4' : 'px-10 py-6'}`}
          >
            <motion.div
              className={`mx-auto w-auto ${compact ? 'h-10 sm:h-12' : 'h-14 sm:h-16'}`}
              animate={
                reduceMotion
                  ? undefined
                  : {
                      scale: [1, 1.03, 1],
                    }
              }
              transition={
                reduceMotion
                  ? undefined
                  : {
                      duration: 2,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }
              }
            >
              <KioskCompanyLogo alt="" className="h-full w-auto max-w-[min(100%,280px)] object-contain" />
            </motion.div>
          </div>

          <div className={`space-y-2 ${compact ? 'max-w-[280px]' : ''}`}>
            <p
              className={`font-headline font-bold tracking-tight text-on-surface ${compact ? 'text-lg sm:text-xl' : 'text-xl sm:text-2xl'}`}
            >
              {title}
            </p>
            <p
              className={`font-headline text-on-surface-variant ${compact ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'}`}
            >
              {hint}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-center gap-2" aria-hidden>
          {[0, 1, 2].map(i => (
            <motion.span
              key={i}
              className={`rounded-full bg-primary ${compact ? 'h-2 w-2' : 'h-2.5 w-2.5'}`}
              animate={
                reduceMotion
                  ? { opacity: 0.85 }
                  : { opacity: [0.35, 1, 0.35], scale: [0.92, 1, 0.92] }
              }
              transition={
                reduceMotion
                  ? undefined
                  : {
                      duration: 1,
                      repeat: Infinity,
                      ease: 'easeInOut',
                      delay: i * 0.18,
                    }
              }
            />
          ))}
        </div>

        <span className="sr-only">{srHint ?? `${title}. ${hint}`}</span>
      </motion.div>
    </div>
  );
}
