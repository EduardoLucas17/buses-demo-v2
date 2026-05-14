/**
 * BrandProvider — context React que distribuye el brand contract
 * a toda la app + monta los tokens M3 en CSS custom properties.
 *
 * Uso:
 *
 * ```tsx
 * <BrandProvider baseUrl="https://odoo.rapi.tech">
 *   <App />
 * </BrandProvider>
 * ```
 *
 * Componentes hijos consumen vía `useBrand()`.
 *
 * Side effects al montar:
 * 1. fetch `/kiosk/api/brand` (con cache + fallback).
 * 2. expande 6 key colors → 27 roles M3.
 * 3. setea CSS vars en `:root`.
 * 4. setea `--touch-min-px` y `--touch-primary-px` desde density.
 * 5. setea `--ai-visual-intensity` para gates de animaciones.
 *
 * Tailwind v4 `@theme` recoge las CSS vars automáticamente — los
 * componentes pueden usar `bg-primary text-on-primary` etc.
 */

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from 'react';

import { applyM3RoleMapToRoot, expandKeyColorsToM3 } from './m3-color';
import { BRAND_DEFAULTS } from './brandDefaults';
import type { BrandContract } from './brandTypes';
import { useBrandContract } from './useBrandContract';
import { useBrandPushChannel } from './useBrandPushChannel';

interface BrandContextValue {
  brand: BrandContract;
}

const BrandContext = createContext<BrandContextValue>({
  brand: BRAND_DEFAULTS,
});

interface BrandProviderProps {
  children: ReactNode;
  /**
   * URL base de Odoo. Si vacía, fetch hace `/kiosk/api/brand`
   * relativo (asume mismo origen vía proxy Vite).
   */
  baseUrl?: string;
  /**
   * Para tests / Storybook: pasa un brand contract estático
   * y skip-fetch.
   */
  override?: BrandContract;
}

export function BrandProvider({
  children,
  baseUrl = '',
  override,
}: BrandProviderProps) {
  const fetched = useBrandContract(baseUrl);
  const brand = override ?? fetched;

  // Push real-time vía bus.bus longpoll. Cuando admin cambia
  // colors/bot_name en Odoo → push instantáneo → refetch + repaint
  // <2s. SWR poll de 10s en useBrandContract es backup.
  useBrandPushChannel(brand._bus_channel ?? null, baseUrl);

  // Aplica tokens M3 al :root cada vez que el brand cambie.
  useEffect(() => {
    const map = expandKeyColorsToM3(brand.colors, 'light');
    applyM3RoleMapToRoot(map);

    const root = document.documentElement;
    root.style.setProperty(
      '--touch-min-px',
      `${brand.density.touch_min_px}px`,
    );
    root.style.setProperty(
      '--touch-primary-px',
      `${brand.density.touch_primary_px}px`,
    );
    root.style.setProperty('--splash-bg', brand.assets.splash_bg);
    root.dataset.aiVisualIntensity = brand.ai_visual_intensity;
    root.dataset.botPersonality = brand.bot.personality;

    // Cache para que el splash window de Electron del PRÓXIMO boot
    // pueda hidratarse instant con logo + bg del cliente (sin
    // esperar fetch). El splash.html lee este key al cargar.
    try {
      const splashCache = {
        splash_bg: brand.assets.splash_bg,
        logo_url: brand.assets.logo_url,
      };
      localStorage.setItem(
        'rapitech.kiosk.splash.v1',
        JSON.stringify(splashCache),
      );
    } catch {
      /* localStorage no disponible — silencioso */
    }
  }, [brand]);

  const value = useMemo<BrandContextValue>(() => ({ brand }), [brand]);

  return (
    <BrandContext.Provider value={value}>{children}</BrandContext.Provider>
  );
}

/**
 * Hook para consumir el brand desde cualquier componente.
 */
export function useBrand(): BrandContract {
  return useContext(BrandContext).brand;
}

/**
 * Helpers de conveniencia para componentes que solo necesitan una
 * porción del brand.
 */
export function useBotName(): string {
  return useBrand().bot.name;
}

export function useBrandColors(): BrandContract['colors'] {
  return useBrand().colors;
}

export function useAiVisualIntensity(): BrandContract['ai_visual_intensity'] {
  return useBrand().ai_visual_intensity;
}
