/**
 * Odoo devuelve errores de sesión caducada en JSON-RPC (kiosco sin recarga de página).
 * Coincidencias típicas: inglés del core, excepción `SessionExpiredException`, variante español.
 */
export function isOdooSessionExpiredError(error: unknown): boolean {
  if (error == null) {
    return false;
  }
  const text = error instanceof Error ? error.message : String(error);
  const lower = text.toLowerCase();
  if (lower.includes('sessionexpiredexception')) {
    return true;
  }
  if (lower.includes('session expired') || lower.includes('odoo session expired')) {
    return true;
  }
  if (lower.includes('sesión') && lower.includes('expir')) {
    return true;
  }
  if (lower.includes('session') && lower.includes('expired')) {
    return true;
  }
  return false;
}
