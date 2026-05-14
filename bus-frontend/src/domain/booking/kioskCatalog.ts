/**
 * DTOs del catálogo del kiosco (`/rapitech/kiosk/catalog` +
 * `/rapitech/kiosk/catalog/rich`): ciudades, paradas, documentos, origen
 * por defecto, destinos temáticos y rutas populares.
 *
 * Extraído de `kioskDtos.ts` para mantener cada subdominio bajo unos
 * 300 LoC (L3 del audit ruflo). `kioskDtos.ts` sigue siendo un barrel
 * que re-exporta todo para consumidores legacy.
 */
import { catalogRecord, num } from '@/src/domain/booking/_numericParse';

export interface KioskCatalogCity {
  id: number;
  name: string;
  code: string;
  img: string;
}

/** Parada (`bus.droping.point`) dentro de una zona ciudad (`bus.point`). */
export interface KioskCatalogStopRef {
  id: number;
  name: string;
}

/** Ciudad / zona (`bus.point`) con sus terminales. */
export interface KioskCatalogLocationZone {
  id: number;
  /** Nombre en Odoo (p. ej. «Lima — Terminal X» o «Terminal Moquegua»). */
  name: string;
  /** Paso «elegir ciudad»: por API suele coincidir con `name` (`bus.point` = ciudad); si falta, heurística local. */
  city_label: string;
  stops: KioskCatalogStopRef[];
}

/**
 * Deriva la etiqueta de ciudad para el listado de búsqueda cuando el `name` de `bus.point` mezcla ciudad y terminal.
 */
export function cityLabelForZone(rawName: string): string {
  const raw = (rawName ?? '').trim();
  if (!raw) return '';
  const parts = raw.split(/\s*[—–\-]\s*/);
  if (parts.length >= 2) {
    const head = parts[0]!.trim();
    if (head.length >= 2) return head;
  }
  const noPrefix = raw.replace(/^terminal\s+(de\s+)?/i, '').trim();
  return noPrefix || raw;
}

/** Reglas alineadas con `bus_catalog` / `document_validation` en Odoo. */
export interface DocumentValidationRulePayload {
  pattern?: string;
  length?: number;
  length_min?: number;
  length_max?: number;
  description?: string;
}

/** Origen por defecto del tótem; en Odoo: Ajustes del módulo de reserva de buses → Kiosco → ubicación de la máquina. */
export interface KioskCatalogDefaultOrigin {
  id: number;
  /** Nombre de la parada (`bus.droping.point`). */
  name: string;
  /** Ciudad del paso SEARCH (= `bus.point.name` / JSON `city_label` del catálogo). */
  city_label?: string;
}

/** Metadatos de `bus_catalog` en Odoo: el listado son `bus.droping.point` con un solo campo visible (`name`). */
export interface KioskCatalogHints {
  model: string;
  single_name_field: string;
  note: string;
}

/** Destino con metadata mínima para listar como opción de recomendación. */
export interface KioskCatalogThemedCity {
  id: number;
  name: string;
  code?: string;
}

/** Ruta popular: origen implícito (el del tótem), destino real del catálogo. */
export interface KioskCatalogPopularRoute {
  destination: string;
  destination_id: number;
  reason: string;
  hours?: number;
}

export interface KioskCatalog {
  cities: KioskCatalogCity[];
  date_window: {
    min_date: string;
    max_date: string;
    timezone: string;
  };
  document_types: { code: string; label: string }[];
  document_validation: Record<string, DocumentValidationRulePayload>;
  currency: string;
  /** Si viene, el front rellena origen automáticamente (el usuario puede cambiarlo). */
  default_origin?: KioskCatalogDefaultOrigin | null;
  /** Opcional: explica el modelo de paradas en Odoo (ciudad + terminal en un solo `name`). */
  catalog_hints?: KioskCatalogHints;
  /** Ciudades (`bus.point`) con terminales anidadas; si falta en API, se deduce del listado plano. */
  location_zones?: KioskCatalogLocationZone[];
  /** Zona (`bus.point`) donde está la parada por defecto del kiosco. */
  default_origin_zone_id?: number | null;

