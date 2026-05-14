import type { Bus, Seat } from '@/src/domain/booking/types';
import { referencePricePenForSeatType } from '@/src/domain/booking/seatPricing';
import { SEAT_TYPE_COPY, SEAT_TYPE_IMAGES } from '@/src/features/seat-selection/constants';

/** Orden estable para mostrar chips de categoría (desconocidos al final por nombre). */
const CATEGORY_SORT_PRIORITY = ['standard', 'economy', 'economico', 'premium', 'vip'];

export function sortSeatCategoryKeys(keys: string[]): string[] {
  return [...keys].sort((a, b) => {
    const la = a.toLowerCase();
    const lb = b.toLowerCase();
    const ia = CATEGORY_SORT_PRIORITY.indexOf(la);
    const ib = CATEGORY_SORT_PRIORITY.indexOf(lb);
    if (ia === -1 && ib === -1) return la.localeCompare(lb);
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  });
}

export function labelForSeatCategory(key: string): string {
  const k = key.toLowerCase();
  if (k === 'standard') return 'Estándar';
  if (k === 'premium' || k === 'vip') return 'VIP';
  if (k === 'economy' || k === 'economico') return 'Económico';
  if (key.length === 0) return 'Asiento';
  return key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, ' ');
}

export function isPremiumStyledCategory(type: string): boolean {
  const t = type.toLowerCase();
  return t === 'premium' || t === 'vip' || t.includes('vip');
}

/** Estilo “dorado” en mapa / badges (no es solo premium de Odoo). */
export function isPremiumLikeVisual(type: string): boolean {
  return isPremiumStyledCategory(type);
}

function busPriceForCategoryKey(key: string, bus: Bus | null): number | undefined {
  if (!bus) return undefined;
  const k = key.toLowerCase();
  if (isPremiumStyledCategory(k) || k === 'premium') return bus.price.premium;
  if (k === 'standard' || k === 'economy' || k === 'economico') return bus.price.standard;
  return undefined;
}

export type SeatCategoryOption = { key: string; label: string; pricePEN: number };

export function buildSeatCategoryOptions(seats: Seat[], bus: Bus | null): SeatCategoryOption[] {
  const types = new Set(seats.map(s => s.type).filter(Boolean));
  const keys = sortSeatCategoryKeys([...types]);
  return keys.map(key => {
    const withPrice = seats.find(s => s.type === key && typeof s.pricePEN === 'number' && Number.isFinite(s.pricePEN));
    let pricePEN = withPrice?.pricePEN;
    if (pricePEN == null) {
      pricePEN = busPriceForCategoryKey(key, bus);
    }
    if (pricePEN == null) {
      pricePEN = referencePricePenForSeatType(key);
    }
    return { key, label: labelForSeatCategory(key), pricePEN };
  });
}

export function getSeatCategoryMeta(type: string): { title: string; description: string; badge: string } {
  const k = type.toLowerCase();
  if (k === 'standard' || k === 'premium') {
    return SEAT_TYPE_COPY[k as 'standard' | 'premium'];
  }
  if (isPremiumStyledCategory(type)) {
    return SEAT_TYPE_COPY.premium;
  }
  const label = labelForSeatCategory(type);
  return {
    title: label,
    description: 'Categoría de asiento en este servicio.',
    badge: label,
  };
}

export function seatCategoryImageUrl(type: string): string {
  return isPremiumLikeVisual(type) ? SEAT_TYPE_IMAGES.premium : SEAT_TYPE_IMAGES.standard;
}

/** Anillo al resaltar categoría en el mapa (índice según orden de `sortedKeys`). */
export function categoryHighlightRingForSeat(type: string, sortedKeys: string[]): { free: string; selected: string } {
  const i = Math.max(0, sortedKeys.indexOf(type));
  if (i <= 0) {
    return {
      free: ' ring-2 ring-primary ring-offset-2 ring-offset-white',
      selected: ' ring-2 ring-amber-500 ring-offset-1',
    };
  }
  if (i === 1) {
    return {
      free: ' ring-2 ring-secondary ring-offset-2 ring-offset-white',
      selected: ' ring-2 ring-amber-500 ring-offset-1',
    };
  }
  return {
    free: ' ring-2 ring-accent ring-offset-2 ring-offset-white',
    selected: ' ring-2 ring-amber-500 ring-offset-1',
  };
}

/** Estilo del botón “Resaltar categoría” (mismo índice que el mapa). */
export function categoryPanelButtonClass(key: string, sortedKeys: string[], isActive: boolean): string {
  const base =
    'flex min-h-[3.25rem] flex-1 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 font-headline text-xs font-bold transition-all sm:min-h-0 sm:py-2.5 sm:text-sm';
  if (!isActive) return `${base} text-on-surface-variant hover:bg-white/80`;
  const i = Math.max(0, sortedKeys.indexOf(key));
  if (i <= 0) return `${base} bg-white text-primary ring-2 ring-primary/30`;
  if (i === 1) return `${base} bg-white text-primary ring-2 ring-secondary/45`;
  return `${base} bg-white text-primary ring-2 ring-accent/55`;
}
