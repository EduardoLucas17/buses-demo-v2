/**
 * CTAs del pie del quiosco: misma forma, tamaño y color primario en todas las pantallas.
 */
export function kioskFooterPrimaryButtonClasses(enabled: boolean): string {
  const base =
    'flex min-h-[3.25rem] w-full shrink-0 items-center justify-center gap-2 rounded-full border-2 px-8 py-3.5 font-headline text-base font-extrabold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:min-h-14 sm:w-auto sm:gap-3 sm:py-4 sm:text-xl active:scale-[0.98]';
  return enabled
    ? `${base} border-transparent bg-primary text-on-primary hover:brightness-110`
    : `${base} cursor-not-allowed border-transparent bg-surface-container-highest text-outline`;
}

/** Contenedor inferior (flujo con main scrollable encima). */
export const kioskFooterBarClasses =
  'relative z-40 flex shrink-0 flex-col gap-4 border-t border-outline-variant/20 bg-white/95 px-4 pt-5 backdrop-blur-xl sm:gap-5 sm:px-8 sm:pt-6 md:px-12 md:px-16 pb-[max(1rem,env(safe-area-inset-bottom))]';

/** Mismo estilo que el pie de búsqueda, anclado al viewport (asientos, etc.). */
export const kioskFooterBarFixedClasses =
  'fixed bottom-0 left-0 right-0 z-40 flex w-full max-w-none flex-col gap-4 border-t border-outline-variant/20 bg-white/95 px-4 pt-5 backdrop-blur-xl sm:gap-5 sm:px-8 sm:pt-6 md:px-12 pb-[max(1rem,env(safe-area-inset-bottom))]';

/** Padding inferior del `<main>` cuando el pie del kiosco está `fixed` (evita solaparse sin duplicar `pb-safe`). */
export const kioskFixedFooterMainBottomPad = 'pb-44 sm:pb-48';
