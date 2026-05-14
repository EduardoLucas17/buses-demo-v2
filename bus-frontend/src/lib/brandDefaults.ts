/**
 * Defaults bundleados — frontend nunca queda sin brand.
 *
 * Si la fetch a `/kiosk/api/brand` falla (offline boot, red caída,
 * Odoo down), el `BrandProvider` monta estos valores y el kiosk
 * arranca con identidad Rumi/amarillo/violeta.
 *
 * Estos valores DEBEN coincidir con el `default_api_dict()` del
 * backend Odoo (`rapitech.kiosk.brand.default_api_dict`) — son la
 * misma fuente conceptual, mantener en sync.
 */

import type { BrandContract } from './brandTypes';

export const BRAND_DEFAULTS: BrandContract = {
  bot: {
    name: 'Rumi',
    voice_locale: 'es-PE',
    personality: 'moqui',
  },
  colors: {
    primary: '#F2C53A',
    secondary: '#3D3A35',
    tertiary: '#8B5CF6',
    neutral: '#1A1815',
    neutral_variant: '#FFFBEF',
    error: '#B3261E',
  },
  assets: {
    logo_url: null,
    favicon_url: null,
    splash_bg: '#FFFBEF',
  },
  typography: {
    family: 'inter',
  },
  density: {
    touch_min_px: 64,
    touch_primary_px: 80,
  },
  attractor: {
    dim_night: true,
    idle_seconds: 60,
  },
  ai_visual_intensity: 'high',
  languages: ['es-PE', 'en-US', 'qu-PE'],
};
