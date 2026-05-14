import type { TFunction } from 'i18next';
import { getOdooJsonRpcRoot } from '@/src/config/env';

/**
 * Mensaje único para el usuario ante fallos de red / Odoo (sin PII).
 * Prioriza sin conexión y mantenimiento frente a texto genérico del servidor.
 */
export function getKioskUserFacingError(t: TFunction, error: unknown, fallbackKey: string): string {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return t('kiosk.offlineMessage');
  }
  const raw = error instanceof Error ? error.message : String(error);
  const lower = raw.toLowerCase();
  if (
    lower.includes('mantenimiento') ||
    lower.includes('maintenance') ||
    lower.includes('temporarily unavailable') ||
    raw.includes('503')
  ) {
    return t('kiosk.maintenanceMessage');
  }
  if (raw.trim()) {
    return raw;
  }
  return t(fallbackKey);
}

function showErrorStack(): boolean {
  return (
    import.meta.env.DEV ||
    import.meta.env.VITE_KIOSK_DEBUG_ERRORS === 'true' ||
    import.meta.env.VITE_KIOSK_DEBUG_ERRORS === '1'
  );
}

/**
 * Texto largo para pantallas de kiosco: mensaje + contexto (URL API, modo) y stack si debug.
 */
export function getKioskExtendedErrorReport(
  t: TFunction,
  error: unknown,
  fallbackKey: string
): string {
  const main = getKioskUserFacingError(t, error, fallbackKey);
  const lines: string[] = [
    main,
    '',
    '─────────────────────────',
    'Depuración',
    `· URL API Odoo: ${getOdooJsonRpcRoot()}`,
    `· Modo: ${import.meta.env.MODE}`,
    `· Online: ${typeof navigator !== 'undefined' ? String(navigator.onLine) : 'n/a'}`,
  ];

  if (error instanceof Error) {
    lines.push(`· Tipo: ${error.name}`);
    if (error.cause !== undefined) {
      lines.push(`· Cause: ${String(error.cause)}`);
    }
    if (error.stack) {
      if (showErrorStack()) {
        lines.push('', '— Stack —', error.stack);
      } else {
        lines.push(
          '',
          '(Para ver el stack completo: VITE_KIOSK_DEBUG_ERRORS=true en .env y nuevo build.)'
        );
      }
    }
  } else if (error !== undefined && error !== null) {
    try {
      lines.push(`· Raw: ${JSON.stringify(error)}`);
    } catch {
      lines.push(`· Raw: ${String(error)}`);
    }
  }

  return lines.join('\n');
}
