import { getKioskEnv } from '@/src/config/env';

let rpcId = 1;

export interface OdooJsonRpcErrorBody {
  code?: number;
  message: string;
  data?: { name?: string; message?: string; arguments?: unknown[] };
}

/**
 * Cliente JSON-RPC 2.0 para rutas Odoo `type='json'` y `/web/session/authenticate`.
 * Usar `credentials: 'include'` para la cookie de sesión (mismo sitio vía proxy).
 */
export class OdooJsonRpcClient {
  constructor(private readonly rootUrl: string) {}

  private url(path: string): string {
    const p = path.startsWith('/') ? path : `/${path}`;
    const root = this.rootUrl.replace(/\/$/, '');
    return `${root}${p}`;
  }

  async call<T>(path: string, params: Record<string, unknown> = {}): Promise<T> {
    const body = {
      jsonrpc: '2.0',
      method: 'call',
      params,
      id: rpcId++,
    };

    const res = await fetch(this.url(path), {
      method: 'POST',
      credentials: 'include',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(body),
    });

    const raw = await res.text();
    const trimmed = raw.trimStart();

    if (!trimmed) {
      throw new Error(
        `Respuesta vacía (${res.status} ${res.statusText}). Suele ser un error del servidor o del proxy (ngrok, upstream caído, timeout) antes de que Odoo devuelva JSON-RPC; revisa logs del contenedor Odoo en ese instante y la URL base del kiosco.`
      );
    }

    if (trimmed.startsWith('<') || trimmed.startsWith('<!')) {
      throw new Error(
        'El servidor respondió HTML en lugar de JSON (¿proxy sin quitar el prefijo /odoo, URL incorrecta o sesión/login?). Revisa Vite proxy y la URL de Odoo.'
      );
    }

    let data: {
      jsonrpc?: string;
      id?: number;
      result?: T;
      error?: OdooJsonRpcErrorBody;
    };
    try {
      data = JSON.parse(raw) as typeof data;
    } catch {
      /**
       * Antes filtrábamos `raw.slice(0,120)` a la UI — suficiente para que
       * un error inesperado del upstream (backtrace, cookie eco, HTML
       * renderizado) llegara a pantalla y diera a un atacante pistas
       * sobre la sesión o el stack (H3 del audit ruflo). Ahora solo
       * indicamos que la respuesta no es JSON; el detalle queda en la
       * consola del navegador para el operador técnico.
       */
      console.warn(
        '[odoo-rpc] Respuesta no JSON',
        res.status,
        res.statusText,
        raw.slice(0, 200)
      );
      throw new Error(
        `Respuesta no JSON del servidor (${res.status} ${res.statusText}).`
      );
    }

    if (data.error) {
      const d = data.error.data as { name?: string; message?: unknown } | undefined;
      const base =
        (typeof d?.message === 'string' ? d.message : undefined) ??
        data.error.message ??
        (typeof data.error === 'string' ? data.error : 'Error JSON-RPC Odoo');
      const text = typeof base === 'string' ? base : JSON.stringify(base);
      const prefix = d?.name ? `${d.name}: ` : '';
      throw new Error(`${prefix}${text}`);
    }

    if (data.result === undefined) {
      throw new Error('Respuesta Odoo sin result');
    }

    return data.result;
  }

  async authenticate(): Promise<void> {
    const env = getKioskEnv();
    if (!env.odooLogin || !env.odooPassword) {
      throw new Error(
        'Faltan credenciales Odoo. En producción: pon `login` y `password` en `electron/odoo-upstream.json`. En dev: VITE_ODOO_LOGIN y VITE_ODOO_PASSWORD en .env.'
      );
    }
    await this.call<unknown>('/web/session/authenticate', {
      db: env.odooDb,
      login: env.odooLogin,
      password: env.odooPassword,
    });
  }
}
