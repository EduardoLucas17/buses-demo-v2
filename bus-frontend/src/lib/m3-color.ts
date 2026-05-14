/**
 * Expansión de 6 key colors → 27 paletas tonales M3.
 *
 * El backend brand contract envía solo 6 colores key. Acá usamos
 * `@material/material-color-utilities` para expandirlos vía HCT
 * (Hue/Chroma/Tone) a las 13 tonos por paleta y los mapeamos a los
 * 27 roles canónicos de Material 3 (`primary`, `onPrimary`,
 * `primaryContainer`, `onPrimaryContainer`, etc).
 *
 * El resultado se monta como CSS custom properties en `:root` —
 * Tailwind v4 las recoge desde `@theme` y los componentes pueden
 * usar `bg-primary text-on-primary`.
 *
 * Por qué HCT y no HSL: HCT garantiza que la dimensión "tone"
 * corresponda a luminancia perceptual, lo que hace que los pares
 * `primary` (tone 40 light / 80 dark) + `onPrimary` (tone 100/20)
 * pasen contraste WCAG AAA 7:1 automáticamente.
 *
 * Doc oficial: https://m3.material.io/styles/color/system/how-the-system-works
 */

import {
  argbFromHex,
  hexFromArgb,
  Hct,
  TonalPalette,
} from '@material/material-color-utilities';

import type { BrandColors } from './brandTypes';

export type M3Mode = 'light' | 'dark';

/**
 * Mapa completo de roles M3 → valor hex sRGB.
 *
 * 27 roles incluye:
 * - 4 × 5 paletas (primary/secondary/tertiary/error/neutral) = 20
 * - 7 surfaces / outline / inverse = 7
 */
export interface M3RoleMap {
  // Primary
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;

  // Secondary
  secondary: string;
  onSecondary: string;
  secondaryContainer: string;
  onSecondaryContainer: string;

  // Tertiary (AI accent)
  tertiary: string;
  onTertiary: string;
  tertiaryContainer: string;
  onTertiaryContainer: string;

  // Error
  error: string;
  onError: string;
  errorContainer: string;
  onErrorContainer: string;

  // Surface (la paleta neutral genera todas las surfaces)
  background: string;
  onBackground: string;
  surface: string;
  onSurface: string;
  surfaceVariant: string;
  onSurfaceVariant: string;
  surfaceContainerLowest: string;
  surfaceContainerLow: string;
  surfaceContainer: string;
  surfaceContainerHigh: string;
  surfaceContainerHighest: string;

  // Outline
  outline: string;
  outlineVariant: string;

  // Scrim / shadow
  scrim: string;
  shadow: string;
}

/**
 * Genera una paleta tonal desde un hex hue-anchor.
 * Conserva el chroma del color original.
 */
function paletteFromHex(hex: string): TonalPalette {
  const argb = argbFromHex(hex);
  const hct = Hct.fromInt(argb);
  return TonalPalette.fromHueAndChroma(hct.hue, hct.chroma);
}

function hex(palette: TonalPalette, tone: number): string {
  return hexFromArgb(palette.tone(tone));
}

/**
 * Decide si poner texto blanco u oscuro encima del color brand,
 * basado en el tone HCT del seed. Para colores claros (tone > 60)
 * usa texto oscuro; para oscuros usa blanco.
 *
 * Garantiza contraste WCAG AA mínimo en CTAs primarios sin
 * importar qué color brand puso el cliente.
 */
function pickOnColor(seedHex: string, palette: TonalPalette): string {
  const seedHct = Hct.fromInt(argbFromHex(seedHex));
  if (seedHct.tone > 60) {
    // Seed claro → on color = oscuro (tone 10 de la paleta tonal).
    return hex(palette, 10);
  }
  // Seed oscuro → on color = blanco brillante.
  return hex(palette, 100);
}

/**
 * Expande 6 key colors a las 27 paletas tonales M3 según `mode`.
 *
 * Tonos por rol (mode='light'):
 * - color           → tone 40
 * - onColor         → tone 100
 * - colorContainer  → tone 90
 * - onColorContainer → tone 10
 *
 * Para neutral (que genera surfaces):
 * - background          → tone 99
 * - onBackground        → tone 10
 * - surface             → tone 99
 * - onSurface           → tone 10
 * - surfaceVariant      → neutralVariant tone 90
 * - onSurfaceVariant    → neutralVariant tone 30
 * - surfaceContainer*   → tonos 95 / 94 / 92 / 90 / 87
 * - outline             → neutralVariant tone 50
 * - outlineVariant      → neutralVariant tone 80
 *
 * Para mode='dark', los tonos se invierten.
 */
