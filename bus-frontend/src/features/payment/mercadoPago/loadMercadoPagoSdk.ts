/**
 * Carga MercadoPago.js una sola vez (Payment Brick / Yape).
 *
 * H2 del audit ruflo: el SDK se cargaba sin ninguna restricción de
 * origen/cookies. Ahora aplicamos el baseline que MercadoPago permite
 * hoy — lamentablemente no publican hash estable para SRI porque el
 * bundle muta en su CDN, así que mitigamos lo que sí está a nuestro
 * alcance:
 *
 * - `crossorigin="anonymous"` → el browser no manda cookies al CDN de
 *   MP; si un atacante se quedase con su CDN no roba sesión del kiosco.
 * - `referrerpolicy="no-referrer"` → no filtramos la URL actual del
 *   kiosco al CDN.
 * - Validación post-carga del objeto `window.MercadoPago`: si el
 *   bundle que llegó no expone el constructor esperado, tratamos el
 *   load como falla (script comprometido / URL hijacked).
 * - `SDK_URL` apunta al track v2 *fijo* de MP (su canal estable);
 *   cuando MP publique una URL con hash pineado la sustituimos acá y
 *   habilitamos `integrity=sha384-…`.
 */

const SDK_URL = 'https://sdk.mercadopago.com/js/v2';

/**
 * Cuando MP publique un SDK versionado con hash estable, poner acá el
 * `sha384-…` + cambiar `SDK_URL` al path versionado. A abril 2026 el
 * canal oficial sigue siendo `/js/v2` sin hash.
 */
const SDK_INTEGRITY: string | null = null;

function isMercadoPagoSdkShapeValid(global: Window & { MercadoPago?: unknown }): boolean {
  const mp = global.MercadoPago;
  /** MP v2 es un constructor (class) — si llegó algo que no es función,
   *  el script fue sustituido. */
  return typeof mp === 'function';
}

export function loadMercadoPagoSdk(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.resolve();
  }
  const w = window as Window & { MercadoPago?: unknown };
  if (isMercadoPagoSdkShapeValid(w)) {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const afterLoad = (): void => {
      if (isMercadoPagoSdkShapeValid(w)) {
        resolve();
      } else {
        reject(new Error('MercadoPago SDK cargó con forma inesperada.'));
      }
    };

    const existing = document.querySelector(`script[src="${SDK_URL}"]`) as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', afterLoad, { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('MercadoPago SDK')),
        { once: true }
      );
      return;
    }
    const s = document.createElement('script');
    s.src = SDK_URL;
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.referrerPolicy = 'no-referrer';
    if (SDK_INTEGRITY) {
      s.integrity = SDK_INTEGRITY;
    }
    s.onload = afterLoad;
    s.onerror = () => reject(new Error('No se pudo cargar MercadoPago.js'));
    document.body.appendChild(s);
  });
}
