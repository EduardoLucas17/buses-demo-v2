/**
 * Suscripción al canal `bus.bus` de Odoo para push real-time del
 * brand contract. Cuando admin cambia colores / bot_name en Odoo,
 * el modelo `rapitech.kiosk.brand.write()` despacha al canal y
 * este hook recibe el push instantáneo + dispara `refreshBrandContract`.
 *
 * Latency cliente cambia → kiosk repinta: <2s.
 *
 * Mecanismo: longpoll a `/longpolling/poll` (built-in Odoo, no
 * requiere infra extra). Mientras el endpoint NO tiene novedades,
 * la respuesta queda colgada hasta 50s — cuando llega un cambio,
 * Odoo responde de inmediato y el cliente reconnecta.
 *
 * Reconnect strategy: si la request falla (red caída, Odoo
 * reiniciando), espera 3s y reintenta. El SWR poll de 10s en
 * `useBrandContract` es backup independiente.
 */

import { useEffect } from 'react';
import { refreshBrandContract } from './useBrandContract';

interface BusNotification {
  id: number;
  channel: string | [number, string, number];
  message: {
    type: string;
    payload?: Record<string, unknown>;
    [key: string]: unknown;
  };
}

interface LongpollResponse {
  jsonrpc: '2.0';
  id: number | null;
  result?: BusNotification[];
  error?: { code: number; message: string };
}

const RECONNECT_DELAY_MS = 3000;

export function useBrandPushChannel(
  channel: string | null,
  baseUrl = '',
): void {
  useEffect(() => {
    if (!channel) return;
    let cancelled = false;
    let lastTimestamp = 0;
    let abortController: AbortController | null = null;

    const url = `${(baseUrl || '').replace(/\/$/, '')}/longpolling/poll`;

    async function poll(): Promise<void> {
      while (!cancelled) {
        abortController = new AbortController();
        try {
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            signal: abortController.signal,
            body: JSON.stringify({
              jsonrpc: '2.0',
              method: 'call',
              params: {
                channels: [channel],
                last: lastTimestamp,
              },
            }),
          });
          if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
          }
          const data = (await res.json()) as LongpollResponse;
          if (cancelled) return;
          if (data.error) {
            console.warn(
              '[brand-push] longpoll error:',
              data.error.message,
            );
            await delay(RECONNECT_DELAY_MS);
            continue;
          }
          const notifs = data.result ?? [];
          for (const n of notifs) {
            lastTimestamp = Math.max(lastTimestamp, n.id);
            if (n.message?.type === 'brand_changed') {
              try {
                await refreshBrandContract(baseUrl);
              } catch (err) {
                console.warn(
                  '[brand-push] refresh tras notif falló:',
                  err,
                );
              }
            }
          }
        } catch (err) {
          if (cancelled) return;
          // Reconnect tras delay corto. AbortError es esperado en
          // cleanup, no logear como error.
          const isAbort = (err as Error)?.name === 'AbortError';
          if (!isAbort) {
            console.warn('[brand-push] longpoll falló, reconectando:', err);
            await delay(RECONNECT_DELAY_MS);
          }
        }
      }
    }

    void poll();

    return () => {
      cancelled = true;
      abortController?.abort();
    };
  }, [channel, baseUrl]);
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
