/**
 * AiStatusStrip — header strip que muestra progreso del agente IA
 * mientras actúa sobre el kiosk.
 *
 * Estados:
 * - idle             → strip oculta.
 * - planning         → "[Rumi] armando tu viaje · …" + shimmer text.
 * - filling-field    → "Origen ✓ Destino ⋯" checklist incremental.
 * - completed-field  → mismo strip + check verde nuevo.
 * - error            → "Algo salió mal" + retry hint.
 *
 * `bot_name` viene del brand contract — NO hardcoded "Rumi".
 *
 * `role="status" aria-live="polite"` para screen readers.
 *
 * Auto-hide tras IDLE_FLUSH_MS sin nuevas actions (gestionado por
 * el store).
 */

import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle, Sparkle, WarningCircle } from '@phosphor-icons/react';
import { useBotName } from '@/src/lib/BrandProvider';
import { useAiHighlight, useAiHighlightStore } from '@/src/application/kiosk/aiHighlightStore';
import { useKioskReducedMotion } from '@/src/shared/a11y/useKioskReducedMotion';
import { cn } from './cn';

const FIELD_LABELS: Record<string, string> = {
  origin: 'Origen',
  destination: 'Destino',
  date: 'Fecha',
  bus: 'Bus',
  seats: 'Asientos',
  passengers: 'Pasajeros',
  email: 'Correo',
  cellphone: 'Celular',
  payment: 'Pago',
};

export interface AiStatusStripProps {
  className?: string;
}

export function AiStatusStrip({ className }: AiStatusStripProps) {
  const ai = useAiHighlight();
  const completed = useAiHighlightStore(s => s.completedFields);
  const botName = useBotName();
  const reduced = useKioskReducedMotion();

  const visible = ai.kind !== 'idle';

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={reduced ? { opacity: 1 } : { opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, y: -16 }}
          transition={{ duration: reduced ? 0.05 : 0.24, ease: [0.2, 0, 0, 1] }}
          className={cn(
            'pointer-events-none fixed left-1/2 top-4 z-toast -translate-x-1/2',
            'flex max-w-[calc(100vw-2rem)] items-center gap-3',
            'rounded-full bg-tertiary-container px-5 py-3',
            'text-on-tertiary-container shadow-[var(--shadow-elevation-2)]',
            className,
          )}
        >
          <SparkleIcon kind={ai.kind} reduced={reduced} />
          <span className="flex items-center gap-3 text-label-large font-medium">
            <span
              className={cn(
                'font-semibold',
                ai.kind === 'planning' &&
                  !reduced &&
                  'bg-gradient-to-r from-tertiary via-on-tertiary-container to-tertiary bg-[length:200%_100%] bg-clip-text text-transparent animate-[shimmer_2.4s_ease-in-out_infinite]',
              )}
            >
              {botName}:
            </span>
            <StatusText state={ai} />
          </span>

          {/* Checklist incremental (fields completados durante turn). */}
          {completed.length > 0 && (
            <span className="flex flex-wrap items-center gap-2 border-l-2 border-on-tertiary-container/30 pl-3">
              {completed.map(key => (
                <span
                  key={key}
                  className="inline-flex items-center gap-1 text-label-medium"
                >
                  <CheckCircle size={20} weight="fill" aria-hidden />
                  {FIELD_LABELS[key] ?? key}
                </span>
              ))}
            </span>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function SparkleIcon({
  kind,
  reduced,
}: {
  kind: 'planning' | 'filling-field' | 'completed-field' | 'error' | 'idle';
  reduced: boolean;
}) {
  if (kind === 'error') {
    return <WarningCircle size={28} weight="fill" aria-hidden />;
  }
  if (reduced) return <Sparkle size={28} weight="fill" aria-hidden />;
  return (
    <motion.span
      className="inline-flex"
      animate={{ rotate: [0, 12, -12, 0], scale: [1, 1.1, 1] }}
      transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
      aria-hidden
    >
      <Sparkle size={28} weight="fill" />
    </motion.span>
  );
}

function StatusText({
  state,
}: {
  state: ReturnType<typeof useAiHighlight>;
}) {
  switch (state.kind) {
    case 'planning':
      return <span>{state.label || 'pensando…'}</span>;
    case 'filling-field': {
      const label = FIELD_LABELS[state.fieldKey] ?? state.fieldKey;
      return (
        <span>
          completando <strong>{label}</strong>
          {state.valuePreview ? `: ${state.valuePreview}` : '…'}
        </span>
      );
    }
    case 'completed-field':
      return <span>listo</span>;
    case 'error':
      return <span>{state.message || 'algo salió mal'}</span>;
    default:
      return null;
  }
}
