/**
 * Hook que combina dos señales para decidir si el kiosk debe
 * reducir animaciones:
 *
 * 1. **OS pref** — `prefers-reduced-motion: reduce` del navegador.
 * 2. **Admin flag** — `ai_visual_intensity === 'low'` del brand
 *    contract (cliente puede forzar low-motion mode desde Odoo).
 *
 * Cualquiera de las dos true → reduced motion activo.
 *
 * Uso:
 * ```tsx
 * const reduced = useKioskReducedMotion();
 * <motion.div animate={reduced ? {} : { scale: 1.05 }} />
 * ```
 *
 * NOTA: El hook existente `usePrefersReducedMotion()` sigue
 * funcionando para casos que solo necesitan OS pref. Esta versión
 * es la canónica para componentes nuevos de Fase 1+.
 */

import { useAiVisualIntensity } from '@/src/lib/BrandProvider';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

export function useKioskReducedMotion(): boolean {
  const osPref = usePrefersReducedMotion();
  const aiIntensity = useAiVisualIntensity();
  return osPref || aiIntensity === 'low';
}
