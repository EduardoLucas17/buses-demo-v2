import type { Seat } from '@/src/domain/booking/types';
import type { CategoryFilter } from '@/src/features/seat-selection/constants';
import { categoryHighlightRingForSeat, isPremiumLikeVisual } from '@/src/features/seat-selection/seatCategories';

type SeatVisual = 'premium' | 'economy' | 'standard';

function seatVisualVariant(type: string): SeatVisual {
  const t = type.toLowerCase();
  if (isPremiumLikeVisual(t)) return 'premium';
  if (t === 'economy' || t === 'economico' || t.includes('econom')) return 'economy';
  return 'standard';
}

export function getSeatButtonClassName(
  seat: Seat,
  categoryHighlight: CategoryFilter,
  sortedCategoryKeys: string[]
): string {
  const highlightActive =
    categoryHighlight !== null &&
    seat.type === categoryHighlight &&
    seat.status !== 'occupied';

  const rings =
    highlightActive && sortedCategoryKeys.length >= 2
      ? categoryHighlightRingForSeat(seat.type, sortedCategoryKeys)
      : { free: '', selected: '' };

  const ringHighlight =
    highlightActive && seat.status === 'available'
      ? rings.free
      : highlightActive && seat.status === 'selected'
        ? rings.selected
        : '';

  if (seat.status === 'selected') {
    return `seat-selected ${ringHighlight} z-10 scale-[1.01] seat-btn`;
  }
  if (seat.status === 'occupied') {
    return 'seat-occupied cursor-not-allowed';
  }

  const v = seatVisualVariant(seat.type);
  if (v === 'premium') {
    return `seat-premium ${ringHighlight} seat-btn`;
  }
  if (v === 'economy') {
    return `seat-economy ${ringHighlight} seat-btn`;
  }
  return `seat-standard ${ringHighlight} seat-btn`;
}