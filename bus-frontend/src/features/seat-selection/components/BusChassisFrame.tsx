import type { ReactNode } from 'react';

type Props = {
  floor: number;
  isFirstFloor: boolean;
  title?: string;
  hasDriverCab?: boolean;
  children: ReactNode;
  className?: string;
};

/**
 * Colores del chasis via CSS vars (--app-bus-*) definidas en index.css.
 * Permiten override desde el theme dinámico backend (rapitech.theme).
 * Nombres conservan «GREEN» por legado del código.
 */
const BRAND_GREEN = 'var(--app-bus-brand-dark)';        // charcoal cuerpo
const BRAND_GREEN_DARK = 'var(--app-bus-brand-darker)'; // charcoal detalle
const BRAND_YELLOW = 'var(--app-bus-brand-yellow)';     // patito franja
const WINDOW_FILL = 'var(--app-bus-window-fill)';
const WINDOW_STROKE = 'var(--app-bus-window-stroke)';
const BODY_STROKE = 'var(--app-bus-body-stroke)';
const DOOR_FILL = 'var(--app-bus-door-fill)';

function SteeringWheel({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 52 52" fill="none" aria-hidden>
      <circle cx="26" cy="26" r="22" fill={DOOR_FILL} stroke={BRAND_GREEN_DARK} strokeWidth="3" />
      <circle cx="26" cy="26" r="6.5" fill={BRAND_GREEN} stroke={BRAND_GREEN_DARK} strokeWidth="2" />
      <line x1="26" y1="20" x2="26" y2="7" stroke={BRAND_GREEN_DARK} strokeWidth="3" strokeLinecap="round" />
      <line x1="21" y1="30" x2="9" y2="42" stroke={BRAND_GREEN_DARK} strokeWidth="3" strokeLinecap="round" />
      <line x1="31" y1="30" x2="43" y2="42" stroke={BRAND_GREEN_DARK} strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

function DoorIcon({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 44 60" fill="none" aria-hidden>
      <rect x="2" y="2" width="40" height="56" rx="6" fill={DOOR_FILL} stroke={BRAND_GREEN} strokeWidth="2.5" />
      <line x1="22" y1="4" x2="22" y2="56" stroke={BRAND_GREEN} strokeWidth="2" strokeDasharray="3 2" opacity="0.7" />
      <circle cx="14" cy="32" r="1.8" fill={BRAND_GREEN} />
      <circle cx="30" cy="32" r="1.8" fill={BRAND_GREEN} />
      <rect x="6" y="8" width="14" height="14" rx="3" fill={WINDOW_FILL} stroke={WINDOW_STROKE} strokeWidth="1" />
      <rect x="24" y="8" width="14" height="14" rx="3" fill={WINDOW_FILL} stroke={WINDOW_STROKE} strokeWidth="1" />
    </svg>
  );
}

/** Cabina frontal del piso 1: parabrisas curvo + franja amarilla + badge. */
function TopCapFirstFloor({ title }: { title?: string }) {
  return (
    <div className="relative">
      <svg
        viewBox="0 0 600 150"
        className="block h-[110px] w-full sm:h-[128px]"
        preserveAspectRatio="none"
        aria-hidden
      >
        <defs>
          <linearGradient id="windshield-grad-1" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={WINDOW_FILL} />
            <stop offset="100%" stopColor="#ffffff" />
          </linearGradient>
          <linearGradient id="hood-grad-1" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#f8fafc" />
          </linearGradient>
        </defs>

        {/* Fill de la silueta (llega al borde para alinear con los laterales del cuerpo) */}
        <path
          d="M 0 150
             L 0 72
             Q 0 22, 84 10
             Q 300 -6, 516 10
             Q 600 22, 600 72
             L 600 150 Z"
          fill="url(#hood-grad-1)"
        />
        {/* Stroke del contorno: verticales desde el borde inferior hasta la curva + curva superior.
            Así empalma sin gap con los laterales verdes del body. */}
        <path
          d="M 0 150
             L 0 72
             Q 0 22, 84 10
             Q 300 -6, 516 10
             Q 600 22, 600 72
             L 600 150"
          fill="none"
          stroke={BRAND_GREEN}
          strokeWidth="6"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />

        {/* Parabrisas curvo (dos paneles con divisor) */}
        <path
          d="M 72 106
             L 72 58
             Q 72 30, 136 20
             Q 300 4, 464 20
             Q 528 30, 528 58
             L 528 106 Z"
          fill="url(#windshield-grad-1)"
          stroke={WINDOW_STROKE}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <line x1="300" y1="10" x2="300" y2="106" stroke={BODY_STROKE} strokeWidth="2.5" />
        {/* Reflejos */}
        <rect x="92" y="40" width="90" height="10" rx="5" fill="white" opacity="0.6" />
        <rect x="340" y="40" width="90" height="10" rx="5" fill="white" opacity="0.6" />

        {/* Franja amarilla de marca */}
        <rect x="50" y="122" width="500" height="8" rx="4" fill={BRAND_YELLOW} opacity="0.9" />
        <rect x="50" y="134" width="500" height="2" rx="1" fill={BRAND_GREEN} opacity="0.35" />
      </svg>

      {/* Badge de piso — arriba a la derecha */}
      {title ? (
        <div className="absolute right-3 top-2 rounded-full border-[2px] border-white bg-primary px-2.5 py-[2px] shadow-sm sm:right-4 sm:top-3">
          <span className="font-headline text-[0.6rem] font-extrabold uppercase tracking-[0.14em] text-on-primary">
            {title}
          </span>
        </div>
      ) : null}
    </div>
  );
}

/** Cabina frontal del piso 2: parabrisas sin cabina + ventanas panorámicas. */
function TopCapUpperFloor({ title }: { title?: string }) {
  return (
    <div className="relative">
      <svg
        viewBox="0 0 600 160"
        className="block h-[118px] w-full sm:h-[138px]"
        preserveAspectRatio="none"
        aria-hidden
      >
        <defs>
          <linearGradient id="windshield-grad-2" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={WINDOW_FILL} />
            <stop offset="100%" stopColor="#ffffff" />
          </linearGradient>
          <linearGradient id="hood-grad-2" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#f8fafc" />
          </linearGradient>
        </defs>

        <path
          d="M 0 160
             L 0 80
             Q 0 22, 80 10
             Q 300 -6, 520 10
             Q 600 22, 600 80
             L 600 160 Z"
          fill="url(#hood-grad-2)"
        />
        <path
          d="M 0 160
             L 0 80
             Q 0 22, 80 10
             Q 300 -6, 520 10
             Q 600 22, 600 80
             L 600 160"
          fill="none"
          stroke={BRAND_GREEN}
          strokeWidth="6"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />

        {/* Parabrisas panorámico frontal */}
        <path
          d="M 72 112
             L 72 62
             Q 72 36, 132 24
             Q 300 8, 468 24
             Q 528 36, 528 62
             L 528 112 Z"
          fill="url(#windshield-grad-2)"
          stroke={WINDOW_STROKE}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <line x1="300" y1="14" x2="300" y2="112" stroke={BODY_STROKE} strokeWidth="2.2" />
        {/* Reflejos */}
        <rect x="92" y="42" width="78" height="10" rx="5" fill="white" opacity="0.6" />
        <rect x="330" y="42" width="78" height="10" rx="5" fill="white" opacity="0.6" />

        {/* Franja amarilla de marca */}
        <rect x="50" y="128" width="500" height="7" rx="3.5" fill={BRAND_YELLOW} opacity="0.9" />
        <rect x="50" y="139" width="500" height="2" rx="1" fill={BRAND_GREEN} opacity="0.3" />
      </svg>

      {title ? (
        <div className="absolute right-3 top-2 rounded-full border-[2px] border-white bg-primary px-2.5 py-[2px] shadow-sm sm:right-4 sm:top-3">
          <span className="font-headline text-[0.6rem] font-extrabold uppercase tracking-[0.14em] text-on-primary">
            {title}
          </span>
        </div>
      ) : null}
    </div>
  );
}

/** Popa del bus: curva suave + luces traseras + franja amarilla de marca. */
function BottomCap() {
  return (
    <svg
      viewBox="0 0 600 100"
      className="block h-[72px] w-full sm:h-[80px]"
      preserveAspectRatio="none"
      aria-hidden
    >
      <defs>
        <linearGradient id="rear-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="100%" stopColor="#eef2f7" />
        </linearGradient>
      </defs>

      <path
        d="M 0 0
           L 0 40
           Q 0 86, 76 94
           Q 300 104, 524 94
           Q 600 86, 600 40
           L 600 0 Z"
        fill="url(#rear-grad)"
      />
      <path
        d="M 0 0
           L 0 40
           Q 0 86, 76 94
           Q 300 104, 524 94
           Q 600 86, 600 40
           L 600 0"
        fill="none"
        stroke={BRAND_GREEN}
        strokeWidth="6"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />

      {/* Franja amarilla de marca */}
      <rect x="50" y="18" width="500" height="6" rx="3" fill={BRAND_YELLOW} opacity="0.9" />

      {/* Luces traseras */}
      <g>
        <rect x="52" y="44" width="88" height="24" rx="7"
              fill="var(--app-bus-tail-light-fill)"
              stroke="var(--app-bus-tail-light-stroke)" strokeWidth="1.8" />
        <rect x="60" y="48" width="72" height="16" rx="4"
              fill="var(--app-bus-tail-light-glass)" opacity="0.95" />
        <circle cx="96" cy="56" r="3"
                fill="var(--app-bus-tail-light-bulb)" opacity="0.9" />
      </g>
      <g>
        <rect x="460" y="44" width="88" height="24" rx="7"
              fill="var(--app-bus-tail-light-fill)"
              stroke="var(--app-bus-tail-light-stroke)" strokeWidth="1.8" />
        <rect x="468" y="48" width="72" height="16" rx="4"
              fill="var(--app-bus-tail-light-glass)" opacity="0.95" />
        <circle cx="504" cy="56" r="3"
                fill="var(--app-bus-tail-light-bulb)" opacity="0.9" />
      </g>

      {/* Placa de matrícula (decorativa) */}
      <rect x="230" y="48" width="140" height="20" rx="4" fill={DOOR_FILL} stroke={BODY_STROKE} strokeWidth="1.5" />
      <text
        x="300"
        y="62"
        textAnchor="middle"
        fontSize="11"
        fontWeight="700"
        fontFamily="Poppins, system-ui, sans-serif"
        fill={BRAND_GREEN_DARK}
        letterSpacing="0.1em"
      >
        TACNA
      </text>
    </svg>
  );
}

/**
 * Wrapper con forma de bus (top-down) que envuelve la tabla de asientos.
 * - Piso 1: parabrisas + volante + puerta (decorativos fijos)
 * - Piso 2: parabrisas simple sin cabina
 * - Popa: luces traseras + franja amarilla + placa "MOQUEGUA"
 * - Laterales del cuerpo: línea verde vertical sugiriendo el chasis
 *
 * Colores: tokens de marca `--color-primary` (#019120) y `--color-secondary` (#FEB800).
 */
export function BusChassisFrame({
  floor,
  isFirstFloor,
  title,
  hasDriverCab = true,
  children,
  className = '',
}: Props) {
  return (
    <div
      className={`relative flex w-full flex-col overflow-hidden rounded-xl bg-white shadow-[0_12px_40px_-12px_rgba(26,24,21,0.18),0_4px_12px_-4px_rgba(15,23,42,0.06)] ${className}`}
      data-floor={floor}
    >
      {/* Frente del bus */}
      {isFirstFloor && hasDriverCab ? (
        <TopCapFirstFloor title={title} />
      ) : (
        <TopCapUpperFloor title={title} />
      )}

      {/* Cuerpo: laterales finos (mismo stroke que los caps), contenido centrado */}
      <div className="relative flex-1 border-x-[3px] border-primary bg-white">
        <div className="relative px-3 pt-3 pb-3 sm:px-4 sm:pt-4 sm:pb-4">{children}</div>
      </div>

      {/* Popa */}
      <BottomCap />
    </div>
  );
}
