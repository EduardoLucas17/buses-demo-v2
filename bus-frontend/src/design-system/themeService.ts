/**
 * Theme service — carga paleta MD3 desde Odoo (rapitech.theme) y la
 * aplica como CSS vars en :root.
 *
 * Mapeo backend → frontend:
 *   backend `light.primary` → `--color-primary`
 *   backend `light.tertiary` → `--color-accent` (alias semántico
 *     existente del frontend; tertiary MD3 cumple ese rol).
 *   backend `light.surface` → `--color-surface`
 *   backend `semantic.seat-selected` → `--app-seat-selected`
 *   etc.
 *
 * Cache localStorage TTL 1h para no llamar Odoo en cada boot.
 * Fallback hardcoded si backend no responde — frontend nunca queda
 * sin paleta.
 */

import { OdooJsonRpcClient } from '@/src/infrastructure/odoo/odooJsonRpcClient';
import { getOdooJsonRpcRoot } from '@/src/config/env';

const CACHE_KEY = 'rapitech.theme.v1';
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hora

export interface ThemeTokens {
  name: string;
  code: string;
  light: Record<string, string>;
  dark: Record<string, string>;
  semantic: Record<string, string>;
}

/** Mapping de keys backend → CSS vars frontend. */
const COLOR_VAR_MAP: Record<string, string> = {
  // Primary
  'primary': '--color-primary',
  'on-primary': '--color-on-primary',
  'primary-container': '--color-primary-container',
  'on-primary-container': '--color-on-primary-container',
  // Secondary
  'secondary': '--color-secondary',
  'on-secondary': '--color-on-secondary',
  'secondary-container': '--color-secondary-container',
  'on-secondary-container': '--color-on-secondary-container',
  // Tertiary mapeado a "accent" (alias frontend existente)
  'tertiary': '--color-accent',
  'on-tertiary': '--color-on-accent',
  'tertiary-container': '--color-accent-container',
  'on-tertiary-container': '--color-on-accent-container',
  // Error
  'error': '--color-error',
  'on-error': '--color-on-error',
  'error-container': '--color-error-container',
  'on-error-container': '--color-on-error-container',
  // Surface
  'surface': '--color-surface',
  'on-surface': '--color-on-surface',
  'surface-variant': '--color-surface-variant',
  'on-surface-variant': '--color-on-surface-variant',
  'surface-container-lowest': '--color-surface-container-lowest',
  'surface-container-low': '--color-surface-container-low',
  'surface-container': '--color-surface-container',
  'surface-container-high': '--color-surface-container-high',
  'surface-container-highest': '--color-surface-container-highest',
  // Outline
  'outline': '--color-outline',
  'outline-variant': '--color-outline-variant',
};

const SEMANTIC_VAR_PREFIX = '--app-';

/** Fallback: paleta original Cream Patito hardcoded. */
const FALLBACK_THEME: ThemeTokens = {
  name: 'Cream Patito (fallback)',
  code: 'fallback',
  light: {
    'primary': '#F2C53A',
    'on-primary': '#1A1815',
    'secondary': '#1A1815',
    'on-secondary': '#FFFBEF',
    'tertiary': '#FF9E1B',
    'on-tertiary': '#FFFFFF',
    'surface': '#FFFBEF',
    'on-surface': '#1A1815',
    'surface-container': '#FCF3D5',
    'error': '#DC2626',
    'on-error': '#FFFFFF',
    'outline': '#7F7768',
    'outline-variant': '#D0C7B4',
  },
  dark: {},
  semantic: {
    'seat-available': '#FFF1B8',
    'seat-taken': '#D0C7B4',
    'seat-selected': '#F2C53A',
    'seat-women': '#FFDDB3',
    'status-success': '#15803D',
    'status-warning': '#D97706',
  },
};

interface CacheEntry {
  ts: number;
  data: ThemeTokens;
}

function readCache(): ThemeTokens | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const entry = JSON.parse(raw) as CacheEntry;
    if (Date.now() - entry.ts > CACHE_TTL_MS) return null;
    return entry.data;
  } catch {
    return null;
  }
}

function writeCache(data: ThemeTokens): void {
  try {
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ ts: Date.now(), data } satisfies CacheEntry),
    );
  } catch {
    // localStorage no disponible (modo privado, etc) — silencioso.
  }
}

export function clearThemeCache(): void {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Llama backend Odoo `rapitech.theme.get_active_theme()` via JSON-RPC.
 */
async function fetchThemeFromBackend(): Promise<ThemeTokens> {
  const client = new OdooJsonRpcClient(getOdooJsonRpcRoot());
  const result = await client.call<ThemeTokens>(
    '/web/dataset/call_kw',
    {
      model: 'rapitech.theme',
      method: 'get_active_theme',
      args: [],
      kwargs: {},
    },
  );
  return result;
}

/**
 * Carga el tema: 1) cache local, 2) backend, 3) fallback hardcoded.
 */
export async function loadTheme(forceRefresh = false): Promise<ThemeTokens> {
  if (!forceRefresh) {
    const cached = readCache();
    if (cached) return cached;
  }
  try {
    const fresh = await fetchThemeFromBackend();
    if (fresh && fresh.light) {
      writeCache(fresh);
      return fresh;
    }
  } catch (error) {
    console.warn('[theme] No pude cargar tema del backend:', error);
  }
  return FALLBACK_THEME;
}

/**
 * Aplica el tema al :root. Setea CSS vars (`--color-*`, `--app-*`).
 * Modo: 'light' (default) o 'dark'.
 */
export function applyTheme(
  tokens: ThemeTokens,
  mode: 'light' | 'dark' = 'light',
): void {
  const root = document.documentElement;
  const scheme = mode === 'dark' && tokens.dark && Object.keys(tokens.dark).length
    ? tokens.dark
    : tokens.light;

  // Aplicar colores con mapping.
  for (const [backendKey, varName] of Object.entries(COLOR_VAR_MAP)) {
    const value = scheme[backendKey];
    if (value) {
      root.style.setProperty(varName, value);
    }
  }

  // Tokens semánticos custom.
  for (const [key, value] of Object.entries(tokens.semantic || {})) {
    if (value) {
      root.style.setProperty(`${SEMANTIC_VAR_PREFIX}${key}`, value);
    }
  }

  root.dataset.theme = mode;
  root.dataset.themeCode = tokens.code || 'unknown';
}

export function applyThemeSemantic(tokens: ThemeTokens): void {
  const root = document.documentElement;

  for (const [key, value] of Object.entries(tokens.semantic || {})) {
    if (value) {
      root.style.setProperty(`${SEMANTIC_VAR_PREFIX}${key}`, value);
    }
  }

  root.dataset.theme = 'light';
  root.dataset.themeCode = tokens.code || 'unknown';
}

/**
 * Helper para detectar modo preferido del SO.
 */
export function preferredColorScheme(): 'light' | 'dark' {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}
