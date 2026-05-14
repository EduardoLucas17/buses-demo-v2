/**
 * Hook que fetchea el brand contract desde Odoo
 * (`GET /kiosk/api/brand`) con cache + fallback.
 *
 * Estrategia de cache:
 * 1. Memoria proceso (single-flight, `_cache`).
 * 2. sessionStorage (sobrevive reload pero no boot frío).
 * 3. Defaults bundleados si todo falla.
 *
 * Diseñado para arrancar offline-first: si Odoo está down al boot,
 * el kiosk muestra Rumi/amarillo/violeta; cuando Odoo vuelva, el
 * próximo render fetcheará y aplicará brand del cliente.
 */

import { useEffect, useState } from 'react';

import { BRAND_DEFAULTS } from './brandDefaults';
import type { BrandContract } from './brandTypes';

const CACHE_KEY = 'rapitech.kiosk.brand.v1';
const FETCH_TIMEOUT_MS = 5000;
/** Stale-while-revalidate: cache vigente este lapso. Tras TTL,
 *  forzamos fetch fresh aunque haya cache. Reducido a 5s tras
 *  bug Apr-2026 (cliente esperaba real-time, 30s era too slow). */
const CACHE_TTL_MS = 5_000;
/** Polling background: re-checkea brand cada N ms como FALLBACK
 *  si el push real-time vía bus.bus falla (red caída / longpoll
 *  reconectando). Bajado a 10s tras bug Apr-2026. */
const POLL_INTERVAL_MS = 10_000;

interface CachedEntry {
  data: BrandContract;
  ts: number;
}

let _memoryCache: CachedEntry | null = null;
let _inflightFetch: Promise<BrandContract> | null = null;

function readSession(): CachedEntry | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedEntry;
    if (
      typeof parsed === 'object'
      && parsed
      && parsed.data
      && typeof parsed.ts === 'number'
    ) {
      return parsed;
    }
    // Legacy entry sin TS: trata como recién válido.
    return { data: parsed as unknown as BrandContract, ts: Date.now() };
  } catch {
    return null;
  }
}

function writeSession(contract: BrandContract): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ data: contract, ts: Date.now() } satisfies CachedEntry),
    );
  } catch {
    // sessionStorage no disponible (modo privado, etc) — silencioso.
  }
}

function fetchWithTimeout(url: string, ms: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return fetch(url, {
    signal: controller.signal,
    cache: 'no-store',
    headers: { 'Cache-Control': 'no-cache' },
  }).finally(() => clearTimeout(timer));
}

function brandsEqual(a: BrandContract, b: BrandContract): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Network fetch — bypassea TODO cache. Usado para revalidación
 * forzada (poll background, manual refresh).
 */
async function fetchFresh(baseUrl = ''): Promise<BrandContract | null> {
  if (_inflightFetch) return _inflightFetch;
  const url = `${(baseUrl || '').replace(/\/$/, '')}/kiosk/api/brand`;
  _inflightFetch = (async () => {
    try {
      const response = await fetchWithTimeout(url, FETCH_TIMEOUT_MS);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = (await response.json()) as BrandContract;
      _memoryCache = { data, ts: Date.now() };
      writeSession(data);
      return data;
    } catch (error) {
      console.warn(
        '[brand] fetch /kiosk/api/brand falló:',
        error,
      );
      return null;
    } finally {
      _inflightFetch = null;
    }
  })();
  return _inflightFetch;
}

/**
 * Stale-while-revalidate. Retorna cache instant si fresh; si TTL
 * expirado o sin cache, espera fresh. Si fresh falla, devuelve
 * cache aunque sea stale (mejor stale que defaults bundleados).
 */
export async function fetchBrandContract(
  baseUrl = '',
): Promise<BrandContract> {
  const cached = _memoryCache ?? readSession();
  const now = Date.now();
  const fresh = cached && now - cached.ts < CACHE_TTL_MS;

  if (cached && fresh) {
    if (!_memoryCache) _memoryCache = cached;
    return cached.data;
  }

  const fetched = await fetchFresh(baseUrl);
  if (fetched) return fetched;
  if (cached) return cached.data;
  return BRAND_DEFAULTS;
}

/**
 * Force-refresh — limpia caches y hace fetch fresh inmediato.
 * Usado por hot-reload tras cambios admin.
 */
export async function refreshBrandContract(
  baseUrl = '',
): Promise<BrandContract> {
  clearBrandContractCache();
  const fetched = await fetchFresh(baseUrl);
  return fetched ?? BRAND_DEFAULTS;
}

export function clearBrandContractCache(): void {
  _memoryCache = null;
  if (typeof window !== 'undefined') {
    try {
      sessionStorage.removeItem(CACHE_KEY);
    } catch {
      // ignore
    }
  }
}

/**
 * Hook React que devuelve el brand contract resuelto.
 *
 * - Cache instant first paint.
 * - Background poll cada 60s para detectar cambios admin sin
 *   reboot del kiosk.
 * - Re-render automático si el brand cambió.
 */
export function useBrandContract(baseUrl = ''): BrandContract {
  const [contract, setContract] = useState<BrandContract>(
    () => _memoryCache?.data ?? readSession()?.data ?? BRAND_DEFAULTS,
  );

  useEffect(() => {
    let cancelled = false;

    const sync = async () => {
      const next = await fetchBrandContract(baseUrl);
      if (cancelled) return;
      setContract(prev => (brandsEqual(prev, next) ? prev : next));
    };

    void sync();
    const id = window.setInterval(() => void sync(), POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [baseUrl]);

  return contract;
}
