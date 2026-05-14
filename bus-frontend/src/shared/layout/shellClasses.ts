/**
 * Clases compartidas: totem/kiosk (touch grande) vs web (márgenes y tipografía fluidas).
 * Lienzo de diseño del tótem: **1080×1920** px (9:16); `App` limita ancho con `max-w-[1080px]`.
 * Jerarquía visual: preferir borde/contraste sobre sombras (ver reglas del proyecto).
 */
export const shellClasses = {
  /** Contenedor raíz: altura viewport estable (dvh) y safe areas */
  appRoot:
    'min-h-dvh h-dvh w-full overflow-x-hidden overflow-y-hidden bg-surface supports-[height:100dvh]:min-h-[100dvh]',
  /**
   * Padding del `<main>` scrollable. En App el área ya va **debajo** del header fijo + stepper,
   * así que aquí solo hace falta un respiro táctil — no repetir ~6–9rem como si el scroll arrancara bajo el logo.
   */
  mainPad: 'pt-4 sm:pt-5 md:pt-6 px-4 sm:px-8 md:px-12 lg:px-16 pb-safe',
  /**
   * Mismo `pt`/`px` que `mainPad` pero **sin** `pb-safe`: útil cuando el `<main>` no scrollea
   * y el pie fijo del kiosco reserva el hueco inferior explícitamente (p. ej. pantalla de asientos).
   */
  mainPadTopSides: 'pt-4 sm:pt-5 md:pt-6 px-4 sm:px-8 md:px-12 lg:px-16',
  /** Header fijo: separación del scroll con borde (evita sombras decorativas). */
  header:
    'fixed top-0 left-1/2 z-50 flex w-full  -translate-x-1/2 justify-between items-center gap-2 border-b border-outline-variant/25 bg-white/95 backdrop-blur-xl sm:gap-4 px-4 sm:px-8 md:px-12 lg:px-16 min-h-[4.5rem] sm:min-h-[5.5rem] md:h-28 lg:h-32 pt-[env(safe-area-inset-top)]',
  /** Modales: ancho máximo respecto al viewport */
  modalPanel:
    'w-full max-w-[min(500px,calc(100vw-2rem))] sm:max-w-[min(500px,calc(100vw-3rem))]',
  modalPanelLg:
    'w-full max-w-[min(700px,calc(100vw-2rem))] sm:max-w-[min(700px,calc(100vw-3rem))]',
} as const;
