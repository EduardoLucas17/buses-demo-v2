/**
 * Pequeño helper `cn` (className merge) sin dependencias.
 * Para casos complejos preferimos clsx + tailwind-merge, pero
 * estos primitivos no necesitan tanto: solo concatenar truthy.
 */
export function cn(...inputs: Array<string | undefined | null | false>): string {
  return inputs.filter(Boolean).join(' ');
}
