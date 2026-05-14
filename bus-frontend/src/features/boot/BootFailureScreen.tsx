/**
 * BootFailureScreen — UX tiered cuando el backend kiosk no
 * responde al boot.
 *
 * Tiered escalation (research kiosks producción):
 * - 0-5s     silent (no UI extra)
 * - 5-15s    "Conectando…" + M3 loader
 * - 15-30s   "Reconectando…" silent backoff
 * - >30s     full-screen "Kiosko fuera de servicio temporalmente,
 *            llame al operador" + auto-retry cada 10s
 *
 * Patrón anti-pánico: nunca mostrar raw errores / códigos HTTP /
 * stack traces a usuario kiosk público. Siempre fallback amable.
 *
 * Operator phone viene del brand contract (ampliable más adelante).
 */

import { useEffect, useState } from 'react';
import { Phone, WarningCircle } from '@phosphor-icons/react';
import { Spinner } from '@/src/components/ui/m3';

export type BootStatus = 'idle' | 'connecting' | 'reconnecting' | 'failed';

export interface BootFailureScreenProps {
  /**
   * Cuándo arrancó el intento de boot (timestamp ms). El componente
   * decide qué tier mostrar según `Date.now() - startedAtMs`.
   */
  startedAtMs: number;
  /** Re-intenta el boot (resetea startedAtMs externalmente). */
  onRetry: () => void;
  /** Teléfono del operador para fallback (default Rapitech). */
  operatorPhone?: string;
}

const TIER_5S = 5_000;
const TIER_15S = 15_000;
const TIER_30S = 30_000;
const RETRY_INTERVAL_MS = 10_000;

export function BootFailureScreen({
  startedAtMs,
  onRetry,
  operatorPhone = '0800-12345',
}: BootFailureScreenProps) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  const elapsed = now - startedAtMs;

  // Tier <5s: silent.
  if (elapsed < TIER_5S) return null;

  // Tier 5-15s: "Conectando…"
  if (elapsed < TIER_15S) {
    return (
      <BootOverlay>
        <Spinner size="lg" />
        <p className="text-title-large font-medium">Conectando…</p>
      </BootOverlay>
    );
  }

  // Tier 15-30s: "Reconectando…"
  if (elapsed < TIER_30S) {
    return (
      <BootOverlay>
        <Spinner size="lg" />
        <p className="text-title-large font-medium">Reconectando…</p>
        <p className="text-body-medium text-on-surface-variant">
          Estamos recuperando la conexión, un momento.
        </p>
      </BootOverlay>
    );
  }

  // Tier >30s: out of service + auto-retry.
  return <OutOfServiceScreen onRetry={onRetry} operatorPhone={operatorPhone} />;
}

function BootOverlay({ children }: { children: React.ReactNode }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-modal-backdrop flex flex-col items-center justify-center gap-6 bg-surface text-on-surface"
    >
      {children}
    </div>
  );
}

function OutOfServiceScreen({
  onRetry,
  operatorPhone,
}: {
  onRetry: () => void;
  operatorPhone: string;
}) {
  // Auto-retry cada 10s.
  useEffect(() => {
    const id = setInterval(onRetry, RETRY_INTERVAL_MS);
    return () => clearInterval(id);
  }, [onRetry]);

  return (
    <div
      role="alert"
      className="fixed inset-0 z-modal-backdrop flex flex-col items-center justify-center gap-8 bg-surface px-12 text-center text-on-surface"
    >
      <WarningCircle
        size={128}
        weight="duotone"
        className="text-error"
        aria-hidden
      />
      <h1 className="text-display-medium font-bold">
        Kiosko fuera de servicio temporalmente
      </h1>
      <p className="max-w-2xl text-headline-medium font-medium text-on-surface-variant">
        Estamos recuperando la conexión. Si necesitas tu boleto ahora,
        acércate a la ventanilla o llama al operador.
      </p>
      <a
        href={`tel:${operatorPhone}`}
        className="inline-flex items-center gap-3 rounded-full bg-primary px-9 py-5 text-headline-medium font-semibold text-on-primary"
      >
        <Phone size={48} weight="fill" aria-hidden />
        {operatorPhone}
      </a>
      <p className="text-label-large text-on-surface-variant">
        Reintentando automáticamente cada 10 segundos…
      </p>
    </div>
  );
}
