/**
 * TicketPrintStepper — determinate progress para el flujo de
 * impresión de boletos.
 *
 * Pattern recomendación research: NO usar spinner indeterminado
 * — usuarios kiosk leen "Imprimiendo…" como "se colgó". Mostrar
 * pasos: Reservando → Cobrando → Imprimiendo → Listo.
 */

import { CheckCircle, Spinner as SpinnerIcon } from '@phosphor-icons/react';
import { useKioskReducedMotion } from '@/src/shared/a11y/useKioskReducedMotion';
import { cn } from './cn';

export type TicketPrintStep =
  | 'reserving'
  | 'charging'
  | 'printing'
  | 'done';

const STEP_ORDER: TicketPrintStep[] = [
  'reserving',
  'charging',
  'printing',
  'done',
];

const STEP_LABELS: Record<TicketPrintStep, string> = {
  reserving: 'Reservando asientos',
  charging: 'Procesando pago',
  printing: 'Imprimiendo boleto',
  done: 'Listo',
};

export interface TicketPrintStepperProps {
  current: TicketPrintStep;
  className?: string;
}

export function TicketPrintStepper({
  current,
  className,
}: TicketPrintStepperProps) {
  const reduced = useKioskReducedMotion();
  const currentIdx = STEP_ORDER.indexOf(current);

  return (
    <ol
      role="list"
      className={cn('flex flex-col gap-4', className)}
      aria-label="Progreso de impresión"
    >
      {STEP_ORDER.map((step, idx) => {
        const status =
          idx < currentIdx
            ? 'done'
            : idx === currentIdx
              ? 'active'
              : 'pending';
        return (
          <li
            key={step}
            aria-current={status === 'active' ? 'step' : undefined}
            className={cn(
              'flex items-center gap-4 rounded-lg p-4',
              status === 'active' && 'bg-primary-container',
              status === 'done' && 'bg-surface-container',
              status === 'pending' && 'bg-transparent opacity-60',
            )}
          >
            <span
              className={cn(
                'inline-flex h-12 w-12 items-center justify-center rounded-full',
                status === 'done' && 'bg-primary text-on-primary',
                status === 'active' &&
                  'bg-primary text-on-primary',
                status === 'pending' &&
                  'bg-surface-container-high text-on-surface-variant',
              )}
              aria-hidden
            >
              {status === 'done' ? (
                <CheckCircle size={28} weight="fill" />
              ) : status === 'active' ? (
                <SpinnerIcon
                  size={28}
                  weight="bold"
                  className={!reduced ? 'animate-spin' : undefined}
                />
              ) : (
                <span className="text-label-large font-semibold">
                  {idx + 1}
                </span>
              )}
            </span>
            <span
              className={cn(
                'text-title-medium font-medium',
                status === 'pending' && 'text-on-surface-variant',
              )}
            >
              {STEP_LABELS[step]}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
