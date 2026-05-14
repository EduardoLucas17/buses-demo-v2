import {
  forwardRef,
  useRef,
  useState,
  useCallback,
  useEffect,
  useLayoutEffect,
  type ForwardedRef,
  type ReactNode,
} from 'react';
import { ChevronRight } from 'lucide-react';
import { usePrefersReducedMotion } from '@/src/shared/a11y/usePrefersReducedMotion';

/** Diámetro del indicador circular del riel de scroll (px). */
const SCROLL_THUMB_PX = 14;

function shouldSkipExtraTouchInertia(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPhone|iPad|iPod/i.test(navigator.userAgent);
}

function assignForwardedRef<T>(instance: T | null, ref: ForwardedRef<T>): void {
  if (ref == null) return;
  if (typeof ref === 'function') ref(instance);
  else ref.current = instance;
}

export type KioskRailScrollPanelFrame = 'card' | 'plain';

/**
 * Marco redondeado + scroll + riel + bolita (misma familia visual que la lista de ciudades destino en SEARCH).
 * `frame="plain"`: sin doble marco (p. ej. mapa de asientos dentro de una tarjeta ya enmarcada).
 */
export const KioskRailScrollPanel = forwardRef<
  HTMLDivElement,
  {
    children: ReactNode;
    showFadeHint: boolean;
    /** Clases del área con scroll (altura, padding). Por defecto: catálogo destino. */
    scrollAreaClassName?: string;
    /** Clases del contenedor exterior (ej. `flex flex-1 min-h-0` en columnas split). */
    shellClassName?: string;
    frame?: KioskRailScrollPanelFrame;
    scrollAriaLabel?: string;
  }
>(function KioskRailScrollPanel(
  {
    children,
    showFadeHint,
    scrollAreaClassName,
    shellClassName = '',
    frame = 'card',
    scrollAriaLabel,
  },
  forwardedRef
) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [thumbTopPx, setThumbTopPx] = useState(0);
  const [scrollable, setScrollable] = useState(false);
  const reducedMotion = usePrefersReducedMotion();

  const defaultScrollArea =
    'scroll-y-touch scroll-y-kiosk-list no-scrollbar max-h-[min(52dvh,30rem)] overflow-y-auto px-2 py-3 pr-10 sm:max-h-[min(54dvh,32rem)] sm:px-3.5 sm:py-4 sm:pr-11';

  const syncThumb = useCallback(() => {
    const el = scrollRef.current;
    const track = trackRef.current;
    if (!el || !track) return;

    const { scrollTop, scrollHeight, clientHeight } = el;
    const trackH = track.clientHeight;
    const maxScroll = scrollHeight - clientHeight;

    if (trackH <= SCROLL_THUMB_PX || maxScroll <= 1) {
      setScrollable(false);
      setThumbTopPx(0);
      return;
    }

    setScrollable(true);
    const travel = Math.max(0, trackH - SCROLL_THUMB_PX);
    const progress = scrollTop / maxScroll;
    setThumbTopPx(progress * travel);
  }, []);

  useLayoutEffect(() => {
    syncThumb();
  }, [syncThumb]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    syncThumb();
    const onResize = () => syncThumb();
    const ro = new ResizeObserver(onResize);
    ro.observe(el);

    const mo = new MutationObserver(() => syncThumb());
    mo.observe(el, { childList: true, subtree: true });

    const track = trackRef.current;
    if (track) ro.observe(track);

    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, [syncThumb]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || reducedMotion || shouldSkipExtraTouchInertia()) return;

    let rafId = 0;
    let pxPerFrame = 0;
    const friction = 0.968;
    const stopVel = 0.42;
    const maxKick = 36;

    let lastY = 0;
    let lastT = 0;
    const samples: number[] = [];

    const stop = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      pxPerFrame = 0;
      samples.length = 0;
    };

    const tick = () => {
      const maxScroll = el.scrollHeight - el.clientHeight;
      if (maxScroll <= 1) {
        stop();
        syncThumb();
        return;
      }

      const next = Math.max(0, Math.min(maxScroll, el.scrollTop + pxPerFrame));
      el.scrollTop = next;

      pxPerFrame *= friction;
      if (Math.abs(pxPerFrame) < stopVel) {
        stop();
        syncThumb();
        return;
      }
      if ((next <= 0 && pxPerFrame < 0) || (next >= maxScroll && pxPerFrame > 0)) {
        pxPerFrame *= 0.72;
        if (Math.abs(pxPerFrame) < stopVel * 2) {
          stop();
          syncThumb();
          return;
        }
      }

      syncThumb();
      rafId = requestAnimationFrame(tick);
    };

    const onTouchStart = (e: TouchEvent) => {
      stop();
      lastY = e.touches[0].clientY;
      lastT = performance.now();
    };

    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0].clientY;
      const t = performance.now();
      const dt = t - lastT;
      if (dt > 0 && dt < 90 && lastT > 0) {
        const dy = lastY - y;
        const inst = (dy / dt) * 10;
        samples.push(inst);
        while (samples.length > 5) samples.shift();
      }
      lastY = y;
      lastT = t;
    };

    const onTouchEnd = () => {
      if (samples.length < 2) return;
      const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
      pxPerFrame = Math.sign(avg) * Math.min(Math.abs(avg), maxKick);
      if (Math.abs(pxPerFrame) < stopVel * 2.5) return;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(tick);
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: true });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', stop, { passive: true });

    return () => {
      stop();
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', stop);
    };
  }, [reducedMotion, syncThumb]);

  const scrollCls = scrollAreaClassName ?? defaultScrollArea;

  const cardShell =
    'relative overflow-hidden rounded-lg border-2 border-outline-variant/28 bg-surface-container-lowest ring-1 ring-inset ring-outline-variant/12 sm:rounded-xl md:rounded-xl';
  const plainShell =
    'relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden';

  const outerClass =
    frame === 'card' ? `${cardShell} ${shellClassName}`.trim() : `${plainShell} ${shellClassName}`.trim();

  const fadeFrom =
    frame === 'card' ? 'from-surface-container-lowest from-30%' : 'from-white from-35%';

  return (
    <div className={outerClass}>
      <div
        ref={node => {
          scrollRef.current = node;
          assignForwardedRef(node, forwardedRef);
        }}
        onScroll={syncThumb}
        className={`${scrollCls} min-h-0`}
        role={scrollAriaLabel ? 'region' : undefined}
        aria-label={scrollAriaLabel}
      >
        {children}
      </div>

      <div
        ref={trackRef}
        className={`pointer-events-none absolute right-2 top-3 bottom-3 z-[2] flex w-5 justify-center sm:right-3 sm:top-4 sm:bottom-4 ${scrollable ? 'opacity-100' : 'opacity-0'}`}
        aria-hidden
      >
        <div className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 rounded-full bg-outline-variant/40" />
        <div
          className="absolute left-1/2 box-border h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-white bg-primary"
          style={{ top: thumbTopPx }}
        />
      </div>

      {showFadeHint ? (
        <div
          className={`pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-12 bg-gradient-to-t ${fadeFrom} to-transparent`}
          aria-hidden
        />
      ) : null}
    </div>
  );
});

