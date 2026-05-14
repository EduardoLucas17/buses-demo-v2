/**
 * Configuración de entorno (Vite: solo variables con prefijo VITE_).
 * En desarrollo el front usa proxy `/odoo` → servidor Odoo (vite.config.ts).
 * En Electron (`file://`) no hay origen HTTP: hay que usar URL absoluta del servidor Odoo.
 */

export interface KioskEnv {
  /** Prefijo bajo el que Vite proxifica Odoo en dev (p. ej. /odoo → localhost:8021). */
  odooBasePath: string;
  odooDb: string;
  odooLogin: string;
  odooPassword: string;
}

function trimOrigin(url: string | undefined): string | undefined {
  const u = url?.trim();
  if (!u) {
    return undefined;
  }
  return u.replace(/\/$/, '');
}

/**
 * Base URL para `fetch` JSON-RPC (sin barra final).
 * - `VITE_ODOO_PUBLIC_ORIGIN`: prioridad (explícito para producción / .app).
 * - Navegador con Vite: `origin + VITE_ODOO_BASE_PATH` (proxy al Odoo remoto).
 * - Electron empaquetado (`file://`): usa `VITE_ODOO_PROXY_TARGET` si existe (misma IP que en dev),
 *   si no `http://127.0.0.1:8021`.
 */
export function getOdooJsonRpcRoot(): string {
  /** Electron: mismo origen que la SPA; el proceso principal proxifica /web y /rapitech a ngrok/Odoo. */
  if (typeof window !== 'undefined' && window.electronKiosk?.apiBaseUrl) {
    return window.electronKiosk.apiBaseUrl.replace(/\/$/, '');
  }

  const explicit = trimOrigin(import.meta.env.VITE_ODOO_PUBLIC_ORIGIN);
  if (explicit) {
    return explicit;
  }
  const proxyTarget = trimOrigin(import.meta.env.VITE_ODOO_PROXY_TARGET);

  if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
    return proxyTarget ?? 'http://127.0.0.1:8021';
  }

  /**
   * Build de producción servido por Electron en `http://127.0.0.1:puerto` (sin proxy /odoo).
   * El API sigue siendo PROXY_TARGET / LAN / ngrok embebido en el bundle.
   */
  if (
    import.meta.env.PROD &&
    typeof window !== 'undefined' &&
    window.location.protocol === 'http:' &&
    (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
    proxyTarget
  ) {
    return proxyTarget;
  }

  const odooBasePath =
    (import.meta.env.VITE_ODOO_BASE_PATH ?? '/odoo').replace(/\/$/, '') || '/odoo';
  if (typeof window !== 'undefined') {
    return `${window.location.origin}${odooBasePath}`;
  }
  return proxyTarget ?? 'http://127.0.0.1:8021';
}

/**
 * Credenciales Odoo: prioridad al runtime Electron (archivo fuera del bundle);
 * las variables `VITE_ODOO_*` son **solo dev**. En el `.asar` de producción,
 * esas variables quedan en blanco y cualquier intento de leerlas se cae al
 * flujo Electron. Si no hay ninguna (dev sin `.env` y sin Electron),
 * `authenticate()` lanza un mensaje explícito.
 */
export function getKioskEnv(): KioskEnv {
  const fromElectron =
    typeof window !== 'undefined' ? window.electronKiosk?.odooCredentials : undefined;
  if (fromElectron?.login && fromElectron.password) {
    return {
      odooBasePath:
        (import.meta.env.VITE_ODOO_BASE_PATH ?? '/odoo').replace(/\/$/, '') || '/odoo',
      odooDb: fromElectron.db ?? import.meta.env.VITE_ODOO_DB ?? 'odoo',
      odooLogin: fromElectron.login,
      odooPassword: fromElectron.password,
    };
  }
  return {
    odooBasePath: (import.meta.env.VITE_ODOO_BASE_PATH ?? '/odoo').replace(/\/$/, '') || '/odoo',
    odooDb: import.meta.env.VITE_ODOO_DB ?? 'odoo',
    odooLogin: import.meta.env.VITE_ODOO_LOGIN ?? '',
    odooPassword: import.meta.env.VITE_ODOO_PASSWORD ?? '',
  };
}
