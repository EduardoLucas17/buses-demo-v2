import fs from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';
import {moqiLogFilePlugin} from './vite-plugin-moqi-log';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, '.', '');
  const odooProxyTarget =
    env.VITE_ODOO_PROXY_TARGET || 'http://127.0.0.1:8021';
  const odooBasePath = (env.VITE_ODOO_BASE_PATH || '/odoo').replace(/\/$/, '') || '/odoo';

  const electronUpstream =
    (env.VITE_ODOO_PUBLIC_ORIGIN || env.VITE_ODOO_PROXY_TARGET || '').trim().replace(/\/$/, '') || null;
  try {
    /**
     * Preservamos `login`/`password`/`db` si el operador ya los puso a mano
     * en `odoo-upstream.json` (modo producción) — sobreescribir solo el
     * upstream para que el build no borre las credenciales de runtime.
     */
    const outputPath = path.resolve(__dirname, 'electron/odoo-upstream.json');
    let existing: Record<string, unknown> = {};
    try {
      existing = JSON.parse(fs.readFileSync(outputPath, 'utf8')) as Record<string, unknown>;
    } catch {
      /* ningún archivo previo o JSON inválido — arrancamos desde cero */
    }
    fs.writeFileSync(
      outputPath,
      JSON.stringify({...existing, upstream: electronUpstream}, null, 2)
    );
  } catch {
  }

  /**
   * Build de producción: alertamos fuerte si `VITE_ODOO_PASSWORD` quedó seteada,
   * porque Vite la inlinea en el bundle y el `.asar` queda con la contraseña.
   * El camino correcto en producción es `electron/odoo-upstream.json`.
   */
  if (mode === 'production' && (env.VITE_ODOO_PASSWORD || env.VITE_ODOO_LOGIN)) {
    // eslint-disable-next-line no-console
    console.warn(
      '\n⚠️  VITE_ODOO_LOGIN / VITE_ODOO_PASSWORD están seteadas en build de producción.\n' +
        '   Esas credenciales van a quedar horneadas en el bundle de Electron.\n' +
        '   Limpia el .env antes de empaquetar y pon las credenciales en electron/odoo-upstream.json (login, password).\n'
    );
  }

  return {
    /** Rutas relativas para cargar desde `file://` en el contenedor Electron. */
    base: './',
    plugins: [react(), tailwindcss(), moqiLogFilePlugin()],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) {
              return;
            }
            if (id.includes('react-dom') || id.includes('/react/') || id.includes('node_modules/react')) {
              return 'vendor-react';
            }
            if (id.includes('scheduler')) {
              return 'vendor-react';
            }
            if (id.includes('motion')) {
              return 'vendor-motion';
            }
            if (id.includes('gsap')) {
              return 'vendor-gsap';
            }
            if (id.includes('lucide-react')) {
              return 'vendor-icons';
            }
            // zustand se deja en el grafo principal: separarlo generaba chunk circular con react.
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      // Túneles (ngrok, Cloudflare Try, etc.): el prefijo "." permite cualquier subdominio.
      allowedHosts: [
        'multiareolate-unleached-estella.ngrok-free.dev',
        'clang-strongbox-brewery.ngrok-free.dev',
        '.trycloudflare.com',
        '.ngrok-free.app',
        '.ngrok.io',
        'macbook-air-de-eduardo.taild7a219.ts.net',
      ],
      proxy: {
        [odooBasePath]: {
          target: odooProxyTarget,
          changeOrigin: true,
          secure: false,
          // El navegador llama /odoo/web/...; Odoo solo conoce /web/...
          rewrite: path => {
            const p = path.startsWith(odooBasePath)
              ? path.slice(odooBasePath.length)
              : path;
            return p || '/';
          },
        },
      },
    },
  };
});
