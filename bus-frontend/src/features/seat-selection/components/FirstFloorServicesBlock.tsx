/**
 * FirstFloorServicesBlock — layout fijo decorativo de la zona de servicios del
 * piso 1 del bus (cabina conductor, escalera al piso 2, baño delantero y
 * puerta de embarque). Siempre se ve igual en todos los buses; el backend no
 * envía estas celdas para el piso 1.
 *
 * Solo se monta cuando `isFirstFloor === true`.
 */

import { Bath } from 'lucide-react';

/** Colores via CSS vars (--app-bus-*) — overrideables desde theme dinámico. */
const BRAND_GREEN = 'var(--app-bus-brand-dark)';
const BRAND_GREEN_DARK = 'var(--app-bus-brand-darker)';
const WINDOW_FILL = 'var(--app-bus-window-fill)';
const WINDOW_STROKE = 'var(--app-bus-window-stroke)';
const DOOR_FILL = 'var(--app-bus-door-fill)';

function SteeringWheelIcon({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 52 52" fill="none" aria-hidden>
      <circle cx="26" cy="13" r="7" fill={DOOR_FILL} stroke={BRAND_GREEN_DARK} strokeWidth="2" />
      <rect x="23" y="19" width="6" height="4" fill={DOOR_FILL} />
      <path
        d="M10 44 C10 32 16 26 26 26 C36 26 42 32 42 44 Z"
        fill={BRAND_GREEN}
        stroke={BRAND_GREEN_DARK}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M26 26 L20 32 L22 44"
        stroke={BRAND_GREEN_DARK}
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M26 26 L32 32 L30 44"
        stroke={BRAND_GREEN_DARK}
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="26" cy="34" r="1.2" fill={BRAND_GREEN_DARK} />
    </svg>
  );
}

function StairsGlyph({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M3 21h5v-5h5v-5h5V6"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DoorIcon({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 44 60" fill="none" aria-hidden>
      <rect x="2" y="2" width="40" height="56" rx="6" fill={DOOR_FILL} stroke={BRAND_GREEN} strokeWidth="2.5" />
      <line x1="22" y1="4" x2="22" y2="56" stroke={BRAND_GREEN} strokeWidth="2" strokeDasharray="3 2" opacity="0.7" />
      <rect x="6" y="8" width="14" height="14" rx="3" fill={WINDOW_FILL} stroke={WINDOW_STROKE} strokeWidth="1" />
      <rect x="24" y="8" width="14" height="14" rx="3" fill={WINDOW_FILL} stroke={WINDOW_STROKE} strokeWidth="1" />
      <circle cx="14" cy="36" r="1.8" fill={BRAND_GREEN} />
      <circle cx="30" cy="36" r="1.8" fill={BRAND_GREEN} />
    </svg>
  );
}

type AmenityCellProps = {
  icon: React.ReactNode;
  label: string;
  surface: 'neutral' | 'bath' | 'stairs';
};

function AmenityCell({ icon, label, surface }: AmenityCellProps) {
  const surfaceClass =
    surface === 'bath'
      ? 'bg-blue-50/95 text-blue-700 ring-blue-200/45'
      : surface === 'stairs'
        ? 'bg-amber-50/95 text-amber-900 ring-amber-300/45'
        : 'bg-surface-container-low text-primary ring-outline-variant/20';

  return (
    <div
      className={`flex h-full min-h-[4.5rem] w-full flex-col items-center justify-center gap-1 rounded-xl ring-1 ring-inset ${surfaceClass} sm:min-h-[5rem]`}
      role="img"
      aria-label={label}
    >
      <div className="flex h-8 w-8 items-center justify-center sm:h-10 sm:w-10">{icon}</div>
      <span className="font-headline text-[0.56rem] font-extrabold uppercase tracking-[0.12em] opacity-85 sm:text-[0.6rem]">
        {label}
      </span>
    </div>
  );
}

/**
 * Zona fija de servicios del piso 1 (decorativa, no interactiva).
 * Layout 2x2: conductor + escalera arriba, baño + puerta abajo.
 */
export function FirstFloorServicesBlock() {
  return (
    <div
      className="mb-2 grid w-full grid-cols-2 gap-2 sm:mb-3 sm:gap-2.5"
      aria-label="Zona de servicios del bus: conductor, escalera, baño y puerta de embarque"
    >
      <AmenityCell
        icon={<SteeringWheelIcon size={38} />}
        label="Azafata"
        surface="neutral"
      />
      <AmenityCell
        icon={<StairsGlyph size={32} />}
        label="Escalera"
        surface="stairs"
      />
      <AmenityCell
        icon={<Bath size={28} strokeWidth={2.25} aria-hidden />}
        label="Baño"
        surface="bath"
      />
      <AmenityCell
        icon={<DoorIcon size={34} />}
        label="Puerta"
        surface="neutral"
      />
    </div>
  );
}
