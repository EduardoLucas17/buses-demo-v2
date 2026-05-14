/**
 * BusFrontCabinFiller — placeholder del frente/cabina del piso 1 cuando este
 * piso tiene menos filas útiles que el piso superior. Sin él, el chasis
 * renderizado por `BusChassisFrame` queda mucho más corto que el del piso 2
 * y las proporciones entre pisos se ven desparejas en pantalla.
 *
 * Altura = `rows` × altura aproximada de una fila de asientos. No intenta
 * ser pixel-perfect — compensa visualmente el vacío y ancla la idea de que
 * en el frente del bus va el conductor, la puerta y el motor.
 */

import type { ReactNode } from 'react';

/** Volante minimalista — lucide-react no trae `SteeringWheel`. */
function SteeringWheelGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 52 52" className={className} fill="none" aria-hidden>
      <circle cx="26" cy="26" r="21" stroke="currentColor" strokeWidth="2.8" />
      <circle cx="26" cy="26" r="6" fill="currentColor" />
      <line x1="26" y1="22" x2="26" y2="8" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
      <line x1="21" y1="30" x2="10" y2="42" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
      <line x1="31" y1="30" x2="42" y2="42" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  );
}

type Props = {
  /**
   * Cantidad de filas de asientos cuya altura debe emular el placeholder.
   * 0 → no renderiza nada.
   */
  rows: number;
};

/** Altura aproximada por fila de asientos (mismo clamp que `aspect-[7/8]` + gap del grid). */
const ROW_HEIGHT_CSS = 'clamp(1.5rem, 2vw,2.4rem)';

function PanoramicWindshield({ children }: { children?: ReactNode }) {
  return (
    <svg
      viewBox="0 0 240 80"
      className="block h-full w-full"
      preserveAspectRatio="none"
      aria-hidden
    >
      <defs>
        <linearGradient id="fbc-glass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--app-bus-window-fill)" />
          <stop offset="100%" stopColor="var(--color-surface-container-lowest)" />
        </linearGradient>
      </defs>
      <path
        d="M 12 72 L 12 38 Q 12 16, 60 10 Q 120 2, 180 10 Q 228 16, 228 38 L 228 72 Z"
        fill="url(#fbc-glass)"
        stroke="var(--app-bus-window-stroke)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Divisor del parabrisas en dos paneles */}
      <line x1="120" y1="6" x2="120" y2="72"
            stroke="var(--app-bus-body-stroke)" strokeWidth="2" />
      {/* Reflejos sutiles */}
      <rect x="28" y="24" width="60" height="6" rx="3"
            fill="var(--color-surface-container-lowest)" opacity="0.55" />
      <rect x="152" y="24" width="60" height="6" rx="3"
            fill="var(--color-surface-container-lowest)" opacity="0.55" />
      {children}
    </svg>
  );
}

export function BusFrontCabinFiller({ rows }: Props) {
  if (rows <= 0) return null;

  return (
    <div
      className="mb-2 overflow-hidden rounded-2xl border border-outline-variant/30 bg-gradient-to-b from-surface-container-low to-surface-container shadow-sm sm:mb-3"
      style={{ height: `calc(${rows} * ${ROW_HEIGHT_CSS})` }}
      aria-label="Frente del bus — cabina del conductor y puerta"
      role="img"
    >
      <div className="flex h-full w-full flex-col">

        <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-3 py-2">
          <div
            className="flex h-[min(4.5rem,50%)] w-[min(4.5rem,50%)] items-center justify-center rounded-full bg-secondary-fixed/90 text-secondary ring-1 ring-inset ring-outline-variant/40"
            aria-hidden
          >
            <SteeringWheelGlyph className="h-[60%] w-[60%]" />
          </div>
          <p className="font-headline text-[0.6rem] font-extrabold uppercase tracking-[0.18em] text-on-surface-variant sm:text-[0.65rem]">
            Cabina del conductor
          </p>
        </div>
      </div>
    </div>
  );
}
