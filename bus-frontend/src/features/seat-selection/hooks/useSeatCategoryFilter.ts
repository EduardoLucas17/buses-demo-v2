import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Bus, Seat } from '@/src/domain/booking/types';
import { isStairSeatId } from '@/src/domain/booking/seatMapIdentity';
import type { CategoryFilter } from '@/src/features/seat-selection/constants';
import {
  buildSeatCategoryOptions,
  isPremiumStyledCategory,
} from '@/src/features/seat-selection/seatCategories';

/**
 * Filtro de categorías del mapa de asientos: construye opciones a
 * partir del bus seleccionado, expone el highlight actual y el toggle,
 * y auto-limpia el highlight cuando ya no es válido (menos de 2 opciones
 * o la categoría highlight desapareció).
 *
 * Extraído de `SeatSelection.tsx` como parte de la continuación de H6
 * del audit ruflo.
 */
export interface UseSeatCategoryFilterResult {
  categoryOptions: ReturnType<typeof buildSeatCategoryOptions>;
  sortedCategoryKeys: string[];
  legendCategories: {
    label: string;
    variant: 'default' | 'premium' | 'economy';
  }[];
  categoryHighlight: CategoryFilter;
  toggleCategoryHighlight: (cat: string) => void;
  /** Forzar un highlight específico (p. ej. desde voz). */
  setCategoryHighlight: (cat: CategoryFilter) => void;
}

export function useSeatCategoryFilter(params: {
  seats: Seat[];
  selectedBus: Bus | null;
}): UseSeatCategoryFilterResult {
  const { seats, selectedBus } = params;

  const categoryOptions = useMemo(() => {
    const bookable = seats.filter(s => !isStairSeatId(s.id));
    return buildSeatCategoryOptions(bookable, selectedBus);
  }, [seats, selectedBus]);

  const sortedCategoryKeys = useMemo(
    () => categoryOptions.map(o => o.key),
    [categoryOptions]
  );

  const legendCategories = useMemo(() => {
    return categoryOptions.map(o => {
      const k = o.key.toLowerCase();
      let variant: 'default' | 'premium' | 'economy' = 'default';
      if (isPremiumStyledCategory(o.key)) variant = 'premium';
      else if (k.includes('econom')) variant = 'economy';
      return { label: o.label, variant };
    });
  }, [categoryOptions]);

  const [categoryHighlight, setCategoryHighlight] = useState<CategoryFilter>(null);

  /** Con una sola categoría el highlight no discrimina nada — apagalo. */
  useEffect(() => {
    if (categoryOptions.length < 2 && categoryHighlight !== null) {
      setCategoryHighlight(null);
    }
  }, [categoryOptions.length, categoryHighlight]);

  /** Si la categoría marcada ya no está en la lista (cambio de bus), limpia. */
  useEffect(() => {
    if (categoryHighlight != null && !sortedCategoryKeys.includes(categoryHighlight)) {
      setCategoryHighlight(null);
    }
  }, [sortedCategoryKeys, categoryHighlight]);

  const toggleCategoryHighlight = useCallback((cat: string) => {
    setCategoryHighlight(prev => (prev === cat ? null : cat));
  }, []);

  return {
    categoryOptions,
    sortedCategoryKeys,
    legendCategories,
    categoryHighlight,
    toggleCategoryHighlight,
    setCategoryHighlight,
  };
}
