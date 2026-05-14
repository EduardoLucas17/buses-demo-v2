import { Sparkles } from 'lucide-react';
import { formatPen } from '@/src/domain/booking/seatPricing';
import type { CategoryFilter } from '@/src/features/seat-selection/constants';
import {
  isPremiumStyledCategory,
  type SeatCategoryOption,
} from '@/src/features/seat-selection/seatCategories';

type FloorLine = { floorNumber: number; subtitle: string };

function floorTabTitle(n: number): string {
  if (n === 1) return '1.er piso';
  if (n === 2) return '2.º piso';
  return `Piso ${n}`;
}

type Props = {
  activeFloor: number;
  floorsDetail: FloorLine[];
  categoryOptions: SeatCategoryOption[];
  sortedCategoryKeys: string[];
  categoryHighlight: CategoryFilter;
  onFloorChange: (floor: number) => void;
  onToggleCategoryHighlight: (cat: string) => void;
};

/**
 * Selector de piso + resaltar categoría — versión pill horizontal compacta,
 * sin card gris envolvente. Cede protagonismo al chasis del bus.
 */
export function SeatFloorCategoryPanel({
  activeFloor,
  floorsDetail,
  categoryOptions,
  sortedCategoryKeys,
  categoryHighlight,
  onFloorChange,
  onToggleCategoryHighlight,
}: Props) {
  const hasMultipleFloors = floorsDetail.length > 1;
  const showCategoryRow = categoryOptions.length >= 2;

  return (
    <div className="mb-3 mt-6 flex w-full shrink-0 flex-col gap-2 px-1 sm:mb-3.5 sm:mt-8 sm:gap-2.5">
      {hasMultipleFloors ? (
        <div className="inline-flex w-full items-center justify-center">
          <div
            role="tablist"
            aria-label="Piso del bus"
            className="inline-flex w-full max-w-[32rem] items-stretch gap-1 rounded-full border border-outline-variant/20 bg-white p-1 shadow-[0_2px_10px_rgba(26,24,21,0.05)]"
          >
            {floorsDetail.map(d => {
              const active = activeFloor === d.floorNumber;
              return (
                <button
                  key={d.floorNumber}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onFloorChange(d.floorNumber)}
                  className={`flex flex-1 flex-col items-center justify-center rounded-full px-3 py-2 font-headline transition-all active:scale-[0.99] ${
                    active
                      ? 'bg-primary text-on-primary shadow-sm'
                      : 'text-on-surface-variant hover:bg-surface-container-low'
                  }`}
                >
                  <span className="text-sm font-extrabold leading-tight sm:text-base">
                    {floorTabTitle(d.floorNumber)}
                  </span>
                  <span
                    className={`text-[0.68rem] font-medium leading-tight sm:text-xs ${
                      active ? 'text-on-primary/85' : 'text-outline'
                    }`}
                  >
                    {d.subtitle ?? '—'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {showCategoryRow ? (
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {categoryOptions.map(opt => {
            const active = categoryHighlight === opt.key;
            const premium = isPremiumStyledCategory(opt.key);
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => onToggleCategoryHighlight(opt.key)}
                aria-pressed={active}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-headline text-xs font-bold transition-all sm:px-3.5 sm:py-1.5 sm:text-sm ${
                  active
                    ? premium
                      ? 'border-secondary bg-secondary-fixed text-primary'
                      : 'border-primary bg-primary-fixed text-primary'
                    : 'border-outline-variant/30 bg-white text-on-surface-variant hover:border-primary/35'
                }`}
              >
                {premium ? (
                  <Sparkles size={12} className="shrink-0 text-secondary" aria-hidden />
                ) : null}
                <span>{opt.label}</span>
                <span className="font-semibold tabular-nums opacity-75">
                  S/ {formatPen(opt.pricePEN)}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
