import type { ReactNode } from 'react';
import { Wifi, Wind, PlugZap, Bath, MonitorPlay } from 'lucide-react';

export const AMENITY_ICONS: Record<string, ReactNode> = {
  wifi: <Wifi className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden />,
  ac: <Wind className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden />,
  usb: <PlugZap className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden />,
  bathroom: <Bath className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden />,
  entertainment: <MonitorPlay className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden />,
};

export const AMENITY_LABELS: Record<string, string> = {
  wifi: 'Wi‑Fi',
  ac: 'A/C',
  usb: 'USB',
  bathroom: 'Baños',
  entertainment: 'Entretenimiento',
};

/** Amenidades desde Odoo suelen ser nombres libres; resolvemos icono si encaja y mostramos el texto real. */
export function resolveAmenity(raw: string): { icon: ReactNode | null; label: string } {
  const label = raw.trim() || raw;
  const n = label.toLowerCase();

  if (n.includes('wifi') || n.includes('wi-fi') || n.includes('wi‑fi')) {
    return { icon: AMENITY_ICONS.wifi, label: AMENITY_LABELS.wifi };
  }
  if (
    n.includes('climat') ||
    n.includes('aire acond') ||
    n === 'ac' ||
    n.includes(' a/c') ||
    n.startsWith('a/c')
  ) {
    return { icon: AMENITY_ICONS.ac, label: AMENITY_LABELS.ac };
  }
  if (n.includes('usb') || n.includes('enchufe') || n.includes('toma')) {
    return { icon: AMENITY_ICONS.usb, label: AMENITY_LABELS.usb };
  }
  if (n.includes('baño') || n.includes('sanitario') || n.includes('servicio hig')) {
    return { icon: AMENITY_ICONS.bathroom, label: label };
  }
  if (n.includes('tv') || n.includes('entreten') || n.includes('pantalla')) {
    return { icon: AMENITY_ICONS.entertainment, label: AMENITY_LABELS.entertainment };
  }

  const key = n.replace(/[^a-z0-9]+/g, '');
  if (key && AMENITY_ICONS[key]) {
    return { icon: AMENITY_ICONS[key], label: AMENITY_LABELS[key] ?? label };
  }

  return { icon: null, label };
}
