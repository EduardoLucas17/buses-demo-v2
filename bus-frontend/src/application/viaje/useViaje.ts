import { useCallback, useMemo } from 'react';
import type {
  Screen,
  DateInfo,
  ViajeAction,
  StopSelectionPayload,
  ZoneSelectionPayload,
} from '@/src/domain/booking/types';
import { formatTime } from '@/src/domain/booking/formatTime';
import { dispatchViaje, useViajeStore } from '@/src/application/viaje/viajeStore';
import { selectViajeState } from '@/src/application/viaje/viajeSelectors';
import { kioskPortAsync } from '@/src/application/kiosk/kioskAsyncPortBridge';
import {
  KIOSK_VOICE_CONTEXT_RESET,
  type KioskVoiceContextResetDetail,
} from '@/src/shared/events/kioskVoiceEvents';
import { isStairSeatId } from '@/src/domain/booking/seatMapIdentity';

/**
 * Acciones del flujo sin suscripción al store (identidad estable; no re-render por cambios de estado).
 */
export function useViajeCommands() {
  const dispatch = useCallback((action: ViajeAction) => {
    dispatchViaje(action);
  }, []);

  const setScreen = useCallback((screen: Screen) => {
    dispatchViaje({ type: 'SET_SCREEN', payload: screen });
  }, []);

  const setOrigin = useCallback((origin: StopSelectionPayload) => {
    dispatchViaje({ type: 'SET_ORIGIN', payload: origin });
  }, []);

  const setDestination = useCallback((destination: StopSelectionPayload) => {
    dispatchViaje({ type: 'SET_DESTINATION', payload: destination });
  }, []);

  const setOriginZone = useCallback((payload: ZoneSelectionPayload) => {
    dispatchViaje({ type: 'SET_ORIGIN_ZONE', payload });
  }, []);

  const setDestinationZone = useCallback((payload: ZoneSelectionPayload | null) => {
    dispatchViaje({ type: 'SET_DESTINATION_ZONE', payload });
  }, []);

  const setDate = useCallback((date: DateInfo | null) => {
    dispatchViaje({ type: 'SET_DATE', payload: date });
  }, []);

  const setRoundTrip = useCallback((roundTrip: boolean) => {
    dispatchViaje({ type: 'SET_ROUND_TRIP', payload: roundTrip });
  }, []);

  const setReturnDate = useCallback((returnDate: DateInfo | null) => {
    dispatchViaje({ type: 'SET_RETURN_DATE', payload: returnDate });
  }, []);

  const toggleSeat = useCallback((id: string) => {
    if (isStairSeatId(id)) return;

    const s = useViajeStore.getState();
    const seat = s.seats.find(x => x.id === id);
    if (!seat || seat.status === 'occupied') return;

    const maxSeats =
      s.bookingLeg === 'return' ? Math.max(0, s.passengers.length) : 5;

    if (seat.status === 'selected') {
      dispatchViaje({ type: 'REMOVE_SEAT', payload: id });
    } else {
      if (s.selectedSeats.length >= maxSeats) return;
      dispatchViaje({ type: 'ADD_SEAT', payload: seat });
    }
  }, []);

  const emitVoiceContextReset = useCallback((detail: KioskVoiceContextResetDetail) => {
    window.dispatchEvent(new CustomEvent(KIOSK_VOICE_CONTEXT_RESET, { detail }));
  }, []);

  const handleBack = useCallback(() => {
    const state = useViajeStore.getState();
    const { screen } = state;
    if (screen === 'TERMINAL_SELECT') {
      dispatchViaje({ type: 'SET_SCREEN', payload: 'SEARCH' });
      emitVoiceContextReset({ mode: 'nav-back', from: screen, to: 'SEARCH' });
      return;
    }
    if (screen === 'SEARCH') {
      dispatchViaje({ type: 'SET_SCREEN', payload: 'WELCOME' });
      emitVoiceContextReset({ mode: 'nav-back', from: screen, to: 'WELCOME' });
      return;
    }
    if (screen === 'BUS_LISTING') {
      dispatchViaje({ type: 'SET_SCREEN', payload: 'TERMINAL_SELECT' });
      emitVoiceContextReset({ mode: 'nav-back', from: screen, to: 'TERMINAL_SELECT' });
      return;
    }
    if (screen === 'SEAT_SELECTION') {
      dispatchViaje({ type: 'SET_SCREEN', payload: 'BUS_LISTING' });
      emitVoiceContextReset({ mode: 'nav-back', from: screen, to: 'BUS_LISTING' });
      return;
    }
    if (screen === 'PASSENGER_DATA') {
      void (async () => {
        try {
          const port = kioskPortAsync();
          if (state.outboundHoldId != null) await port.holdRelease(state.outboundHoldId);
          if (state.returnHoldId != null) await port.holdRelease(state.returnHoldId);
        } catch {
          /* liberar en servidor es best-effort */
        }
        dispatchViaje({ type: 'SET_HOLD_IDS', payload: { outbound: null, return: null } });
        dispatchViaje({ type: 'SET_TIME_LEFT', payload: 300 });
        dispatchViaje({ type: 'SET_SCREEN', payload: 'SEAT_SELECTION' });
        emitVoiceContextReset({ mode: 'nav-back', from: screen, to: 'SEAT_SELECTION' });
      })();
      return;
    }
    if (screen === 'PAYMENT') {
      dispatchViaje({ type: 'SET_SCREEN', payload: 'PASSENGER_DATA' });
      emitVoiceContextReset({ mode: 'nav-back', from: screen, to: 'PASSENGER_DATA' });
    }
  }, [emitVoiceContextReset]);

  const handleReset = useCallback(() => {
    const state = useViajeStore.getState();
    void (async () => {
      try {
        const port = kioskPortAsync();
        if (state.outboundHoldId != null) await port.holdRelease(state.outboundHoldId);
        if (state.returnHoldId != null) await port.holdRelease(state.returnHoldId);
      } catch {
        /* */
      }
      dispatchViaje({ type: 'RESET' });
    })();
  }, []);

  return useMemo(
    () => ({
      dispatch,
      setScreen,
      setOrigin,
      setDestination,
      setOriginZone,
      setDestinationZone,
      setDate,
      setRoundTrip,
      setReturnDate,
      toggleSeat,
      handleBack,
      handleReset,
    }),
    [
      dispatch,
      setScreen,
      setOrigin,
      setDestination,
      setOriginZone,
      setDestinationZone,
      setDate,
      setRoundTrip,
      setReturnDate,
      toggleSeat,
      handleBack,
      handleReset,
    ]
  );
}

export function useViaje() {
  const state = useViajeStore(selectViajeState);
  const commands = useViajeCommands();
  return {
    state,
    ...commands,
    formatTime,
  };
}
