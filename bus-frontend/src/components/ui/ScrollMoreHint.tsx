import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { motion, useReducedMotion } from 'motion/react';
import Lottie from 'lottie-react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import fingerScrollUp from '@/src/assets/animations/Finger Scroll Up.json';

type Props = {
  /** Contenedor con overflow-y (scroll). */
  containerRef: RefObject<HTMLElement | null>;
  /** Mostrar solo si también se cumple la condición de negocio (ej. suficientes ítems). */
  active: boolean;
  /** Si es false, no se muestra (ej. ya eligió asiento). Por defecto true. */
  enabled?: boolean;
  /** Espera antes de mostrar (0 = sin espera). Útil en mapa de asientos (~5s). */
  delayBeforeShowMs?: number;
  /** Si es true, no aplica delay (ej. viewport solo con ocupados). */
  skipDelay?: boolean;
  /** Texto de ayuda. */
  message?: string;
  /** Ocultar automáticamente tras N ms (0 = no). */
  autoHideMs?: number;
  /** `seatMapUpper`: dedo/Lottie arriba del mapa (asientos); `bottom` (def.): chip abajo con chevrons. */
  layout?: 'bottom' | 'seatMapUpper';
};

/**
 * Pista tipo kiosco: “hay más abajo”. Se oculta al desplazar o al cumplir autoHideMs.
 * No usar sombras fuertes: borde + fondo suave.
 */
export function ScrollMoreHint({
  containerRef,
  active,
  enabled = true,
  delayBeforeShowMs = 0,
  skipDelay = false,
  message = 'Desliza hacia abajo para ver más',
  autoHideMs = 10000,
  layout = 'bottom',
}: Props) {
  const reduceMotion = useReducedMotion();
  const isSeatMapUpper = layout === 'seatMapUpper';
  const [show, setShow] = useState(false);
  const dismissed = useRef(false);
  const noWait = delayBeforeShowMs <= 0 || skipDelay;
  const [delayElapsed, setDelayElapsed] = useState(noWait);

  useEffect(() => {
    if (skipDelay) {
      dismissed.current = false;
    }
  }, [skipDelay]);

  useEffect(() => {
    if (!active || !enabled) {
      setDelayElapsed(delayBeforeShowMs <= 0);
      return;
    }
    if (noWait) {
      setDelayElapsed(true);
      return;
    }
    setDelayElapsed(false);
    const t = window.setTimeout(() => setDelayElapsed(true), delayBeforeShowMs);
    return () => window.clearTimeout(t);
  }, [active, enabled, delayBeforeShowMs, noWait]);

  const updateVisibility = useCallback(() => {
    const el = containerRef.current;
    if (!active || !enabled || !delayElapsed || dismissed.current || !el) {
      setShow(false);
      return;
    }
    const canScrollMore = el.scrollHeight > el.clientHeight + 24;
    setShow(canScrollMore);
  }, [active, enabled, delayElapsed, containerRef]);

  useEffect(() => {
    if (!active || !enabled) {
      setShow(false);
      return;
    }
    dismissed.current = false;
    updateVisibility();
  }, [active, enabled, updateVisibility]);

  useEffect(() => {
    updateVisibility();
  }, [delayElapsed, updateVisibility]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const ro = new ResizeObserver(() => updateVisibility());
    ro.observe(el);

    const onScroll = () => {
      if (el.scrollTop > 20) {
        dismissed.current = true;
        setShow(false);
      }
    };
    el.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      ro.disconnect();
      el.removeEventListener('scroll', onScroll);
    };
  }, [containerRef, updateVisibility]);

  useEffect(() => {
    if (!show || autoHideMs <= 0) return;
    const t = window.setTimeout(() => {
      dismissed.current = true;
      setShow(false);
    }, autoHideMs);
    return () => window.clearTimeout(t);
  }, [show, autoHideMs]);

  if (!show) return null;

  const outerSeatMapUpper =
    'pointer-events-none absolute left-0 right-0 top-[14%] z-10 flex justify-center pb-10 pt-5 sm:top-[16%] sm:pb-12 sm:pt-6';

  const outerBottom =
    'pointer-events-none absolute bottom-0 left-0 right-0 z-10 flex justify-center bg-gradient-to-t from-surface from-60% via-surface/95 to-transparent pb-3 pt-12 sm:pb-4 sm:pt-16';

  return (
    <motion.div
      role="status"
      aria-live="polite"
      initial={reduceMotion ? false : { opacity: 0, y: isSeatMapUpper ? -8 : 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
      className={isSeatMapUpper ? outerSeatMapUpper : outerBottom}
    >
      {isSeatMapUpper ? (
        /* Lottie pelado, fondo transparente, sin card envolvente */
        <div className="flex flex-col items-center justify-center" aria-hidden>
          {reduceMotion ? (
            <div className="flex flex-col items-center gap-0.5 opacity-90">
              {[0, 1, 2].map(i => (
                <ChevronUp key={i} className="h-9 w-9 text-primary sm:h-10 sm:w-10" strokeWidth={2.5} />
              ))}
            </div>
          ) : (
            <Lottie
              animationData={fingerScrollUp}
              loop
              className="h-[11rem] w-[11rem] sm:h-[13rem] sm:w-[13rem]"
            />
          )}
        </div>
      ) : (
        <div className="flex max-w-md flex-col items-center gap-2 rounded-2xl border-2 border-primary/25 bg-surface-container-lowest/95 px-4 py-2.5 sm:gap-2.5 sm:px-6 sm:py-3.5">
          {message ? (
            <p className="text-center font-headline text-xs font-semibold text-on-surface sm:text-sm">
              {message}
            </p>
          ) : null}
          <div className="flex flex-col items-center gap-0.5" aria-hidden>
            {[0, 1, 2].map(i => (
              <motion.div
                key={i}
                animate={
                  reduceMotion
                    ? undefined
                    : {
                        y: [0, 5, 0],
                        opacity: [0.5, 1, 0.5],
                      }
                }
                transition={
                  reduceMotion
                    ? undefined
                    : {
                        duration: 1.2,
                        repeat: Infinity,
                        ease: 'easeInOut',
                        delay: i * 0.15,
                      }
                }
              >
                <ChevronDown className="h-6 w-6 text-primary sm:h-7 sm:w-7" strokeWidth={2.5} />
              </motion.div>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}
