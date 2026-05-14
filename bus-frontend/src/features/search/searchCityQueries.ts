import { normalizeText } from '@/src/features/search/searchText';

/** Todas las ciudades destino del catálogo (excepto origen), orden alfabético. Tope alto por si el API devuelve listas enormes. */
export function buildSuggestedDestinations(
  origin: string,
  cityPool: string[],
  max = 500
): string[] {
  const o = origin.trim().toLowerCase();
  const rest = cityPool.filter(c => c.trim().toLowerCase() !== o);
  rest.sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
  return rest.slice(0, Math.max(0, max));
}

export function filterDestinations(
  destQuery: string,
  origin: string,
  cityPool: string[]
): string[] {
  const q = normalizeText(destQuery.trim());
  return cityPool.filter(
    c => c !== origin && (q === '' || normalizeText(c).includes(q))
  );
}

export function filterOrigins(originQuery: string, cityPool: string[]): string[] {
  const q = normalizeText(originQuery.trim());
  return cityPool.filter(c => q === '' || normalizeText(c).includes(q));
}
