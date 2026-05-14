/** Debe coincidir con `@theme` en `src/index.css` (fuente de verdad Tailwind). */
export const tokens = {
  colors: {
    primary: '#F2C53A',              // patito brilloso
    primaryContainer: '#D99F14',     // oro pressed
    secondary: '#1A1815',            // charcoal cálido (no negro puro)
    secondaryContainer: '#2C2A24',
    accent: '#FF9E1B',               // naranja cálido vibrante
    accentContainer: '#C77100',
    surface: '#FFFBEF',              // cream base
    surfaceContainer: '#F4EED8',
    surfaceContainerLow: '#FBF6E4',
    surfaceContainerLowest: '#FFFDF6',
    surfaceContainerHighest: '#E8E0C1',
    outline: '#665F4D',
    outlineVariant: '#D6CDB2',
    onSurface: '#1A1815',
    onSurfaceVariant: '#4A463B',
    onPrimary: '#FFFFFF',
    onSecondary: '#FFFBEF',
    primaryFixed: '#FCE89B',
    secondaryFixed: '#ECE7D4',
    error: '#DC2626',
    onError: '#FFFFFF',
    errorContainer: '#FEF2F2',
    onErrorContainer: '#450A0A',
  },
  typography: {
    fontSans: 'Inter',
    fontHeadline: 'Poppins',
    weights: {
      regular: 400,
      medium: 500,
      semibold: 600,
      bold: 700,
      extrabold: 800,
    },
    sizes: {
      xs: '0.75rem',
      sm: '0.875rem',
      base: '1rem',
      lg: '1.125rem',
      xl: '1.25rem',
      '2xl': '1.5rem',
      '3xl': '1.875rem',
      '4xl': '2.25rem',
    },
    lineHeights: {
      tight: 1.25,
      normal: 1.5,
      relaxed: 1.75,
    },
  },
  spacing: {
    0: '0',
    1: '0.25rem',
    2: '0.5rem',
    3: '0.75rem',
    4: '1rem',
    5: '1.25rem',
    6: '1.5rem',
    8: '2rem',
    10: '2.5rem',
    12: '3rem',
    16: '4rem',
    20: '5rem',
    24: '6rem',
  },
  radius: {
    none: '0',
    sm: '0.25rem',
    md: '0.5rem',
    lg: '0.75rem',
    xl: '1rem',
    '2xl': '1.5rem',
    full: '9999px',
  },
} as const;

export type Tokens = typeof tokens;
