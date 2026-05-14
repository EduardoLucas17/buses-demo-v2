/// <reference types="vite/client" />

declare module '*.json' {
  const value: Record<string, unknown>;
  export default value;
}

declare module '*.svg' {
  const src: string;
  export default src;
}

interface Window {
  electronKiosk?: {
    apiBaseUrl: string;
    /**
     * Credenciales de sesión Odoo provenientes del archivo de runtime del
     * kiosco (`electron/odoo-upstream.json`), **no** del bundle. En web /
     * dev puro queda `undefined` y se cae a `VITE_ODOO_LOGIN` + `VITE_ODOO_PASSWORD`
     * como modo desarrollo.
     */
    odooCredentials?: {
      db?: string;
      login: string;
      password: string;
    };
  };
}

interface ImportMetaEnv {
  /** Origen HTTP del API Odoo (sin barra final). Obligatorio si empaquetas Electron y Odoo no está en este host. Ej: `http://192.168.1.10:8069` */
  readonly VITE_ODOO_PUBLIC_ORIGIN?: string;
  readonly VITE_ODOO_BASE_PATH?: string;
  readonly VITE_ODOO_PROXY_TARGET?: string;
  readonly VITE_ODOO_DB?: string;
  /**
   * **SOLO DEV**. En producción las credenciales llegan por Electron runtime
   * (`window.electronKiosk.odooCredentials`, leídas de `odoo-upstream.json`
   * fuera del bundle). El build de producción falla si se detectan estas
   * variables seteadas — evita filtraciones por accidente.
   */
  readonly VITE_ODOO_LOGIN?: string;
  readonly VITE_ODOO_PASSWORD?: string;
  /** `true`: en errores del kiosco se muestra el stack completo (útil en Mac/Electron). */
  readonly VITE_KIOSK_DEBUG_ERRORS?: string;
  /** Perfil de voz del kiosco (solo Perú): `seller-pe`. */
  readonly VITE_KIOSK_TTS_PROFILE?: string;
  /** TTS: fragmento del nombre de la voz (p. ej. Paulina). Debe coincidir con alguna voz del idioma activo. */
  readonly VITE_KIOSK_TTS_VOICE_NAME_INCLUDES?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
