/**
 * Tipos del brand contract servido por Odoo en `/kiosk/api/brand`.
 *
 * Este shape lo define el backend (`rapitech.kiosk.brand.to_api_dict`).
 * Si cambia el backend, actualizar acá + tests.
 */

export type BrandPersonality =
  | 'moqui'
  | 'alegre'
  | 'formal'
  | 'cercano'
  | 'navideno';

export type BrandLocale = 'es-PE' | 'es-MX' | 'es-ES';

export type BrandFontFamily = 'inter' | 'roboto-flex' | 'public-sans';

export type AiVisualIntensity = 'low' | 'medium' | 'high';

export interface BrandBot {
  name: string;
  voice_locale: BrandLocale;
  personality: BrandPersonality;
}

export interface BrandColors {
  primary: string;
  secondary: string;
  tertiary: string;
  neutral: string;
  neutral_variant: string;
  error: string;
}

export interface BrandAssets {
  logo_url: string | null;
  favicon_url: string | null;
  splash_bg: string;
}

export interface BrandTypography {
  family: BrandFontFamily;
}

export interface BrandDensity {
  touch_min_px: number;
  touch_primary_px: number;
}

export interface BrandAttractor {
  dim_night: boolean;
  idle_seconds: number;
}

export interface BrandContract {
  bot: BrandBot;
  colors: BrandColors;
  assets: BrandAssets;
  typography: BrandTypography;
  density: BrandDensity;
  attractor: BrandAttractor;
  ai_visual_intensity: AiVisualIntensity;
  languages: string[];
  /** Canal `bus.bus` Odoo al que el kiosk se suscribe vía
   *  `/longpolling/poll`. Backend push `brand_changed` cuando
   *  admin cambia colores/bot_name → frontend refetch + repaint
   *  en <2s. */
  _bus_channel?: string;
  _company_id?: number;
}
