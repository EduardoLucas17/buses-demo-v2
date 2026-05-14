/** Referencia visual ilustrativa (no es el bus real). */
export const SEAT_TYPE_IMAGES = {
  standard:
    'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=900&q=80',
  premium:
    'https://images.unsplash.com/photo-1526738549149-8e07e6c11788?auto=format&fit=crop&w=900&q=80',
} as const;

export const SEAT_TYPE_COPY: Record<
  'standard' | 'premium',
  { title: string; description: string; badge: string }
> = {
  standard: {
    title: 'Estándar',
    description: 'Reclinación estándar, USB y climatización.',
    badge: 'Estándar',
  },
  premium: {
    title: 'VIP',
    description: 'Más espacio y confort para viajes largos.',
    badge: 'VIP',
  },
};

/** Tiempo de pulsación para abrir el detalle del asiento (ms). */
export const SEAT_LONG_PRESS_MS = 520;

/** Categoría activa al resaltar en el mapa (`null` = sin resaltar). */
export type CategoryFilter = string | null;
