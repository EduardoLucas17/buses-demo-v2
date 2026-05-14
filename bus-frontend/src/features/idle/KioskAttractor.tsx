/**
 * KioskAttractor — pantalla de atracción que aparece cuando el
 * kiosk está idle (sin interacción durante N segundos).
 *
 * Patrón referencia: museos / aerolíneas / McDonald's. Loop
 * cinematic 20s seamless con CTA pulsante "Toca para empezar"
 * rotando ES/EN/QU cada 4s. Anti-burn-in via pixel-shift ±2px /
 * 60s + dim 40% noche (23-06h).
 *
 * Implementación actual: Framer Motion + CSS keyframes + logo
 * SVG breathing. Cuando esté disponible un `.riv` de Rive
 * (cinematic 20s commissioned), reemplazar `<AttractorBackdrop>`
 * por `<RiveCanvas src="/rive/attractor.riv" />`.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { useBrand } from '@/src/lib/BrandProvider';
import { useKioskReducedMotion } from '@/src/shared/a11y/useKioskReducedMotion';

const TOUCH_LABELS: Record<string, string> = {
  'es-PE': 'Toca para empezar',
  'es-MX': 'Toca para empezar',
  'es-ES': 'Toca para empezar',
  'en-US': 'Touch to start',
  'qu-PE': 'Llamiy qallarinaykipaq',
};

const ROTATE_INTERVAL_MS = 4000;

export interface KioskAttractorProps {
  onWake: () => void;
}

/** Hook que dim 40% entre 23:00 y 06:00 si brand.attractor.dim_night. */
function useNightDim(enabled: boolean): boolean {
  const [dim, setDim] = useState(false);
  useEffect(() => {
    if (!enabled) {
      setDim(false);
      return;
    }
    const tick = () => {
      const h = new Date().getHours();
      setDim(h >= 23 || h < 6);
    };
    tick();
    const id = setInterval(tick, 5 * 60 * 1000);
    return () => clearInterval(id);
  }, [enabled]);
  return dim;
}

/** Rota el index entre 0 y `count-1` cada `intervalMs`. */
function useRotatingIndex(count: number, intervalMs: number, paused: boolean): number {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (paused || count <= 1) return;
    const id = setInterval(() => {
      setI(prev => (prev + 1) % count);
    }, intervalMs);
    return () => clearInterval(id);
  }, [count, intervalMs, paused]);
  return i;
}

export function KioskAttractor({ onWake }: KioskAttractorProps) {
  const brand = useBrand();
  const reduced = useKioskReducedMotion();
  const dim = useNightDim(brand.attractor.dim_night);

  const labels = useMemo(
    () =>
      brand.languages
        .map(loc => TOUCH_LABELS[loc] ?? TOUCH_LABELS['es-PE'])
        .filter(Boolean),
    [brand.languages],
  );

  const labelIndex = useRotatingIndex(labels.length, ROTATE_INTERVAL_MS, reduced);

  const handleWake = useCallback(() => {
    onWake();
  }, [onWake]);

  return (
    <button
      type="button"
      aria-label="Tocar para iniciar el kiosk"
      onClick={handleWake}
      onTouchStart={handleWake}
      className="fixed inset-0 z-modal-backdrop flex select-none items-center justify-center text-on-surface outline-none"
      style={{
        background:
          'radial-gradient(circle at 50% 24%, rgba(242,197,58,0.22), transparent 58%), ' +
          'radial-gradient(circle at 20% 78%, rgba(255,158,27,0.12), transparent 56%), ' +
          'var(--splash-bg)',
        opacity: dim ? 0.6 : 1,
        transition: 'opacity 1.5s ease',
      }}
    >
      <BurnInGuard reduced={reduced}>
        <div className="flex flex-col items-center gap-12 px-6 text-center">
          {/* Logo breathing */}
          <BrandLogo logoUrl={brand.assets.logo_url} reduced={reduced} />

          {/* Bot greeting */}
          <p className="text-display-medium font-semibold text-on-surface/90">
            {brand.bot.name}
          </p>

          {/* CTA rotating multilingual */}
          <motion.p
            key={labelIndex}
            className="text-headline-large font-bold uppercase tracking-wide text-on-surface"
            initial={reduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 1 } : { opacity: 0, y: -8 }}
            transition={{ duration: reduced ? 0 : 0.4 }}
          >
            {labels[labelIndex] ?? 'Toca para empezar'}
          </motion.p>

          {/* Pulse bar */}
          {!reduced && (
            <motion.div
              className="h-1 w-32 rounded-full bg-primary"
              animate={{ scaleX: [0.6, 1.1, 0.6], opacity: [0.4, 1, 0.4] }}
              transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
              aria-hidden
            />
          )}
        </div>
      </BurnInGuard>
    </button>
  );
}

/**
 * Wrapper que aplica pixel-shift ±2px cada 60s para evitar burn-in
 * en pantallas LCD 24/7.
 */
function BurnInGuard({
  children,
  reduced,
}: {
  children: React.ReactNode;
  reduced: boolean;
}) {
  if (reduced) return <>{children}</>;
  return (
    <motion.div
      animate={{ x: [0, 2, 0, -2, 0], y: [0, -2, 0, 2, 0] }}
      transition={{
        duration: 60,
        repeat: Infinity,
        ease: 'linear',
      }}
    >
      {children}
    </motion.div>
  );
}

function BrandLogo({
  logoUrl,
  reduced,
}: {
  logoUrl: string | null;
  reduced: boolean;
}) {
  const Inner = (
    <div
      className="flex h-48 w-48 items-center justify-center rounded-3xl bg-primary text-display-large font-extrabold text-on-primary"
      style={{
        boxShadow:
          '0 12px 40px rgba(242,197,58,0.35), inset 0 2px 4px rgba(255,255,255,0.4)',
      }}
    >
      {logoUrl ? (
        <img
          src={logoUrl}
          alt=""
          className="max-h-full max-w-full object-contain"
        />
      ) : (
        'R'
      )}
    </div>
  );

  if (reduced) return Inner;

  return (
    <motion.div
      animate={{ scale: [1, 1.04, 1] }}
      transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
    >
      {Inner}
    </motion.div>
  );
}

/**
 * Hook auxiliar: dispatcha onIdle tras N segundos sin interacción.
 * Resetea el timer en cualquier touchstart/pointerdown.
 */
export function useIdleReturn(idleSeconds: number, onIdle: () => void): void {
  useEffect(() => {
    if (idleSeconds <= 0) return;
    let timer: number | undefined;

    const reset = () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(onIdle, idleSeconds * 1000);
    };

    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'touchstart',
      'mousedown',
      'keydown',
    ];
    events.forEach(ev => window.addEventListener(ev, reset, { passive: true }));
    reset();

    return () => {
      if (timer) window.clearTimeout(timer);
      events.forEach(ev => window.removeEventListener(ev, reset));
    };
  }, [idleSeconds, onIdle]);
}
