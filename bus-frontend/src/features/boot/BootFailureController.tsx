/**
 * Controlador del BootFailureScreen — decide cuándo montar
 * la pantalla tiered.
 *
 * - status=success → no monta nada.
 * - status=pending y elapsed < 5s → no monta nada (silent).
 * - status=pending y elapsed ≥ 5s → BootFailureScreen tier según elapsed.
 * - status=failed → BootFailureScreen forzado tier failed.
 *
 * Retry triggers `bootstrapKioskBackend` desde fuera (callback).
 */

import { useEffect, useState } from 'react';
import { useBootStatusStore } from './bootStatusStore';
import { BootFailureScreen } from './BootFailureScreen';

interface BootFailureControllerProps {
  /** Callback que re-intenta el bootstrap. */
  onRetry: () => void;
  /** Teléfono del operador (override default 0800). */
  operatorPhone?: string;
}

export function BootFailureController({
  onRetry,
  operatorPhone,
}: BootFailureControllerProps) {
  const status = useBootStatusStore(s => s.status);
  const startedAtMs = useBootStatusStore(s => s.startedAtMs);
  const retryStore = useBootStatusStore(s => s.retry);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (status !== 'pending') return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [status]);

  // Success → no overlay.
  if (status === 'success' || status === 'idle') return null;

  // Pending pero menos de 5s → silent (BootFailureScreen también
  // retorna null pero por chequeo elapsed; este atajo evita el setInterval).
  if (status === 'pending' && now - startedAtMs < 5_000) return null;

  return (
    <BootFailureScreen
      startedAtMs={startedAtMs}
      onRetry={() => {
        retryStore();
        onRetry();
      }}
      operatorPhone={operatorPhone}
    />
  );
}