  /**
   * Campos enriquecidos (`/rapitech/kiosk/catalog/rich`): permiten al
   * asistente de voz recomendar destinos por tema («playas del norte»,
   * «sierra sur», etc.) sin tener que consultar internet. Opcionales:
   * si no vienen, el frontend funciona igual.
   */
  themed_destinations?: Record<string, KioskCatalogThemedCity[]>;
  popular_routes?: KioskCatalogPopularRoute[];
  available_themes?: string[];
  city_theme_tags?: Record<string, string[]>;
  rich_version?: string;
}

/**
 * Normaliza la respuesta JSON de `/rapitech/kiosk/catalog` para que la UI no dependa de campos opcionales sueltos.
 */
export function normalizeKioskCatalog(raw: unknown): KioskCatalog {
  const r = catalogRecord(raw) ?? {};
  const citiesRaw = Array.isArray(r.cities) ? r.cities : [];
  const cities: KioskCatalogCity[] = citiesRaw.map((row: unknown) => {
    const c = catalogRecord(row) ?? {};
    const id = num(c.id);
    return {
      id: id ?? 0,
      name: String(c.name ?? ''),
      code: String(c.code ?? ''),
      img: String(c.img ?? ''),
    };
  });

  const dw = catalogRecord(r.date_window) ?? {};
  const date_window = {
    min_date: String(dw.min_date ?? ''),
    max_date: String(dw.max_date ?? ''),
    timezone: String(dw.timezone ?? 'America/Lima'),
  };

  const docTypesRaw = Array.isArray(r.document_types) ? r.document_types : [];
  const document_types = docTypesRaw.map((d: unknown) => {
    const x = catalogRecord(d) ?? {};
    return { code: String(x.code ?? ''), label: String(x.label ?? '') };
  });

  const document_validation: Record<string, DocumentValidationRulePayload> = {};
  const dv = catalogRecord(r.document_validation);
  if (dv) {
    for (const [key, val] of Object.entries(dv)) {
      const inner = catalogRecord(val);
      if (inner) {
        document_validation[key] = inner as DocumentValidationRulePayload;
      }
    }
  }

  let default_origin: KioskCatalog['default_origin'];
  if (!('default_origin' in r)) {
    default_origin = undefined;
  } else if (r.default_origin === null) {
    default_origin = null;
  } else {
    const d = catalogRecord(r.default_origin);
    const id = d ? num(d.id) : undefined;
    if (id != null) {
      const rawCity = d && 'city_label' in d ? String(d.city_label ?? '').trim() : '';
      default_origin = {
        id,
        name: String(d?.name ?? ''),
        ...(rawCity ? { city_label: rawCity } : {}),
      };
    } else {
      default_origin = undefined;
    }
  }

  let catalog_hints: KioskCatalogHints | undefined;
  const ch = catalogRecord(r.catalog_hints);
  if (ch && typeof ch.model === 'string') {
    catalog_hints = {
      model: ch.model,
      single_name_field: String(ch.single_name_field ?? 'name'),
      note: String(ch.note ?? ''),
    };
  }

  const lzRaw = Array.isArray(r.location_zones) ? r.location_zones : [];
  let location_zones: KioskCatalogLocationZone[] = lzRaw
    .map((row: unknown) => {
      const z = catalogRecord(row) ?? {};
      const zid = num(z.id);
      const stopsRaw = Array.isArray(z.stops) ? z.stops : [];
      const stops: KioskCatalogStopRef[] = stopsRaw
        .map((s: unknown) => {
          const t = catalogRecord(s) ?? {};
          const sid = num(t.id);
          if (sid == null || sid <= 0) return null;
          return { id: sid, name: String(t.name ?? '') };
        })
        .filter((x): x is KioskCatalogStopRef => x != null);
      if (zid == null || zid <= 0 || stops.length === 0) return null;
      const name = String(z.name ?? '');
      const apiCity =
        'city_label' in z && z.city_label != null ? String(z.city_label).trim() : '';
      const city_label = apiCity || cityLabelForZone(name);
      return { id: zid, name, city_label, stops };
    })
    .filter((x): x is KioskCatalogLocationZone => x != null);

  let default_origin_zone_id: number | null | undefined;
  if ('default_origin_zone_id' in r) {
    const z = num(r.default_origin_zone_id);
    default_origin_zone_id = z != null ? z : null;
  }

  if (location_zones.length === 0 && cities.length > 0) {
    location_zones = cities.map(c => {
      const name = c.name;
      return {
        id: c.id,
        name,
        city_label: cityLabelForZone(name),
        stops: [{ id: c.id, name: c.name }],
      };
    });
    if (default_origin_zone_id == null && default_origin?.id != null) {
      default_origin_zone_id = default_origin.id;
    }
  }

  const out: KioskCatalog = {
    cities,
    date_window,
    document_types,
    document_validation,
    currency: String(r.currency ?? 'PEN'),
    default_origin,
    location_zones,
  };
  if (catalog_hints) {
    out.catalog_hints = catalog_hints;
  }
  if (default_origin_zone_id !== undefined) {
    out.default_origin_zone_id = default_origin_zone_id;
  }

  /* ── Campos enriquecidos opcionales del endpoint `/catalog/rich` ── */
  const themedRaw = catalogRecord(r.themed_destinations);
  if (themedRaw) {
    const themed: Record<string, KioskCatalogThemedCity[]> = {};
    for (const [theme, rows] of Object.entries(themedRaw)) {
      if (!Array.isArray(rows)) continue;
      const parsed = rows
        .map(row => {
          const c = catalogRecord(row);
          if (!c) return null;
          const id = num(c.id);
          const name = String(c.name ?? '').trim();
          if (id == null || !name) return null;
          const entry: KioskCatalogThemedCity = { id, name };
          if (c.code != null) entry.code = String(c.code);
          return entry;
        })
        .filter((x): x is KioskCatalogThemedCity => x !== null);
      if (parsed.length > 0) themed[theme] = parsed;
    }
    if (Object.keys(themed).length > 0) out.themed_destinations = themed;
  }

  const popularRaw = Array.isArray(r.popular_routes) ? r.popular_routes : [];
  const popular = popularRaw
    .map(row => {
      const c = catalogRecord(row);
      if (!c) return null;
      const destination = String(c.destination ?? '').trim();
      const destination_id = num(c.destination_id);
      const reason = String(c.reason ?? '').trim();
      if (!destination || destination_id == null) return null;
      const entry: KioskCatalogPopularRoute = {
        destination,
        destination_id,
        reason,
      };
      const hours = num(c.hours);
      if (hours != null) entry.hours = hours;
      return entry;
    })
    .filter((x): x is KioskCatalogPopularRoute => x !== null);
  if (popular.length > 0) out.popular_routes = popular;

  const themesRaw = Array.isArray(r.available_themes) ? r.available_themes : [];
  const themes = themesRaw.map(String).filter(Boolean);
  if (themes.length > 0) out.available_themes = themes;

  const tagsRaw = catalogRecord(r.city_theme_tags);
  if (tagsRaw) {
    const tags: Record<string, string[]> = {};
    for (const [cityId, value] of Object.entries(tagsRaw)) {
      if (!Array.isArray(value)) continue;
      const list = value.map(String).filter(Boolean);
      if (list.length > 0) tags[cityId] = list;
    }
    if (Object.keys(tags).length > 0) out.city_theme_tags = tags;
  }

  if (r.rich_version != null) out.rich_version = String(r.rich_version);

  return out;
}