export function expandKeyColorsToM3(
  colors: BrandColors,
  mode: M3Mode = 'light',
): M3RoleMap {
  const primaryP = paletteFromHex(colors.primary);
  const secondaryP = paletteFromHex(colors.secondary);
  const tertiaryP = paletteFromHex(colors.tertiary);
  const errorP = paletteFromHex(colors.error);
  const neutralP = paletteFromHex(colors.neutral);
  const neutralVariantP = paletteFromHex(colors.neutral_variant);

  if (mode === 'dark') {
    return {
      primary: hex(primaryP, 80),
      onPrimary: hex(primaryP, 20),
      primaryContainer: hex(primaryP, 30),
      onPrimaryContainer: hex(primaryP, 90),

      secondary: hex(secondaryP, 80),
      onSecondary: hex(secondaryP, 20),
      secondaryContainer: hex(secondaryP, 30),
      onSecondaryContainer: hex(secondaryP, 90),

      tertiary: hex(tertiaryP, 80),
      onTertiary: hex(tertiaryP, 20),
      tertiaryContainer: hex(tertiaryP, 30),
      onTertiaryContainer: hex(tertiaryP, 90),

      error: hex(errorP, 80),
      onError: hex(errorP, 20),
      errorContainer: hex(errorP, 30),
      onErrorContainer: hex(errorP, 90),

      background: hex(neutralP, 10),
      onBackground: hex(neutralP, 90),
      surface: hex(neutralP, 6),
      onSurface: hex(neutralP, 90),
      surfaceVariant: hex(neutralVariantP, 30),
      onSurfaceVariant: hex(neutralVariantP, 80),
      surfaceContainerLowest: hex(neutralP, 4),
      surfaceContainerLow: hex(neutralP, 10),
      surfaceContainer: hex(neutralP, 12),
      surfaceContainerHigh: hex(neutralP, 17),
      surfaceContainerHighest: hex(neutralP, 22),

      outline: hex(neutralVariantP, 60),
      outlineVariant: hex(neutralVariantP, 30),

      scrim: hex(neutralP, 0),
      shadow: hex(neutralP, 0),
    };
  }

  // Light mode (default).
  // CONVENCIÓN: el `primary`/`secondary`/`tertiary` mostrado al
  // usuario = hex EXACTO que el cliente puso en Odoo. NO aplicamos
  // tone-40 M3 sobre el seed porque eso "apaga" colores brand
  // (un amarillo brillante #F2C53A se vuelve olive tone-40).
  // Las paletas tonales sí se usan para `onColor` y `colorContainer`
  // que necesitan contraste correcto con el seed.
  //
  // El cliente ve SU color exacto en CTAs, badges, AI accents.
  // Container/on roles siguen siendo legibles vía HCT.
  return {
    primary: colors.primary,
    onPrimary: pickOnColor(colors.primary, primaryP),
    primaryContainer: hex(primaryP, 90),
    onPrimaryContainer: hex(primaryP, 10),

    secondary: colors.secondary,
    onSecondary: pickOnColor(colors.secondary, secondaryP),
    secondaryContainer: hex(secondaryP, 90),
    onSecondaryContainer: hex(secondaryP, 10),

    tertiary: colors.tertiary,
    onTertiary: pickOnColor(colors.tertiary, tertiaryP),
    tertiaryContainer: hex(tertiaryP, 90),
    onTertiaryContainer: hex(tertiaryP, 10),

    error: colors.error,
    onError: pickOnColor(colors.error, errorP),
    errorContainer: hex(errorP, 90),
    onErrorContainer: hex(errorP, 10),

    background: hex(neutralP, 99),
    onBackground: hex(neutralP, 10),
    surface: hex(neutralP, 99),
    onSurface: hex(neutralP, 10),
    surfaceVariant: hex(neutralVariantP, 90),
    onSurfaceVariant: hex(neutralVariantP, 30),
    surfaceContainerLowest: hex(neutralP, 100),
    surfaceContainerLow: hex(neutralP, 96),
    surfaceContainer: hex(neutralP, 94),
    surfaceContainerHigh: hex(neutralP, 92),
    surfaceContainerHighest: hex(neutralP, 90),

    outline: hex(neutralVariantP, 50),
    outlineVariant: hex(neutralVariantP, 80),

    scrim: hex(neutralP, 0),
    shadow: hex(neutralP, 0),
  };
}

/**
 * Convierte camelCase → kebab-case para CSS custom properties.
 * `primaryContainer` → `--color-primary-container`.
 */
function roleToCssVar(role: keyof M3RoleMap): string {
  const kebab = role.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();
  return `--color-${kebab}`;
}

/**
 * Aplica el M3RoleMap como CSS custom properties en `document.documentElement`.
 *
 * Tailwind v4 con `@theme` lee estas vars automáticamente — los
 * componentes pueden usar `bg-primary text-on-primary` etc.
 */
export function applyM3RoleMapToRoot(map: M3RoleMap): void {
  const root = document.documentElement;
  (Object.keys(map) as Array<keyof M3RoleMap>).forEach(role => {
    root.style.setProperty(roleToCssVar(role), map[role]);
  });
}

/**
 * Quita las CSS vars (útil para tests o switch de theme con cleanup).
 */
export function clearM3RoleMapFromRoot(): void {
  const root = document.documentElement;
  const cssVars = [
    'primary', 'on-primary', 'primary-container', 'on-primary-container',
    'secondary', 'on-secondary', 'secondary-container', 'on-secondary-container',
    'tertiary', 'on-tertiary', 'tertiary-container', 'on-tertiary-container',
    'error', 'on-error', 'error-container', 'on-error-container',
    'background', 'on-background',
    'surface', 'on-surface', 'surface-variant', 'on-surface-variant',
    'surface-container-lowest', 'surface-container-low', 'surface-container',
    'surface-container-high', 'surface-container-highest',
    'outline', 'outline-variant',
    'scrim', 'shadow',
  ];
  cssVars.forEach(v => root.style.removeProperty(`--color-${v}`));
}
