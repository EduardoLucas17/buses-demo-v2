import { forwardRef, useMemo, type ReactElement, type ReactNode } from 'react';
import { Ban, Bath, Tv } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type { Seat } from '@/src/domain/booking/types';
import type {
  KioskMallaCellNormalized,
  KioskMallaFloorNormalized,
  KioskSeatMallaNormalized,
} from '@/src/domain/booking/seatMapMallaNormalized';
import { formatPen, seatDisplayPricePen } from '@/src/domain/booking/seatPricing';
import { isPremiumStyledCategory } from '@/src/features/seat-selection/seatCategories';
import { KioskRailScrollPanel } from '@/src/features/kiosk/components/KioskRailPickList';
import { BusSeatSvg } from './BusSeatSvg';
import type { SeatSvgVariant } from './BusSeatSvg';
import { BusChassisFrame } from './BusChassisFrame';
import { FirstFloorServicesBlock } from './FirstFloorServicesBlock';
import { BusFrontCabinFiller } from './BusFrontCabinFiller';
import {
  computeMallaMergeSlots,
  isMergeLeader,
  mergeGroup,
  type MergeGroup,
} from '@/src/features/seat-selection/mallaMergeRegions';
const SCROLL_CLASS =
  'scroll-y-touch scroll-y-kiosk-list no-scrollbar relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain pt-2 pr-10 pb-16 sm:pb-20 [-webkit-overflow-scrolling:touch]';

/** Misma huella que el bloque del asiento (BusSeatSvg + precio), para TV/WC/escalera/pasillo. */
const MALLA_CELL_OUTER = 'mx-auto w-[min(100%,3.75rem)] sm:w-[min(100%,3.9rem)]';

const MALLA_ICON =
  '[width:clamp(1.35rem,6.2vw,2.35rem)] [height:clamp(1.35rem,6.2vw,2.35rem)] shrink-0';

/**
 * Superficies de amenidades via CSS vars (--app-amenity-*) en index.css.
 * Permiten override desde el theme dinámico backend.
 */
const STAIRS_SURFACE =
  '[background-color:var(--app-amenity-stairs-bg)] [color:var(--app-amenity-stairs-text)]';
const STAIRS_MERGED_FRAME =
  `${STAIRS_SURFACE} ring-1 ring-inset [--tw-ring-color:var(--app-amenity-stairs-ring)]`;

const BATH_SURFACE =
  '[background-color:var(--app-amenity-bath-bg)] [color:var(--app-amenity-bath-text)]';
const BATH_MERGED_FRAME =
  `${BATH_SURFACE} ring-1 ring-inset [--tw-ring-color:var(--app-amenity-bath-ring)]`;

const MALLA_ICON_MERGED =
  '[width:clamp(1.75rem,8vw,3.25rem)] [height:clamp(1.75rem,8vw,3.25rem)] shrink-0';

const TD_PAD = 'p-[clamp(0.06rem,0.5vw,0.14rem)] align-bottom';

/** Tarjeta interior: misma proporción 7:8 que el SVG del asiento. */
function MallaAmenityCard({
  children,
  className = '',
  ariaLabel,
}: {
  children: ReactNode;
  className?: string;
  ariaLabel: string;
}) {
  return (
    <div
      className={`flex aspect-[7/8] w-full flex-col items-center justify-center rounded-lg ring-1 ring-inset ring-outline-variant/20 sm:rounded-xl ${className}`}
      aria-label={ariaLabel}
      role="img"
    >
      {children}
    </div>
  );
}

