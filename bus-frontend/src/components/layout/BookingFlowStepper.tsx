import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import type { Screen } from '@/src/domain/booking/types';
import { useViajeStore } from '@/src/application/viaje/viajeStore';

const STEPS: { screen: Screen; labelKey: string }[] = [
  { screen: 'SEARCH', labelKey: 'stepper.search' },
  { screen: 'TERMINAL_SELECT', labelKey: 'stepper.terminal' },
  { screen: 'BUS_LISTING', labelKey: 'stepper.busListing' },
  { screen: 'SEAT_SELECTION', labelKey: 'stepper.seats' },
  { screen: 'PASSENGER_DATA', labelKey: 'stepper.passengers' },
  { screen: 'PAYMENT', labelKey: 'stepper.payment' },
];

function stepLabelKey(
  step: (typeof STEPS)[0],
  activeScreen: Screen,
  bookingLeg: 'outbound' | 'return',
  roundTrip: boolean
): string {
  if (!roundTrip) return step.labelKey;
  if (step.screen === 'BUS_LISTING' && activeScreen === 'BUS_LISTING' && bookingLeg === 'return') {
    return 'stepper.chooseReturn';
  }
  if (step.screen === 'SEAT_SELECTION' && activeScreen === 'SEAT_SELECTION' && bookingLeg === 'return') {
    return 'stepper.returnSeats';
  }
  return step.labelKey;
}

function stepIndexForScreen(screen: Screen): number | null {
  const i = STEPS.findIndex(s => s.screen === screen);
  return i >= 0 ? i : null;
}

type Props = {
  screen: Screen;
};

/**
 * Indicador de progreso del flujo de compra (no aplica a bienvenida ni consulta de ticket).
 */
export function BookingFlowStepper({ screen }: Props) {
  const { t } = useTranslation();
  const { bookingLeg, roundTrip } = useViajeStore(
    useShallow(s => ({ bookingLeg: s.bookingLeg, roundTrip: s.roundTrip }))
  );
  const current = stepIndexForScreen(screen);
  if (current === null) {
    return null;
  }

  return (
    <nav
      className="border-b border-outline-variant/20 bg-surface-container-low/80 px-3 py-3 sm:px-6 sm:py-3.5"
      aria-label={t('stepper.aria')}
    >
      <ol className="mx-auto flex max-w-5xl flex-wrap items-center justify-center gap-1 sm:gap-2">
        {STEPS.map((step, index) => {
          const done = index < current;
          const active = index === current;
          return (
            <li key={step.screen} className="flex items-center">
              {index > 0 ? (
                <span
                  className={`mx-1 hidden h-px w-4 shrink-0 sm:mx-2 sm:inline-block sm:w-6 ${
                    done ? 'bg-primary/50' : 'bg-outline-variant/35'
                  }`}
                  aria-hidden
                />
              ) : null}
              <div
                className={`flex items-center gap-2 rounded-full border-2 px-3 py-1.5 sm:gap-2.5 sm:px-4 sm:py-2 ${
                  active
                    ? 'border-primary bg-primary-fixed text-primary'
                    : done
                      ? 'border-primary/35 bg-primary-fixed/60 text-primary'
                      : 'border-outline-variant/40 bg-surface-container-lowest text-on-surface-variant'
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-headline text-xs font-bold sm:h-8 sm:w-8 sm:text-sm ${
                    active
                      ? 'bg-primary text-on-primary'
                      : done
                        ? 'bg-primary/90 text-on-primary'
                        : 'bg-surface-container-highest text-on-surface-variant'
                  }`}
                  aria-hidden={done}
                >
                  {done ? <Check className="h-4 w-4 sm:h-[18px] sm:w-[18px]" strokeWidth={2.5} /> : index + 1}
                </span>
                <span
                  className={`font-headline text-xs font-bold sm:text-sm ${
                    active || done ? 'text-on-surface' : 'text-on-surface-variant'
                  }`}
                >
                  {t(stepLabelKey(step, screen, bookingLeg, roundTrip))}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
