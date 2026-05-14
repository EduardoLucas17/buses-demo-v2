type FloorHint = { floor: number; text: string };

type Props = {
  activeFloor: number;
  /** Si hay datos del API (plano por piso). */
  hasStructuredMap: boolean;
  /** Texto por piso (p. ej. total de asientos). */
  floorHints?: FloorHint[];
};

export function SeatMapSubheader({ activeFloor, hasStructuredMap, floorHints }: Props) {
  const active = floorHints?.find(h => h.floor === activeFloor);

  if (!hasStructuredMap) {
    return (
      <div className="mb-2 flex w-full shrink-0 flex-col gap-0.5 px-0.5 sm:mb-2.5 sm:flex-row sm:items-center sm:justify-between">
        <p className="font-sans text-[10px] font-bold uppercase tracking-[0.2em] text-outline sm:text-[11px]">
          Plano del bus
        </p>
        <p className="text-xs text-on-surface-variant sm:text-[10px]">
          Cargando disposición desde el sistema…
        </p>
      </div>
    );
  }

  return (
    <div className="mb-2 flex w-full shrink-0 flex-col gap-0.5 px-0.5 sm:mb-2.5 sm:flex-row sm:items-center sm:justify-between">
      <p className="font-sans text-[10px] font-bold uppercase tracking-[0.2em] text-outline sm:text-[11px]">
        {floorHints && floorHints.length > 1 ? 'Bus de dos pisos' : 'Bus'} · frente arriba
      </p>
      <p className="text-xs text-on-surface-variant sm:text-[10px]">
        {active?.text ?? `Piso ${activeFloor}`}
      </p>
    </div>
  );
}
