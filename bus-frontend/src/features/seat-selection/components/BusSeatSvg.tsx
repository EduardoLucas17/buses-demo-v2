/**
 * BusSeatSvg — SVG inline del asiento del bus (vista top-down).
 *
 * Orientación: el frente del bus está ARRIBA, así que los asientos miran
 * hacia arriba (respaldo al sur, cojín al norte). Los pasajeros "ven" hacia
 * el parabrisas.
 *
 * Variantes:
 *  - standard: verde marca (#019120)
 *  - premium:  ámbar cálido (acento premium)
 *  - economy:  gris frío
 *  - selected: ámbar dorado (#FEB800) — selección del usuario
 *  - occupied: gris desaturado con silueta de persona
 */

export type SeatSvgVariant = 'standard' | 'premium' | 'economy' | 'occupied' | 'selected';

interface BusSeatSvgProps {
  variant: SeatSvgVariant;
  label?: string;
  showSparkle?: boolean;
  /** Si true muestra solo el icono de persona sin número (ocupado visual) */
  personOnly?: boolean;
}

const COLORS: Record<
  SeatSvgVariant,
  {
    cushion: string;
    backrest: string;
    armrest: string;
    stroke: string;
    text: string;
    accent: string;
  }
> = {
  // Colores via CSS vars (--app-seat-*-*) definidas en index.css.
  // Permiten override desde el theme dinámico backend (rapitech.theme).
  standard: {
    cushion: 'var(--app-seat-standard-cushion)',
    backrest: 'var(--app-seat-standard-backrest)',
    armrest: 'var(--app-seat-standard-armrest)',
    stroke: 'var(--app-seat-standard-stroke)',
    text: 'var(--app-seat-standard-stroke)',
    accent: 'var(--app-seat-standard-accent)',
  },
  premium: {
    cushion: 'var(--app-seat-premium-cushion)',
    backrest: 'var(--app-seat-premium-backrest)',
    armrest: 'var(--app-seat-premium-armrest)',
    stroke: 'var(--app-seat-premium-accent)',
    text: 'var(--app-seat-premium-stroke)',
    accent: 'var(--app-seat-premium-accent)',
  },
  economy: {
    cushion: 'var(--app-seat-economy-cushion)',
    backrest: 'var(--app-seat-economy-backrest)',
    armrest: 'var(--app-seat-economy-armrest)',
    stroke: 'var(--app-seat-economy-stroke)',
    text: 'var(--app-seat-economy-accent)',
    accent: 'var(--app-seat-economy-stroke)',
  },
  occupied: {
    cushion: 'var(--app-seat-occupied-cushion)',
    backrest: 'var(--app-seat-occupied-backrest)',
    armrest: 'var(--app-seat-occupied-armrest)',
    stroke: 'var(--app-seat-occupied-stroke)',
    text: 'var(--app-seat-occupied-stroke)',
    accent: 'var(--app-seat-occupied-stroke)',
  },
  selected: {
    cushion: 'var(--app-seat-selected-cushion)',
    backrest: 'var(--app-seat-selected-backrest)',
    armrest: 'var(--app-seat-selected-armrest)',
    stroke: 'var(--app-seat-selected-stroke)',
    text: 'var(--app-seat-selected-stroke)',
    accent: 'var(--app-seat-selected-accent)',
  },
};

export function BusSeatSvg({ variant, label, showSparkle, personOnly }: BusSeatSvgProps) {
  const c = COLORS[variant];
  const isSelected = variant === 'selected';
  const strokeW = isSelected ? 2.4 : 1.8;

  return (
    <svg
      viewBox="0 0 56 64"
      xmlns="http://www.w3.org/2000/svg"
      className="h-full w-full"
      aria-hidden
    >
      {/* Chasis del asiento — rotado 180° alrededor del centro (28, 32) para
          que el respaldo quede al sur y el cojín al norte (pasajero mirando
          hacia el frente del bus, que está arriba del mapa). */}
      <g transform="rotate(180 28 32)">
        {/* Respaldo (ahora al sur del icono) */}
        <rect
          x="7"
          y="3"
          width="42"
          height="16"
          rx="6"
          fill={c.backrest}
          stroke={c.stroke}
          strokeWidth={strokeW}
        />

        {/* Reposabrazos izquierdo */}
        <rect
          x="3"
          y="22"
          width="7"
          height="32"
          rx="3"
          fill={c.armrest}
          stroke={c.stroke}
          strokeWidth={strokeW * 0.85}
        />
        {/* Reposabrazos derecho */}
        <rect
          x="46"
          y="22"
          width="7"
          height="32"
          rx="3"
          fill={c.armrest}
          stroke={c.stroke}
          strokeWidth={strokeW * 0.85}
        />

        {/* Cojín principal (ahora al norte) */}
        <rect
          x="10"
          y="20"
          width="36"
          height="38"
          rx="7"
          fill={c.cushion}
          stroke={c.stroke}
          strokeWidth={strokeW}
        />

        {/* Línea sutil que separa respaldo del cojín */}
        <line
          x1="13"
          y1="24"
          x2="43"
          y2="24"
          stroke={c.accent}
          strokeWidth="0.8"
          opacity="0.4"
          strokeLinecap="round"
        />
      </g>

      {/* Contenido: persona (ocupado) o número — no rotado para legibilidad */}
      {personOnly || variant === 'occupied' ? (
        <g>
          {/* Silueta persona */}
          <circle cx="28" cy="36" r="5.5" fill={c.stroke} opacity="0.55" />
          <path
            d="M17 54 Q28 44 39 54 L39 58 L17 58 Z"
            fill={c.stroke}
            opacity="0.45"
          />
        </g>
      ) : (
        <>
          {/* Número del asiento — bien legible */}
          <text
            x="28"
            y={showSparkle ? '25' : '27'}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize={label && label.length > 2 ? '13' : '15'}
            fontWeight="900"
            fontFamily="Poppins, system-ui, sans-serif"
            fill={c.text}
            letterSpacing="-0.5"
          >
            {label}
          </text>
          {showSparkle && (
            <text
              x="28"
              y="53"
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize="10"
              fill={c.accent}
            >
              ✦
            </text>
          )}
        </>
      )}

      {/* Indicador de selección (punto) */}
      {isSelected && (
        <circle
          cx="48"
          cy="8"
          r="4.5"
          fill="#1A1815"
          stroke="#FFFFFF"
          strokeWidth="1.5"
        />
      )}
    </svg>
  );
}
