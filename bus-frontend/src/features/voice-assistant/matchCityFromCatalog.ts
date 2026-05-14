import { getKioskCatalogCachedSync } from '@/src/application/kiosk/kioskCatalogCache';
import type { StopSelectionPayload, ZoneSelectionPayload } from '@/src/domain/booking/types';
import { appendMoqiEventLog } from '@/src/features/voice-assistant/voiceMoqiLog';

/** Quita tildes, pasa a minúsculas y limpia puntuación para comparar con nombres del catálogo. */
export function normalizeCityQuery(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

type NamedItem = { norm: string; raw: string };

function buildNamedItems(labels: string[]): NamedItem[] {
  const seen = new Set<string>();
  const out: NamedItem[] = [];
  for (const raw of labels) {
    const t = (raw ?? '').trim();
    if (!t) continue;
    const norm = normalizeCityQuery(t);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    out.push({ norm, raw: t });
  }
  return out.sort((a, b) => b.raw.length - a.raw.length);
}

function pickFromPool(nq: string, pool: NamedItem[], logKind: string, rawQuery: string): NamedItem | null {
  if (pool.length === 0) return null;

  for (const c of pool) {
    if (nq === c.norm) {
      appendMoqiEventLog(logKind, { ok: true, raw: rawQuery, normalized: nq, resolved: c.raw, match: 'exact_normalized' });
      return c;
    }
  }

  for (const c of pool) {
    if (c.norm.length < 2) continue;
    if (nq.includes(c.norm)) {
      appendMoqiEventLog(logKind, { ok: true, raw: rawQuery, normalized: nq, resolved: c.raw, match: 'substring' });
      return c;
    }
  }

  const tokens = nq.split(/\s+/).filter(Boolean);
  for (const c of pool) {
    if (c.norm.length < 2) continue;
    if (
      tokens.some(
        t => t === c.norm || (t.length >= 3 && c.norm.startsWith(t)) || (t.length >= 3 && t.startsWith(c.norm))
      )
    ) {
      appendMoqiEventLog(logKind, { ok: true, raw: rawQuery, normalized: nq, resolved: c.raw, match: 'token' });
      return c;
    }
  }

  for (const c of pool) {
    if (c.norm.length < 3) continue;
    if (c.norm.includes(nq) && nq.length >= 3) {
      appendMoqiEventLog(logKind, { ok: true, raw: rawQuery, normalized: nq, resolved: c.raw, match: 'reverse_substring' });
      return c;
    }
  }

  return null;
}

/**
 * Paso SEARCH: coincide con **ciudad** (`bus.point` → `location_zones[].city_label` / name).
 */
export function matchZoneCityFromCatalog(raw: string): ZoneSelectionPayload | null {
  const q = raw.trim();
  if (!q) return null;

  const catalog = getKioskCatalogCachedSync();
  const zones = catalog?.location_zones ?? [];
  const nq = normalizeCityQuery(q);

  if (!catalog || zones.length === 0) {
    appendMoqiEventLog('match_zone_city', {
      ok: false,
      reason: 'no_catalog_or_empty_zones',
      raw: q,
      normalized: nq,
    });
    return null;
  }

  const labels: string[] = [];
  for (const z of zones) {
    const l = (z.city_label || z.name).trim();
    if (l) labels.push(l);
  }
  const pool = buildNamedItems(labels);
  const hit = pickFromPool(nq, pool, 'match_zone_city', q);
  if (!hit) {
    appendMoqiEventLog('match_zone_city', {
      ok: false,
      reason: 'no_match',
      raw: q,
      normalized: nq,
      sampleNames: labels.slice(0, 14),
    });
    return null;
  }

  const zone = zones.find(z => {
    const l = (z.city_label || z.name).trim();
    return l === hit.raw;
  });
  if (!zone) return null;
  return { zoneId: zone.id, name: (zone.city_label || zone.name).trim() || hit.raw };
}

/**
 * Terminal concreta (`bus.droping.point`): recorre paradas en todas las zonas + lista plana `cities` del catálogo.
 */
export function matchStopNameFromCatalog(raw: string): StopSelectionPayload | null {
  const q = raw.trim();
  if (!q) return null;

  const catalog = getKioskCatalogCachedSync();
  const nq = normalizeCityQuery(q);

  const stopNames: { id: number; name: string }[] = [];
  if (catalog?.location_zones) {
    for (const z of catalog.location_zones) {
      for (const s of z.stops) {
        const n = (s.name ?? '').trim();
        if (n) stopNames.push({ id: s.id, name: n });
      }
    }
  }
  if (catalog?.cities?.length) {
    for (const c of catalog.cities) {
      const n = (c.name ?? '').trim();
      if (n) stopNames.push({ id: c.id, name: n });
    }
  }

  if (!catalog || stopNames.length === 0) {
    appendMoqiEventLog('match_stop', {
      ok: false,
      reason: 'no_catalog_or_empty',
      raw: q,
      normalized: nq,
    });
    return null;
  }

  const pool = buildNamedItems(stopNames.map(s => s.name));
  const hit = pickFromPool(nq, pool, 'match_stop', q);
  if (!hit) {
    appendMoqiEventLog('match_stop', {
      ok: false,
      reason: 'no_match',
      raw: q,
      normalized: nq,
      sampleNames: stopNames.slice(0, 14).map(s => s.name),
    });
    return null;
  }

  const row = stopNames.find(s => s.name === hit.raw);
  if (!row) return null;
  return { name: row.name, stopId: row.id };
}

/** Compatibilidad: igual que {@link matchStopNameFromCatalog}. */
export function matchCityFromCatalog(raw: string): StopSelectionPayload | null {
  return matchStopNameFromCatalog(raw);
}

/**
 * Variante **estricta**: solo devuelve una parada cuando el nombre de la parada
 * aparece dentro de la consulta — es decir, el usuario nombró la parada concreta
 * («Centro Moquegua»), no cuando apenas mencionó la ciudad («Moquegua»).
 *
 * Diferencia con {@link matchStopNameFromCatalog}: descarta los matches tipo
 * `reverse_substring` (consulta contenida en el nombre de la parada), que son
 * la fuente del falso positivo donde el usuario dice la ciudad y el matcher
 * le asigna la primera parada de esa ciudad.
 *
 * Devuelve también `zoneId` de la zona padre cuando se encuentra, para que el
 * consumidor pueda mantener UI y store en sync.
 */
export function matchStopNameStrictlyFromCatalog(
  raw: string
): { name: string; stopId: number; zoneId?: number } | null {
  const q = raw.trim();
  if (!q) return null;

  const catalog = getKioskCatalogCachedSync();
  const nq = normalizeCityQuery(q);
  if (!catalog || nq.length === 0) return null;

  const pool: { norm: string; raw: string; stopId: number; zoneId?: number }[] = [];
  const seen = new Set<string>();
  const push = (stopId: number, name: string, zoneId?: number): void => {
    const trimmed = (name ?? '').trim();
    if (!trimmed) return;
    const norm = normalizeCityQuery(trimmed);
    if (!norm || seen.has(norm)) return;
    seen.add(norm);
    pool.push({ norm, raw: trimmed, stopId, ...(zoneId != null ? { zoneId } : {}) });
  };
  for (const z of catalog.location_zones ?? []) {
    for (const s of z.stops) push(s.id, s.name, z.id);
  }
  for (const c of catalog.cities ?? []) push(c.id, c.name);
  pool.sort((a, b) => b.raw.length - a.raw.length);

  /** Orden de prioridad sin `reverse_substring`:
   *  1) exact normalizado
   *  2) substring: `nq` incluye el nombre de la parada (nombre ⊆ consulta)
   *  3) token: un token coincide o prefiere el nombre
   */
  for (const p of pool) {
    if (p.norm === nq) {
      appendMoqiEventLog('match_stop_strict', {
        ok: true, raw: q, normalized: nq, resolved: p.raw, match: 'exact_normalized',
      });
      return { name: p.raw, stopId: p.stopId, ...(p.zoneId != null ? { zoneId: p.zoneId } : {}) };
    }
  }
  for (const p of pool) {
    if (p.norm.length < 2) continue;
    if (nq.includes(p.norm)) {
      appendMoqiEventLog('match_stop_strict', {
        ok: true, raw: q, normalized: nq, resolved: p.raw, match: 'substring',
      });
      return { name: p.raw, stopId: p.stopId, ...(p.zoneId != null ? { zoneId: p.zoneId } : {}) };
    }
  }
  const tokens = nq.split(/\s+/).filter(Boolean);
  for (const p of pool) {
    if (p.norm.length < 2) continue;
    if (tokens.some(t => t === p.norm || (t.length >= 3 && p.norm.startsWith(t)))) {
      appendMoqiEventLog('match_stop_strict', {
        ok: true, raw: q, normalized: nq, resolved: p.raw, match: 'token',
      });
      return { name: p.raw, stopId: p.stopId, ...(p.zoneId != null ? { zoneId: p.zoneId } : {}) };
    }
  }

  appendMoqiEventLog('match_stop_strict', {
    ok: false, raw: q, normalized: nq, reason: 'no_strict_match',
  });
  return null;
}