function StairsGlyph({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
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

type Props = {
  seatMapMalla: KioskSeatMallaNormalized;
  activeFloor: number;
  /** Mínimo PEN del piso activo (precio “base”); solo se muestra texto bajo el asiento si el precio difiere. */
  floorBasePricePen: number | null;
  seatsById: Map<string, Seat>;
  getSeatClassName: (seat: Seat) => string;
  onSeatClick: (seat: Seat) => void;
  onSeatPointerDown: (seatId: string) => void;
  onSeatPointerEnd: () => void;
  voiceHighlightSeatIds?: ReadonlySet<string>;
};

export const SeatMapMallaScrollArea = forwardRef<HTMLDivElement, Props>(function SeatMapMallaScrollArea(
  {
    seatMapMalla,
    activeFloor,
    floorBasePricePen,
    seatsById,
    getSeatClassName,
    onSeatClick,
    onSeatPointerDown,
    onSeatPointerEnd,
    voiceHighlightSeatIds,
  },
  ref
) {
  const floorPayload: KioskMallaFloorNormalized | undefined = seatMapMalla.floors.find(
    f => f.floorKey === activeFloor
  );

  const mergeLayout = useMemo(() => {
    if (!floorPayload?.tableRows?.length) return null;
    try {
      return computeMallaMergeSlots(floorPayload.tableRows);
    } catch (e) {
      console.error('[malla merge] computeMallaMergeSlots failed', e);
      return null;
    }
  }, [floorPayload]);

  const isFirstFloor = activeFloor === 1;

  /**
   * Cuando el piso 1 tiene menos filas que los pisos superiores (clásico bus
   * de dos plantas: la cabina y la puerta se comen las primeras filas), el
   * chasis queda mucho más corto y la pantalla muestra vacío feo abajo.
   * Calculamos la diferencia contra el piso más grande para rellenar el
   * frente con un placeholder "Cabina del conductor".
   */
  const currentFloorRowCount = floorPayload?.tableRows?.length ?? 0;
  const largestFloorRowCount = seatMapMalla.floors.reduce(
    (max, fl) => Math.max(max, fl.tableRows?.length ?? 0),
    0
  );
  const frontCabinFillerRows = isFirstFloor
    ? Math.max(0, largestFloorRowCount - currentFloorRowCount)
    : 0;

  const renderSeatButton = (seat: Seat, opts: { forceOccupied?: boolean; pricePEN?: number }) => {
    const occupied = opts.forceOccupied || seat.status === 'occupied';
    const hinted = voiceHighlightSeatIds?.has(seat.id) ?? false;
    const isPremium = isPremiumStyledCategory(seat.type);
    const shownPen = seatDisplayPricePen(seat);
    const base = floorBasePricePen;
    const priceDiffers =
      base != null &&
      Number.isFinite(base) &&
      Number.isFinite(shownPen) &&
      Math.abs(shownPen - base) > 0.005;

    let svgVariant: SeatSvgVariant = 'standard';
    if (occupied) svgVariant = 'occupied';
    else if (seat.status === 'selected') svgVariant = 'selected';
    else if (isPremium) svgVariant = 'premium';

    return (
      <button
        key={seat.id}
        type="button"
        data-seat-id={seat.id}
        style={{ touchAction: 'manipulation' }}
        onClick={() => !occupied && onSeatClick(seat)}
        onPointerDown={() => !occupied && onSeatPointerDown(seat.id)}
        onPointerUp={onSeatPointerEnd}
        onPointerLeave={onSeatPointerEnd}
        onPointerCancel={onSeatPointerEnd}
        disabled={occupied}
        className={`relative flex w-full min-w-0 max-w-none flex-col items-center gap-[2px] transition-transform duration-150 active:scale-95 ${
          occupied ? 'cursor-not-allowed opacity-70' : ''
        } ${
          hinted ? 'z-[2] drop-shadow-[0_0_8px_rgba(217,119,6,0.55)] motion-safe:animate-pulse' : ''
        }`}
        aria-label={
          occupied
            ? `Asiento ${seat.id} ocupado`
            : priceDiffers
              ? `Asiento ${seat.id}, S/ ${formatPen(shownPen)}`
              : `Asiento ${seat.id}`
        }
      >
        {/* SVG del asiento — aspect 7:8 */}
        <div className="aspect-[7/8] w-full">
          <BusSeatSvg
            variant={svgVariant}
            label={String(seat.id)}
            showSparkle={isPremium && !occupied}
            personOnly={occupied}
          />
        </div>
        {/* Solo si el precio difiere del mínimo del piso — estilo ámbar tipo tarifa especial */}
        {!occupied && priceDiffers ? (
          <span className="w-full truncate text-center font-sans text-[clamp(0.42rem,1.7vw,0.62rem)] font-semibold leading-none text-amber-700">
            S/ {formatPen(shownPen)}
          </span>
        ) : null}
      </button>
    );
  };

  function renderMergedAmenity(kind: MergeGroup) {
    const icon =
      kind === 'stairs' ? (
        <StairsGlyph className={`${MALLA_ICON_MERGED} text-current`} />
      ) : (
        <Bath className={`${MALLA_ICON_MERGED} text-current`} strokeWidth={2.25} aria-hidden />
      );
    const label = kind === 'stairs' ? 'Escalera' : 'Servicio higiénico';
    const surface = kind === 'stairs' ? STAIRS_MERGED_FRAME : BATH_MERGED_FRAME;
    return (
      <div className="flex h-full min-h-0 w-full flex-col justify-center py-0.5">
        <div
          className={`flex flex-1 items-center justify-center rounded-lg sm:rounded-xl ${
            kind === 'bathroom'
              ? 'min-h-[clamp(3rem,14vw,7.5rem)]'
              : 'min-h-[clamp(4.25rem,22vw,12rem)]'
          } ${surface}`}
          role="img"
          aria-label={label}
        >
          {icon}
        </div>
      </div>
    );
  }

  const renderOneTableCell = (
    cell: KioskMallaCellNormalized | null,
    idx: number,
    reactKey: string
  ): ReactElement | null => {
    if (cell == null) {
      return (
        <td key={reactKey} className={TD_PAD}>
          <div className={MALLA_CELL_OUTER}>
            <div className="aspect-[7/8] w-full opacity-0" aria-hidden />
          </div>
        </td>
      );
    }

    if (cell.isHole) {
      return (
        <td key={reactKey} className={TD_PAD}>
          <div className={MALLA_CELL_OUTER}>
            <div className="aspect-[7/8] w-full opacity-0" aria-hidden />
          </div>
        </td>
      );
    }

    if (cell.stairContinuation) {
      return (
        <td key={reactKey} className={TD_PAD}>
          <div className={MALLA_CELL_OUTER}>
            <MallaAmenityCard className={STAIRS_SURFACE} ariaLabel="Escalera">
              <StairsGlyph className={`${MALLA_ICON} text-current`} />
            </MallaAmenityCard>
          </div>
        </td>
      );
    }

    const ds = cell.dashboard_seat;
    const seatNum =
      ds && ds.seat_number != null
        ? String(ds.seat_number).trim()
        : (cell.seatNum ?? '').trim();

    if (cell.isSeat && ds && seatNum) {
      const seat = seatsById.get(seatNum);
      const booked = Boolean(ds.booked);
      const pricePen =
        ds.price != null && Number.isFinite(Number(ds.price))
          ? Number(ds.price)
          : seat?.pricePEN ?? 0;
      if (seat) {
        const merged: Seat = {
          ...seat,
          pricePEN: Number.isFinite(pricePen) ? pricePen : seat.pricePEN,
          status: booked ? 'occupied' : seat.status === 'selected' ? 'selected' : 'available',
        };
        return (
          <td key={reactKey} className={TD_PAD}>
            <div className={MALLA_CELL_OUTER}>
              {renderSeatButton(merged, { forceOccupied: booked, pricePEN: pricePen })}
            </div>
          </td>
        );
      }
      return (
        <td key={reactKey} className={TD_PAD}>
          <div className={MALLA_CELL_OUTER}>
            <MallaAmenityCard className="bg-surface-container-high" ariaLabel={`Asiento ${seatNum}`}>
              <span className="font-headline text-[clamp(0.65rem,2.8vw,1rem)] font-black tabular-nums text-outline">
                {seatNum || '—'}
              </span>
            </MallaAmenityCard>
          </div>
        </td>
      );
    }

    if (cell.isSeat && !ds && seatNum) {
      return (
        <td key={reactKey} className={TD_PAD}>
          <div className={MALLA_CELL_OUTER}>
            <MallaAmenityCard className="bg-outline-variant/15 opacity-85" ariaLabel={`Asiento ${seatNum}`}>
              <span className="font-headline text-[clamp(0.65rem,2.8vw,1rem)] font-black tabular-nums text-outline">
                {seatNum}
              </span>
            </MallaAmenityCard>
          </div>
        </td>
      );
    }

    const ctRaw = cell.cellType || '';
    const ct = mergeGroup(cell) === 'bathroom' ? 'bathroom' : ctRaw;

    if (ctRaw === 'empty') {
      return (
        <td key={reactKey} className={TD_PAD}>
          <div className={MALLA_CELL_OUTER}>
            <div className="aspect-[7/8] w-full rounded-lg bg-outline-variant/5 ring-1 ring-inset ring-outline-variant/10 sm:rounded-xl" aria-hidden />
          </div>
        </td>
      );
    }

    if (ctRaw === 'aisle') {
      return (
        <td key={reactKey} className={TD_PAD}>
          <div className={MALLA_CELL_OUTER}>
            <MallaAmenityCard className="bg-outline-variant/10" ariaLabel="Pasillo">
              <span className="h-[42%] w-[3px] shrink-0 rounded-full bg-outline-variant/40 sm:w-1" />
            </MallaAmenityCard>
          </div>
        </td>
      );
    }

    const specialMeta: Record<string, { bg: string; label: string; node: ReactNode }> = {
      bathroom: {
        bg: BATH_SURFACE,
        label: 'Servicio higiénico',
        node: <Bath className={`${MALLA_ICON} text-current`} strokeWidth={2.25} aria-hidden />,
      },
      television: {
        bg: 'bg-slate-50/90 ring-1 ring-inset ring-slate-200/40',
        label: 'Pantalla',
        node: <Tv className={`${MALLA_ICON} text-primary`} strokeWidth={2.25} aria-hidden />,
      },
      stairs: {
        bg: STAIRS_SURFACE,
        label: 'Escalera',
        node: <StairsGlyph className={`${MALLA_ICON} text-current`} />,
      },
      blocked: {
        bg: 'bg-red-50/90 ring-1 ring-inset ring-red-200/35',
        label: 'No disponible',
        node: <Ban className={`${MALLA_ICON} text-red-600`} strokeWidth={2.25} aria-hidden />,
      },
    };

    const special = specialMeta[ct];
    if (special) {
      return (
        <td key={reactKey} className={TD_PAD}>
          <div className={MALLA_CELL_OUTER}>
            <MallaAmenityCard className={special.bg} ariaLabel={special.label}>
              {special.node}
            </MallaAmenityCard>
          </div>
        </td>
      );
    }

    return (
      <td key={reactKey} className={TD_PAD}>
        <div className={MALLA_CELL_OUTER}>
          <MallaAmenityCard className="bg-surface-container text-[clamp(0.45rem,1.8vw,0.62rem)]" ariaLabel={ct}>
            <span className="max-w-full truncate px-0.5 text-center font-headline font-bold uppercase tracking-tight text-outline">
              {ct}
            </span>
          </MallaAmenityCard>
        </div>
      </td>
    );
  };

  const legacy = floorPayload?.legacy;

  return (
    <KioskRailScrollPanel
      ref={ref}
      frame="plain"
      showFadeHint={false}
      scrollAriaLabel="Mapa de asientos"
      shellClassName="min-h-0 min-w-0 flex-1 basis-0"
      scrollAreaClassName={SCROLL_CLASS}
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={activeFloor}
          initial={{ opacity: 0.35, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0.35 }}
          transition={{ duration: 0.2 }}
          className="mx-auto flex w-full min-w-0 max-w-[min(100%,36rem)] flex-col gap-3 px-0 pb-2 sm:max-w-[min(100%,42rem)]"
        >
          {floorPayload?.tableRows && floorPayload.tableRows.length > 0 ? (
            <BusChassisFrame
              floor={activeFloor}
              isFirstFloor={isFirstFloor}
              title={activeFloor === 1 ? '1.er piso' : activeFloor === 2 ? '2.º piso' : `Piso ${activeFloor}`}
            >
              {isFirstFloor ? <BusFrontCabinFiller rows={frontCabinFillerRows} /> : null}
              {isFirstFloor ? <FirstFloorServicesBlock /> : null}
              <table className="w-full border-separate border-spacing-[clamp(0.06rem,0.5vw,0.14rem)] table-fixed">
                <tbody>
                  {mergeLayout &&
                  mergeLayout.grid.length === floorPayload.tableRows.length &&
                  mergeLayout.slots.length === mergeLayout.grid.length
                    ? mergeLayout.grid.map((rowCells, rowIdx) => (
                        <tr key={`${activeFloor}-${rowIdx}-${floorPayload.tableRows[rowIdx]?.key ?? rowIdx}`}>
                          {rowCells.map((cell, colIdx) => {
                            const slot = mergeLayout.slots[rowIdx]?.[colIdx];
                            if (slot === 'omit') return null;
                            const rk = `${activeFloor}-${floorPayload.tableRows[rowIdx]?.key ?? rowIdx}-${colIdx}`;
                            if (slot === 'hide') {
                              return (
                                <td key={`${rk}-hide`} className={TD_PAD}>
                                  <div className={MALLA_CELL_OUTER}>
                                    <div className="aspect-[7/8] w-full opacity-0" aria-hidden />
                                  </div>
                                </td>
                              );
                            }
                            const leader = isMergeLeader(slot) ? slot : null;
                            if (leader && cell) {
                              const mg = mergeGroup(cell);
                              if (mg === 'stairs' || mg === 'bathroom') {
                                return (
                                  <td
                                    key={`${rk}-merged`}
                                    rowSpan={leader.rowspan}
                                    colSpan={leader.colspan}
                                    className={TD_PAD}
                                  >
                                    {renderMergedAmenity(mg)}
                                  </td>
                                );
                              }
                            }
                            return renderOneTableCell(cell, colIdx, rk);
                          })}
                        </tr>
                      ))
                    : floorPayload.tableRows.map((tr, rowIdx) => (
                        <tr key={`${activeFloor}-${rowIdx}-${tr.key}`}>
                          {tr.cells.map((c, colIdx) =>
                            renderOneTableCell(c, colIdx, `${activeFloor}-${rowIdx}-${tr.key}-${colIdx}`)
                          )}
                        </tr>
                      ))}
                </tbody>
              </table>
            </BusChassisFrame>
          ) : null}

          {legacy?.seats?.length ? (
            <div className="flex flex-wrap justify-center gap-2 px-1 py-2">
              {legacy.seats.map(ls => {
                const sn = String(ls.seat_number ?? '').trim();
                const seat = seatsById.get(sn);
                const booked = Boolean(ls.booked);
                const pricePen =
                  ls.price != null && Number.isFinite(Number(ls.price))
                    ? Number(ls.price)
                    : seat?.pricePEN ?? 0;
                if (!seat) {
                  return (
                    <div
                      key={sn}
                      className="flex min-h-[3rem] min-w-[3rem] items-center justify-center rounded-xl bg-surface-container-high text-xs font-bold text-outline ring-1 ring-outline-variant/20"
                    >
                      {sn || '?'}
                    </div>
                  );
                }
                const merged: Seat = {
                  ...seat,
                  pricePEN: Number.isFinite(pricePen) ? pricePen : seat.pricePEN,
                  status: booked ? 'occupied' : seat.status === 'selected' ? 'selected' : 'available',
                };
                return (
                  <div key={sn} className="w-[min(22%,4.75rem)] sm:w-[min(20%,3.75rem)]">
                    {renderSeatButton(merged, { forceOccupied: booked, pricePEN: pricePen })}
                  </div>
                );
              })}
            </div>
          ) : null}

          {!floorPayload?.tableRows?.length && !legacy?.seats?.length ? (
            <p className="text-center text-sm text-outline">Sin datos de planta para este piso.</p>
          ) : null}
        </motion.div>
      </AnimatePresence>
    </KioskRailScrollPanel>
  );
});