/**
 * Fila tipo catálogo de ciudades (franja hover, chevron, selección con borde grueso + ring).
 * `primary` = catálogo sugerido / columna destino; `secondary` = coincidencias / columna origen.
 */
export function KioskRailRow({
  label,
  selected,
  onPick,
  accent,
  listbox = false,
}: {
  label: string;
  selected: boolean;
  onPick: () => void;
  accent: 'primary' | 'secondary';
  listbox?: boolean;
}) {
  const accentBar = accent === 'secondary' ? 'bg-secondary' : 'bg-primary';

  return (
    <button
      type="button"
      role={listbox ? 'option' : undefined}
      aria-selected={listbox ? selected : undefined}
      aria-current={!listbox && selected ? 'true' : undefined}
      aria-pressed={listbox ? undefined : selected}
      onClick={onPick}
      className={`group relative flex w-full min-h-[4rem] touch-manipulation items-center gap-3 rounded-2xl py-4 pl-5 pr-4 text-left transition-colors motion-safe:active:scale-[0.99] sm:min-h-[4.5rem] sm:gap-4 sm:rounded-3xl sm:py-5 sm:pl-6 sm:pr-5 ${
        selected
          ? `${accent === 'secondary' ? 'border-[3px] border-secondary bg-white ring-2 ring-inset ring-secondary/30' : 'border-[3px] border-primary bg-white ring-2 ring-inset ring-primary/30'}`
          : `border border-outline-variant/18 bg-white/85 hover:border-outline-variant/35 hover:bg-primary-fixed/18 active:bg-primary-fixed/30`
      }`}
    >
      {!selected ? (
        <span
          className={`pointer-events-none absolute left-0 top-3 bottom-3 w-[4px] rounded-r-full opacity-0 transition-opacity ${accentBar} group-hover:opacity-45 group-active:opacity-70 sm:top-4 sm:bottom-4`}
          aria-hidden
        />
      ) : null}
      <span className="flex min-w-0 flex-1 items-center font-headline text-base font-semibold leading-snug tracking-tight text-on-surface sm:text-lg md:text-xl [text-wrap:balance]">
        {label}
      </span>
      <ChevronRight
        className={`h-7 w-7 shrink-0 sm:h-8 sm:w-8 ${
          selected
            ? accent === 'secondary'
              ? 'text-secondary opacity-90'
              : 'text-primary opacity-90'
            : 'text-outline/45 group-hover:text-primary/85'
        }`}
        aria-hidden
        strokeWidth={2}
      />
    </button>
  );
}
