import { lazy, Suspense, useEffect } from 'react';
import { AnimatePresence } from 'motion/react';
import Header from '@/src/components/layout/Header';
import { BookingFlowStepper } from '@/src/components/layout/BookingFlowStepper';
import { useViaje } from '@/src/application/viaje/useViaje';
import { ReservationExpiredModal } from '@/src/components/kiosk/ReservationExpiredModal';
import { RouteLoadingBridge } from '@/src/components/kiosk/RouteLoadingBridge';
import { KioskLoadingLayer } from '@/src/components/kiosk/KioskLoadingLayer';
import { KioskBackgroundOrchestration } from '@/src/application/kiosk/KioskBackgroundOrchestration';
import { recordKioskTelemetry } from '@/src/application/kiosk/kioskTelemetry';
import { LocalTtsProvider } from '@/src/features/voice-assistant/local-tts';
import VoiceRobotAssistant from '@/src/features/voice-assistant/VoiceRobotAssistant';
import { KioskStaleHelpController } from '@/src/features/kiosk-stale-help/KioskStaleHelpController';
import { AiStatusStrip, TravelingGlow } from '@/src/components/ui/m3';
import { IdleAttractorController } from '@/src/features/idle/IdleAttractorController';
import { BootFailureController } from '@/src/features/boot/BootFailureController';

const Welcome = lazy(() => import('@/src/features/kiosk/screens/Welcome'));
const TerminalSelect = lazy(() => import('@/src/features/search/screens/TerminalSelect'));
const Search = lazy(() => import('@/src/features/search/screens/Search'));
const BusListing = lazy(() => import('@/src/features/bus-listing/screens/BusListing'));
const SeatSelection = lazy(() => import('@/src/features/seat-selection/screens/SeatSelection'));
const PassengerData = lazy(() => import('@/src/features/passenger-data/screens/PassengerData'));
const Payment = lazy(() => import('@/src/features/payment/screens/Payment'));
const TicketLookup = lazy(() => import('@/src/features/ticket-lookup/screens/TicketLookup'));

function AppContent() {
  const { state } = useViaje();
  const { screen } = state;

  useEffect(() => {
    recordKioskTelemetry({ kind: 'screen', screen });
  }, [screen]);

  return (
    <>
      <KioskBackgroundOrchestration />
      <ReservationExpiredModal />
      <KioskLoadingLayer />
      <AiStatusStrip />
      <TravelingGlow>
        {null}
      </TravelingGlow>
      <IdleAttractorController />
      <BootFailureController
        onRetry={() => {
          const retry = (
            window as unknown as { __kioskRetryBoot?: () => void }
          ).__kioskRetryBoot;
          retry?.();
        }}
      />
      <div className="mx-auto flex h-dvh min-h-dvh w-full max-w-[1080px] flex-col overflow-hidden bg-surface supports-[height:100dvh]:min-h-[100dvh]">
        <Header />

        <BookingFlowStepper screen={screen} />

        <VoiceRobotAssistant />

        <KioskStaleHelpController />

        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <AnimatePresence mode="wait">
              <Suspense fallback={<RouteLoadingBridge screen={screen} />}>
                {screen === 'WELCOME' && <Welcome />}
                {screen === 'TERMINAL_SELECT' && <TerminalSelect />}
                {screen === 'SEARCH' && <Search />}
                {screen === 'BUS_LISTING' && <BusListing />}
                {screen === 'SEAT_SELECTION' && <SeatSelection />}
                {screen === 'PASSENGER_DATA' && <PassengerData />}
                {screen === 'PAYMENT' && <Payment />}
                {screen === 'TICKET_LOOKUP' && <TicketLookup />}
              </Suspense>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </>
  );
}

export default function App() {
  return (
    <LocalTtsProvider>
      <AppContent />
    </LocalTtsProvider>
  );
}
