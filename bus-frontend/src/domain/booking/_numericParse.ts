/**
 * Helpers internos compartidos entre los DTOs del kiosco. Módulo con
 * prefijo `_` para indicar «privado dentro del dominio» — no importar
 * desde `application/` o `features/`; preferí las funciones
 * normalizadoras públicas de cada DTO.
 */

export function num(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

export function catalogRecord(v: unknown): Record<string, unknown> | null {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;
}
