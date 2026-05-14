import { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { useViajeCommands } from '@/src/application/viaje/useViaje';
import { useViajeStore } from '@/src/application/viaje/viajeStore';
import { useShallow } from 'zustand/react/shallow';
import { formatTime } from '@/src/domain/booking/formatTime';
import { shellClasses } from '@/src/shared/layout/shellClasses';
import { usePrefersReducedMotion } from '@/src/shared/a11y/usePrefersReducedMotion';
import { getSlideScreenMotionProps } from '@/src/shared/a11y/screenTransition';
import { kioskUuid } from '@/src/features/payment/paymentIdempotency';
import { useMercadoPagoPublicConfig } from '@/src/features/payment/hooks/useMercadoPagoPublicConfig';
import { useInvoiceRucLookup } from '@/src/features/payment/hooks/useInvoiceRucLookup';
import { usePaymentSuccessCountdown } from '@/src/features/payment/hooks/usePaymentSuccessCountdown';
import { usePaymentContactEmail } from '@/src/features/payment/hooks/usePaymentContactEmail';
import { usePaymentHoldAutoExtend } from '@/src/features/payment/hooks/usePaymentHoldAutoExtend';
import {
  PaymentHeaderAndTimer,
  PaymentMethodTiles,
  PaymentRouteSummary,
  PaymentStickyReviewBar,
} from '@/src/features/payment/components/PaymentCheckoutBlocks';
import { PaymentAlertBanner } from '@/src/features/payment/components/PaymentAlertBanner';
import { PaymentContactFields } from '@/src/features/payment/components/PaymentContactFields';
import { PaymentSuccessOverlay, PhonePaymentModal } from '@/src/features/payment/components/PaymentOverlays';
import VirtualKeyboard from '@/src/components/ui/VirtualKeyboard';
import { usePaymentFooterDots } from '@/src/features/payment/hooks/usePaymentFooterDots';
import { isPaymentContactReady, isValidPaymentEmail } from '@/src/domain/booking/paymentContactValidation';
import { isYapePaymentFormValid } from '@/src/domain/booking/yapeFormValidation';
import { paymentTripTotalPen } from '@/src/features/payment/paymentTripTotal';
import { MercadoPagoBrick } from '@/src/features/payment/mercadoPago/MercadoPagoBrick';
import { createYapeToken } from '@/src/features/payment/mercadoPago/createYapeToken';
import type { KioskMercadoPagoPublicConfig } from '@/src/domain/booking/kioskDtos';
import { COMMON_EMAIL_DOMAINS } from '@/src/domain/booking/emailDomainSuggestions';
import {
  passengerToOdooSellDict,
  sortPassengersForHold,
} from '@/src/domain/booking/odooSellPayload';
import { useKioskBooking } from '@/src/application/kiosk/KioskBookingContext';
import { recordKioskTelemetry } from '@/src/application/kiosk/kioskTelemetry';
import { mercadoRejectionCopy, type MercadoRejectPayload } from '@/src/domain/booking/mercadoPagoRejection';
import {
  KIOSK_VOICE_OPEN_CARD,
  KIOSK_VOICE_OPEN_YAPE,
  KIOSK_VOICE_PAYMENT_ERROR,
  KIOSK_VOICE_PAYMENT_SUCCESS,
  KIOSK_VOICE_REQUEST_EMAIL_FOCUS,
} from '@/src/shared/events/kioskVoiceEvents';
import { useSyncVirtualKeyboardPresence } from '@/src/application/kiosk/useSyncVirtualKeyboardPresence';
import { STALE_HELP_IDS } from '@/src/application/kiosk/kioskStaleHelpIds';
import { useKioskStaleHelpRegistration } from '@/src/features/kiosk-stale-help/useKioskStaleHelpRegistration';
import { KioskStaleHelpBand } from '@/src/features/kiosk-stale-help/KioskStaleHelpBand';

type PaymentAlertState =
  | { kind: 'mercado_reject'; payload: MercadoRejectPayload }
  | { kind: 'plain'; message: string };

function initialPayerEmailFromStore(): string {
  return (useViajeStore.getState().passengers[0]?.email ?? '').trim();
}

function newKioskPaymentExternalRef(): string {
  return kioskUuid('KIOSK');
}

export default function Payment() {
  const { t } = useTranslation();
  const reducedMotion = usePrefersReducedMotion();
  const screenMotion = getSlideScreenMotionProps(reducedMotion);
  const port = useKioskBooking();
  const { dispatch } = useViajeCommands();
  const {
    origin,
    destination,
    date,
    roundTrip,
    returnDate,
    outboundSelectedSeats,
    returnSelectedSeats,
    passengers,
    outboundHoldId,
    returnHoldId,
    paymentSuccess,
    timeLeft,
  } = useViajeStore(
    useShallow(s => ({
      origin: s.origin,
      destination: s.destination,
      date: s.date,
      roundTrip: s.roundTrip,
      returnDate: s.returnDate,
      outboundSelectedSeats: s.outboundSelectedSeats,
      returnSelectedSeats: s.returnSelectedSeats,
      passengers: s.passengers,
      outboundHoldId: s.outboundHoldId,
      returnHoldId: s.returnHoldId,
      paymentSuccess: s.paymentSuccess,
      timeLeft: s.timeLeft,
    }))
  );
  const { dot1Ref, dot2Ref, dot3Ref } = usePaymentFooterDots();
  const [showPhoneModal, setShowPhoneModal] = useState(false);
  const [showMercadoBrick, setShowMercadoBrick] = useState(false);
  const [mercadoPublicKey, setMercadoPublicKey] = useState<string | null>(null);
  const [mercadoLoading, setMercadoLoading] = useState(false);
  const [yapeBusy, setYapeBusy] = useState(false);
  const [paymentAlert, setPaymentAlert] = useState<PaymentAlertState | null>(null);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [securityCode, setSecurityCode] = useState('');
  const [phoneActiveField, setPhoneActiveField] = useState<'phone' | 'code'>('phone');
  const [phoneKeyboardOpen, setPhoneKeyboardOpen] = useState(true);
  const mpPublicConfig = useMercadoPagoPublicConfig(port);
  /** Extiende el hold si el countdown baja de 60 s y el pago sigue abierto. */
  usePaymentHoldAutoExtend({
    port,
    enabled: !paymentSuccess,
    holdId: outboundHoldId,
    timeLeft,
  });
  const [wantsInvoice, setWantsInvoice] = useState(false);
  const [invoiceVat, setInvoiceVat] = useState('');
  const [invoiceBusinessName, setInvoiceBusinessName] = useState('');
  const [contactEmail, setContactEmail] = usePaymentContactEmail({
    passengers,
    dispatch,
    onHydrateWantsInvoice: setWantsInvoice,
    onHydrateInvoiceVat: setInvoiceVat,
    onHydrateInvoiceBusinessName: setInvoiceBusinessName,
  });
  const [bookingRegistering, setBookingRegistering] = useState(false);
  /**
   * Teclado de correo: derivado de validez + si el usuario cerró el dock (no usar setState en efecto
   * que siga a cada tecla: evita avisos «Cannot update PaymentTimer while rendering Payment»).
   */
  const [emailKeyboardDismissed, setEmailKeyboardDismissed] = useState(false);
  const prevContactEmailValid = useRef(isValidPaymentEmail(initialPayerEmailFromStore()));
  const contactEmailValid = isValidPaymentEmail(contactEmail.trim());
  const emailKeyboardOpen = !contactEmailValid && !emailKeyboardDismissed;
  /** Teclado virtual para RUC o razón social (factura). */
  const [invoiceKeyboardField, setInvoiceKeyboardField] = useState<'ruc' | 'business' | null>(null);
  const [voiceEmailHighlight, setVoiceEmailHighlight] = useState(false);
  const voiceEmailHighlightTimerRef = useRef<number | null>(null);
  const invoiceVatRef = useRef(invoiceVat);
  const invoiceBusinessNameRef = useRef(invoiceBusinessName);
  const { rucLookupBusy } = useInvoiceRucLookup({
    port,
    wantsInvoice,
    invoiceVat,
    invoiceVatRef,
    invoiceBusinessNameRef,
    onResolveBusinessName: setInvoiceBusinessName,
  });
  /** Evita doble toque en «Tarjeta» antes de que abra el brick. */
  const cardPaymentOpeningRef = useRef(false);
  /** Evita doble envío Yape antes de que arranque el estado async. */
  const yapePaymentSubmitRef = useRef(false);
  /** Una sola venta Odoo por cobro aprobado (doble submit MP/Yape → HOLD_NOT_FOUND). */
  const kioskSaleCommittedRef = useRef(false);

  /** Una referencia por visita a la pantalla de pago (alineada con external_reference en Odoo/MP). */
  const paymentExternalRef = useMemo(() => newKioskPaymentExternalRef(), []);

  const paymentVirtualKeyboardOpen = useMemo(
    () =>
      !showMercadoBrick &&
      ((!showPhoneModal && emailKeyboardOpen && invoiceKeyboardField === null) ||
        (!showPhoneModal && invoiceKeyboardField !== null) ||
        (showPhoneModal && phoneKeyboardOpen)),
    [
      showMercadoBrick,
      showPhoneModal,
      emailKeyboardOpen,
      invoiceKeyboardField,
      phoneKeyboardOpen,
    ]
  );
  useSyncVirtualKeyboardPresence(paymentVirtualKeyboardOpen);

  /** Pasó de correo válido a inválido (p. ej. borró el campo): volver a ofrecer el teclado. */
  useEffect(() => {
    if (prevContactEmailValid.current && !contactEmailValid) {
      setEmailKeyboardDismissed(false);
    }
    prevContactEmailValid.current = contactEmailValid;
  }, [contactEmailValid]);

  const tripTotalPen = useMemo(
    () => paymentTripTotalPen(passengers, outboundSelectedSeats, returnSelectedSeats),
    [passengers, outboundSelectedSeats, returnSelectedSeats]
  );

  const outboundSeatLabels = useMemo(
    () =>
      passengers.map(p => {
        const s = outboundSelectedSeats.find(x => x.id === p.outboundSeatId);
        return String(s?.id ?? p.outboundSeatId);
      }),
    [passengers, outboundSelectedSeats]
  );

  const returnSeatLabels = useMemo(
    () =>
      roundTrip
        ? passengers
            .map(p => {
              if (!p.returnSeatId) return '';
              const s = returnSelectedSeats.find(x => x.id === p.returnSeatId);
              return String(s?.id ?? p.returnSeatId);
            })
            .filter(Boolean)
        : [],
    [passengers, returnSelectedSeats, roundTrip]
  );

  const selectedPaymentMethod =
    showMercadoBrick ? 'card' : showPhoneModal || yapeBusy ? 'yape' : null;

  const paymentReady = useMemo(
    () =>
      isPaymentContactReady({
        email: contactEmail,
        wantsInvoice,
        invoiceVat,
        invoiceBusinessName,
      }),
    [contactEmail, wantsInvoice, invoiceVat, invoiceBusinessName]
  );

  const canPay = useMemo(() => paymentReady && timeLeft > 0, [paymentReady, timeLeft]);

  const paymentStaleBlockers = useMemo(
    () => [{ id: STALE_HELP_IDS.paymentContact, resolved: paymentReady }],
    [paymentReady]
  );

  useKioskStaleHelpRegistration({
    enabled:
      !paymentSuccess &&
      timeLeft > 0 &&
      !showMercadoBrick &&
      !showPhoneModal,
    screen: 'PAYMENT',
    canProceed: canPay,
    blockers: paymentStaleBlockers,
  });

  const syncPaymentContactToPassengers = useCallback(() => {
    const email = contactEmail.trim();
    const vat = invoiceVat.trim();
    const name = invoiceBusinessName.trim();
    passengers.forEach((p, index) => {
      dispatch({
        type: 'UPDATE_PASSENGER',
        payload: {
          ...p,
          /** Solo el primer pasajero (pagador) guarda el correo de contacto; los demás conservan el suyo. */
          email: index === 0 ? email : (p.email ?? ''),
          wantsInvoice,
          invoiceVat: wantsInvoice ? vat : '',
          invoiceBusinessName: wantsInvoice ? name : '',
        },
      });
    });
  }, [passengers, dispatch, contactEmail, wantsInvoice, invoiceVat, invoiceBusinessName]);

  const paymentDescription = useMemo(
    () => t('payment.tripDescription', { origin, destination }).slice(0, 255),
    [origin, destination, t]
  );

  useEffect(() => {
    invoiceVatRef.current = invoiceVat;
  }, [invoiceVat]);
  useEffect(() => {
    invoiceBusinessNameRef.current = invoiceBusinessName;
  }, [invoiceBusinessName]);

  useEffect(() => {
    if (showPhoneModal) {
      setPhoneActiveField('phone');
      setPhoneKeyboardOpen(true);
      setInvoiceKeyboardField(null);
    }
  }, [showPhoneModal]);

  useEffect(() => {
    if (showMercadoBrick) {
      setInvoiceKeyboardField(null);
    }
  }, [showMercadoBrick]);

  useEffect(() => {
    if (!wantsInvoice) {
      setInvoiceKeyboardField(null);
    }
  }, [wantsInvoice]);


  const phoneKeyboardValue = useMemo(
    () => (phoneActiveField === 'phone' ? phoneNumber : securityCode),
    [phoneActiveField, phoneNumber, securityCode]
  );

  const handlePhoneKeyboardInput = useCallback(
    (value: string) => {
      if (phoneActiveField === 'phone') {
        setPhoneNumber(value.replace(/\D/g, '').slice(0, 9));
      } else {
        setSecurityCode(value.replace(/\D/g, '').slice(0, 6));
      }
    },
    [phoneActiveField]
  );

  const handlePhoneKeyboardBackspace = useCallback(() => {
    if (phoneActiveField === 'phone') {
      setPhoneNumber(p => p.slice(0, -1));
    } else {
      setSecurityCode(c => c.slice(0, -1));
    }
  }, [phoneActiveField]);

  const clearVoiceEmailHighlight = useCallback(() => {
    setVoiceEmailHighlight(false);
    if (voiceEmailHighlightTimerRef.current) {
      window.clearTimeout(voiceEmailHighlightTimerRef.current);
      voiceEmailHighlightTimerRef.current = null;
    }
  }, []);

  const handleContactEmailChange = useCallback(
    (value: string) => {
      clearVoiceEmailHighlight();
      setContactEmail(value);
    },
    [clearVoiceEmailHighlight]
  );

  const handleEmailKeyboardInput = useCallback(
    (value: string) => {
      clearVoiceEmailHighlight();
      setContactEmail(value.slice(0, 120));
    },
    [clearVoiceEmailHighlight]
  );

  const handleEmailKeyboardBackspace = useCallback(() => {
    clearVoiceEmailHighlight();
    setContactEmail(c => c.slice(0, -1));
  }, [clearVoiceEmailHighlight]);

  const openEmailKeyboard = useCallback(() => {
    setInvoiceKeyboardField(null);
    setEmailKeyboardDismissed(false);
  }, []);

  const openInvoiceRucKeyboard = useCallback(() => {
    setInvoiceKeyboardField('ruc');
  }, []);

  const openInvoiceBusinessKeyboard = useCallback(() => {
    setInvoiceKeyboardField('business');
  }, []);

  const handleInvoiceRucKeyboardInput = useCallback((value: string) => {
    setInvoiceVat(value.replace(/\D/g, '').slice(0, 11));
  }, []);

  const handleInvoiceRucKeyboardBackspace = useCallback(() => {
    setInvoiceVat(v => v.slice(0, -1));
  }, []);

  const handleInvoiceBusinessKeyboardInput = useCallback((value: string) => {
    setInvoiceBusinessName(value.slice(0, 200));
  }, []);

  const handleInvoiceBusinessKeyboardBackspace = useCallback(() => {
    setInvoiceBusinessName(n => n.slice(0, -1));
  }, []);

  const registerSaleInOdoo = useCallback(async (): Promise<boolean> => {
    if (outboundHoldId == null) {
      setPaymentAlert({ kind: 'plain', message: t('payment.errorHold') });
      return false;
    }
    const email = contactEmail.trim();
    const vat = invoiceVat.trim();
    const invName = invoiceBusinessName.trim();
    const passengersForSell = passengers.map(p => ({
      ...p,
      email,
      wantsInvoice,
      invoiceVat: wantsInvoice ? vat : '',
      invoiceBusinessName: wantsInvoice ? invName : '',
    }));
    try {
      const sortedOut = sortPassengersForHold(passengersForSell, outboundSelectedSeats, 'outbound');
      const outPayload = sortedOut.map(passengerToOdooSellDict);
      if (roundTrip && returnHoldId != null) {
        const sortedRet = sortPassengersForHold(passengersForSell, returnSelectedSeats, 'return');
        const retPayload = sortedRet.map(passengerToOdooSellDict);
        await port.kioskSell({
          hold_id: outboundHoldId,
          passengers: outPayload,
          return_hold_id: returnHoldId,
          return_passengers: retPayload,
        });
      } else {
        await port.kioskSell({
          hold_id: outboundHoldId,
          passengers: outPayload,
        });
      }
      return true;
    } catch (e) {
      const detail = e instanceof Error ? e.message : t('payment.errorSellGeneric');
      setPaymentAlert({ kind: 'plain', message: t('payment.errorSellWithSupport', { detail }) });
      return false;
    }
  }, [
    outboundHoldId,
    returnHoldId,
    roundTrip,
    passengers,
    contactEmail,
    wantsInvoice,
    invoiceVat,
    invoiceBusinessName,
    outboundSelectedSeats,
    returnSelectedSeats,
    port,
    t,
  ]);

  const completeSuccess = useCallback(async () => {
    if (kioskSaleCommittedRef.current) {
      return;
    }
    kioskSaleCommittedRef.current = true;
    setBookingRegistering(true);
    setPaymentAlert(null);
    try {
      const ok = await registerSaleInOdoo();
      if (!ok) {
        kioskSaleCommittedRef.current = false;
        return;
      }
      setShowPhoneModal(false);
      setShowMercadoBrick(false);
      setMercadoPublicKey(null);
      dispatch({ type: 'SET_PAYMENT_SUCCESS', payload: true });
    } finally {
      setBookingRegistering(false);
    }
  }, [dispatch, registerSaleInOdoo]);

  const handleMercadoCardApproved = useCallback(async () => {
    await completeSuccess();
  }, [completeSuccess]);

  const handleMercadoCardError = useCallback((message: string) => {
    setPaymentAlert({ kind: 'plain', message });
  }, []);

  const handleMercadoCardRejected = useCallback((payload: MercadoRejectPayload) => {
    setPaymentAlert({ kind: 'mercado_reject', payload });
  }, []);

  const handlePhoneSubmit = useCallback(async () => {
    if (!isYapePaymentFormValid(phoneNumber, securityCode)) {
      return;
    }
    if (!canPay) {
      setPaymentAlert({
        kind: 'plain',
        message: timeLeft <= 0 ? t('payment.errorExpired') : t('payment.errorContact'),
      });
      return;
    }
    if (yapePaymentSubmitRef.current) {
      return;
    }
    yapePaymentSubmitRef.current = true;
    syncPaymentContactToPassengers();
    const payerEmailResolved = contactEmail.trim();
    setPaymentAlert(null);
    setYapeBusy(true);
    try {
      await port.ensureSession();
      const cfg = await port.mercadoPagoPublicConfig();
      const token = await createYapeToken(cfg.public_key, phoneNumber, securityCode);
      const res = await port.mercadoPagoProcessPayment({
        token,
        payment_method_id: 'yape',
        transaction_amount: tripTotalPen,
        payer_email: payerEmailResolved,
        description: paymentDescription,
        external_reference: paymentExternalRef,
      });
      if (res.approved || res.pending) {
        await completeSuccess();
        return;
      }
      setPaymentAlert({
        kind: 'mercado_reject',
        payload: {
          status: String(res.status),
          status_detail: res.status_detail != null ? String(res.status_detail) : undefined,
        },
      });
    } catch (e) {
      setPaymentAlert({
        kind: 'plain',
        message: e instanceof Error ? e.message : t('payment.errorYapeProcess'),
      });
    } finally {
      setYapeBusy(false);
      yapePaymentSubmitRef.current = false;
    }
  }, [
    phoneNumber,
    securityCode,
    tripTotalPen,
    contactEmail,
    canPay,
    timeLeft,
    paymentDescription,
    completeSuccess,
    paymentExternalRef,
    syncPaymentContactToPassengers,
    port,
    t,
  ]);

  const handlePhoneKeyboardAdvance = useCallback(() => {
    if (phoneActiveField === 'phone') {
      if (phoneNumber.length >= 9) {
        setPhoneActiveField('code');
        return;
      }
      setPhoneKeyboardOpen(false);
      return;
    }
    if (isYapePaymentFormValid(phoneNumber, securityCode)) {
      void handlePhoneSubmit();
      return;
    }
    setPhoneKeyboardOpen(false);
  }, [phoneActiveField, phoneNumber, securityCode, handlePhoneSubmit]);

  useEffect(() => {
    if (paymentSuccess) {
      setShowMercadoBrick(false);
      setMercadoPublicKey(null);
    }
  }, [paymentSuccess]);

  const countdown = usePaymentSuccessCountdown({
    active: paymentSuccess,
    seconds: 10,
    onDone: useCallback(() => dispatch({ type: 'RESET' }), [dispatch]),
  });

  const handlePhonePayment = useCallback(() => {
    if (!canPay) return;
    recordKioskTelemetry({ kind: 'payment_method', method: 'yape' });
    syncPaymentContactToPassengers();
    setShowPhoneModal(true);
    setShowMercadoBrick(false);
    setMercadoPublicKey(null);
    setPaymentAlert(null);
  }, [canPay, syncPaymentContactToPassengers]);

  const handleCardPayment = useCallback(async () => {
    if (!canPay || cardPaymentOpeningRef.current || bookingRegistering) return;
    cardPaymentOpeningRef.current = true;
    recordKioskTelemetry({ kind: 'payment_method', method: 'card' });
    syncPaymentContactToPassengers();
    setShowPhoneModal(false);
    setShowMercadoBrick(false);
    setMercadoPublicKey(null);
    setPaymentAlert(null);
    setMercadoLoading(true);
    try {
      await port.ensureSession();
      const cfg = await port.mercadoPagoPublicConfig();
      setMercadoPublicKey(cfg.public_key);
      setShowMercadoBrick(true);
    } catch (e) {
      setPaymentAlert({
        kind: 'plain',
        message: e instanceof Error ? e.message : t('payment.errorMpPublicKey'),
      });
    } finally {
      setMercadoLoading(false);
      cardPaymentOpeningRef.current = false;
    }
  }, [canPay, bookingRegistering, syncPaymentContactToPassengers, port, t]);

  const closeMercadoBrick = useCallback(() => {
    setShowMercadoBrick(false);
    setMercadoPublicKey(null);
    setPaymentAlert(null);
    if (!isValidPaymentEmail(contactEmail.trim())) {
      setEmailKeyboardDismissed(false);
    }
  }, [contactEmail]);

  const handleClosePhoneModal = useCallback(() => {
    setShowPhoneModal(false);
    if (!isValidPaymentEmail(contactEmail.trim())) {
      setEmailKeyboardDismissed(false);
    }
  }, [contactEmail]);

  useEffect(() => {
    const onYape = () => {
      handlePhonePayment();
    };
    const onCard = () => {
      void handleCardPayment();
    };
    window.addEventListener(KIOSK_VOICE_OPEN_YAPE, onYape);
    window.addEventListener(KIOSK_VOICE_OPEN_CARD, onCard);
    return () => {
      window.removeEventListener(KIOSK_VOICE_OPEN_YAPE, onYape);
      window.removeEventListener(KIOSK_VOICE_OPEN_CARD, onCard);
    };
  }, [handlePhonePayment, handleCardPayment]);

  useEffect(() => {
    const onRequestEmailFocus = (): void => {
      setShowPhoneModal(false);
      setShowMercadoBrick(false);
      setInvoiceKeyboardField(null);
      setVoiceEmailHighlight(true);
      if (voiceEmailHighlightTimerRef.current) {
        window.clearTimeout(voiceEmailHighlightTimerRef.current);
      }
      voiceEmailHighlightTimerRef.current = window.setTimeout(() => {
        setVoiceEmailHighlight(false);
        voiceEmailHighlightTimerRef.current = null;
      }, 20000);

      openEmailKeyboard();

      const focusEmail = (): void => {
        const el = document.getElementById('payment-contact-email');
        el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        if (el instanceof HTMLElement) {
          el.focus({ preventScroll: true });
        }
      };
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          focusEmail();
          window.setTimeout(focusEmail, 50);
        });
      });
    };
    window.addEventListener(KIOSK_VOICE_REQUEST_EMAIL_FOCUS, onRequestEmailFocus);
    return () => {
      window.removeEventListener(KIOSK_VOICE_REQUEST_EMAIL_FOCUS, onRequestEmailFocus);
      if (voiceEmailHighlightTimerRef.current) {
        window.clearTimeout(voiceEmailHighlightTimerRef.current);
        voiceEmailHighlightTimerRef.current = null;
      }
    };
  }, [openEmailKeyboard]);

  useEffect(() => {
    if (!paymentSuccess) return;
    window.dispatchEvent(new CustomEvent(KIOSK_VOICE_PAYMENT_SUCCESS));
  }, [paymentSuccess]);

  useEffect(() => {
    if (!paymentAlert) return;
    if (paymentAlert.kind === 'mercado_reject') {
      const { speech } = mercadoRejectionCopy(paymentAlert.payload, t);
      window.dispatchEvent(
        new CustomEvent(KIOSK_VOICE_PAYMENT_ERROR, {
          detail: { speech },
        })
      );
      return;
    }
    window.dispatchEvent(
      new CustomEvent(KIOSK_VOICE_PAYMENT_ERROR, {
        detail: { speech: paymentAlert.message, message: paymentAlert.message },
      })
    );
  }, [paymentAlert, t]);

  return (
    <motion.div
      key="payment"
      {...screenMotion}
      className="relative flex min-h-0 min-w-0 w-full flex-1 flex-col overflow-hidden"
    >
      <main
        className={`scroll-y-touch flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-y-contain sm:gap-6 ${shellClasses.mainPad} ${
          (emailKeyboardOpen || invoiceKeyboardField !== null) && !showPhoneModal && !showMercadoBrick
            ? 'pb-[min(28rem,55vh)] sm:pb-[min(30rem,50vh)]'
            : 'pb-36 sm:pb-40'
        }`}
      >
        <PaymentHeaderAndTimer formatTime={formatTime} timeLeft={timeLeft} />

        <PaymentStickyReviewBar
          origin={origin}
          destination={destination}
          date={date}
          roundTrip={roundTrip}
          returnDate={returnDate}
          outboundSeatLabels={outboundSeatLabels}
          returnSeatLabels={returnSeatLabels}
          totalPen={tripTotalPen}
          selectedPaymentMethod={selectedPaymentMethod}
        />

        {paymentAlert ? (
          paymentAlert.kind === 'mercado_reject' ? (
            <PaymentAlertBanner variant="mercado_reject" payload={paymentAlert.payload} t={t} />
          ) : (
            <PaymentAlertBanner variant="plain" message={paymentAlert.message} />
          )
        ) : null}

        <PaymentRouteSummary
          origin={origin}
          destination={destination}
          date={date}
          roundTrip={roundTrip}
          returnDate={returnDate}
          passengers={passengers}
          outboundSelectedSeats={outboundSelectedSeats}
          returnSelectedSeats={returnSelectedSeats}
        />

        <KioskStaleHelpBand id={STALE_HELP_IDS.paymentContact}>
          <PaymentContactFields
            email={contactEmail}
            onEmailChange={handleContactEmailChange}
            emphasizeSection={!showMercadoBrick && !showPhoneModal && !paymentSuccess}
            emailVoiceHighlight={voiceEmailHighlight}
            onRequestEmailKeyboard={openEmailKeyboard}
            emailKeyboardOpen={emailKeyboardOpen}
            wantsInvoice={wantsInvoice}
            onWantsInvoiceChange={setWantsInvoice}
            invoiceVat={invoiceVat}
            onInvoiceVatChange={setInvoiceVat}
            invoiceBusinessName={invoiceBusinessName}
            onInvoiceBusinessNameChange={setInvoiceBusinessName}
            onRequestInvoiceRucKeyboard={openInvoiceRucKeyboard}
            onRequestInvoiceBusinessKeyboard={openInvoiceBusinessKeyboard}
            invoiceKeyboardActive={invoiceKeyboardField}
            rucLookupBusy={rucLookupBusy}
          />
        </KioskStaleHelpBand>

        <PaymentMethodTiles
          onPhone={handlePhonePayment}
          onCard={() => {
            void handleCardPayment();
          }}
          methodsDisabled={
            !canPay ||
            mercadoLoading ||
            bookingRegistering ||
            yapeBusy ||
            showMercadoBrick ||
            showPhoneModal
          }
        />
        {/*
          FUTURE: opción «pagar en el celular» — enviar init_point Checkout Pro por WhatsApp (Evolution en Odoo).
          Backend: rapitech_mercado_pago_whatsapp — kiosk_whatsapp_send_mercado_checkout_link,
          POST /rapitech/kiosk/whatsapp/mercado_checkout_link. UI: recuperar componente desde historial git si se reactiva.
        */}

        {mercadoLoading && (
          <p className="text-center text-sm text-on-surface-variant">{t('payment.connectingMp')}</p>
        )}
      </main>

      {!showPhoneModal && !showMercadoBrick && (
        <footer className="fixed bottom-0 left-0 right-0 z-30 border-t border-outline-variant/15 bg-white/95 px-4 pt-5 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-xl sm:px-8 sm:pt-6 md:px-12">
          <div className="mx-auto flex max-w-4xl flex-col items-center gap-4 sm:flex-row sm:justify-between sm:gap-8">
            <div className="flex items-center gap-3">
              <div ref={dot1Ref} className="h-3 w-3 rounded-full bg-secondary" />
              <div ref={dot2Ref} className="h-3 w-3 rounded-full bg-secondary/40" />
              <div ref={dot3Ref} className="h-3 w-3 rounded-full bg-secondary/40" />
            </div>
            <p className="text-center text-xs font-medium leading-snug text-on-surface-variant sm:text-left sm:text-sm">
              {t('payment.footerMp')}
              {mpPublicConfig?.test_mode ? (
                <span className="mt-1 block text-secondary">{t('payment.mpTest')}</span>
              ) : null}
              {mpPublicConfig?.use_bricks_checkout ? (
                <span className="mt-1 block text-on-surface-variant/90">{t('payment.mpBricks')}</span>
              ) : null}
            </p>
          </div>
        </footer>
      )}

      {showMercadoBrick && mercadoPublicKey ? (
        <div
          className="fixed inset-0 z-modal flex flex-col bg-surface/98 backdrop-blur-md"
          role="dialog"
          aria-modal
          aria-label={t('payment.ariaMpPayment')}
        >
          <div className="flex items-center justify-between border-b border-outline-variant/15 px-4 py-3 sm:px-6">
            <p className="font-headline text-lg font-bold text-primary">{t('payment.mpDialogTitle')}</p>
            <button
              type="button"
              className="rounded-full border-2 border-outline-variant/25 px-4 py-2 text-sm font-bold text-primary"
              onClick={closeMercadoBrick}
            >
              {t('payment.close')}
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
            <MercadoPagoBrick
              publicKey={mercadoPublicKey}
              amount={tripTotalPen}
              payerEmail={contactEmail.trim()}
              payerDocumentNumber={(passengers[0]?.dni ?? '').replace(/\D/g, '')}
              description={paymentDescription}
              externalReference={paymentExternalRef}
              onApproved={() => void handleMercadoCardApproved()}
              onPaymentRejected={handleMercadoCardRejected}
              onError={handleMercadoCardError}
            />
          </div>
        </div>
      ) : null}

      <PhonePaymentModal
        open={showPhoneModal}
        onClose={handleClosePhoneModal}
        phoneNumber={phoneNumber}
        setPhoneNumber={setPhoneNumber}
        securityCode={securityCode}
        setSecurityCode={setSecurityCode}
        onSubmit={() => void handlePhoneSubmit()}
        formValid={
          isYapePaymentFormValid(phoneNumber, securityCode) &&
          !yapeBusy &&
          canPay
        }
        activeField={phoneActiveField}
        onActiveFieldChange={setPhoneActiveField}
        onRequestKeyboard={() => setPhoneKeyboardOpen(true)}
      />

      {emailKeyboardOpen && !showPhoneModal && !showMercadoBrick && invoiceKeyboardField === null && (
        <div className="fixed bottom-0 left-0 right-0 z-modal flex justify-center border-t border-outline-variant/20 bg-surface-container-lowest pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="w-full min-w-0 max-w-[min(100%,90vw)] px-3 py-1 sm:max-w-[min(56rem,90vw)] sm:px-6">
            <VirtualKeyboard
              isOpen
              type="email"
              maxLength={120}
              emailDomainSuggestions={COMMON_EMAIL_DOMAINS}
              onClose={() => setEmailKeyboardDismissed(true)}
              onInput={handleEmailKeyboardInput}
              onBackspace={handleEmailKeyboardBackspace}
              onSubmit={() => setEmailKeyboardDismissed(true)}
              title={t('payment.emailLabel')}
              inputValue={contactEmail}
            />
          </div>
        </div>
      )}

      {invoiceKeyboardField !== null && !showPhoneModal && !showMercadoBrick && (
        <div className="fixed bottom-0 left-0 right-0 z-modal flex justify-center border-t border-outline-variant/20 bg-surface-container-lowest pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="w-full min-w-0 max-w-[min(100%,90vw)] px-3 py-1 sm:max-w-[min(56rem,90vw)] sm:px-6">
            {invoiceKeyboardField === 'ruc' ? (
              <VirtualKeyboard
                isOpen
                type="numeric"
                maxLength={11}
                onClose={() => setInvoiceKeyboardField(null)}
                onInput={handleInvoiceRucKeyboardInput}
                onBackspace={handleInvoiceRucKeyboardBackspace}
                onSubmit={() => setInvoiceKeyboardField(null)}
                title={t('payment.rucLabel')}
                inputValue={invoiceVat}
              />
            ) : (
              <VirtualKeyboard
                isOpen
                type="alpha"
                maxLength={200}
                onClose={() => setInvoiceKeyboardField(null)}
                onInput={handleInvoiceBusinessKeyboardInput}
                onBackspace={handleInvoiceBusinessKeyboardBackspace}
                onSubmit={() => setInvoiceKeyboardField(null)}
                title={t('payment.businessNameLabel')}
                inputValue={invoiceBusinessName}
              />
            )}
          </div>
        </div>
      )}

      {showPhoneModal && phoneKeyboardOpen && (
        /**
         * z-voice-modal queda por encima del panel de Rumi (`z-voice-robot`): el modal Yape
         * ancla su teclado numérico en la parte inferior derecha, y antes
         * los botones 3 / 6 / 9 / OK quedaban tapados por la burbuja del
         * asistente. Subimos el stacking solo para este teclado — el resto
         * del modal y de la pantalla conservan su z original.
         */
        <div className="fixed bottom-0 left-0 right-0 z-voice-modal flex justify-center border-t border-outline-variant/20 bg-surface-container-lowest pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="w-full min-w-0 max-w-[min(100%,90vw)] px-3 py-1 sm:max-w-[min(56rem,90vw)] sm:px-6">
            <VirtualKeyboard
              isOpen
              onClose={() => setPhoneKeyboardOpen(false)}
              onInput={handlePhoneKeyboardInput}
              onBackspace={handlePhoneKeyboardBackspace}
              onSubmit={handlePhoneKeyboardAdvance}
              title={
                phoneActiveField === 'phone' ? t('payment.phoneField') : t('payment.codeField')
              }
              inputValue={phoneKeyboardValue}
              maxLength={phoneActiveField === 'phone' ? 9 : 6}
              type="numeric"
            />
          </div>
        </div>
      )}

      <PaymentSuccessOverlay open={paymentSuccess} countdown={countdown} dispatch={dispatch} />

      {bookingRegistering ? (
        <div
          className="fixed inset-0 z-popover flex items-center justify-center bg-black/35 px-4"
          role="status"
          aria-live="polite"
        >
          <div className="max-w-md rounded-2xl border-2 border-outline-variant/25 bg-white px-6 py-5">
            <p className="font-headline text-center text-lg font-bold text-primary">{t('payment.registering')}</p>
            <p className="mt-2 text-center text-sm text-on-surface-variant">{t('payment.registeringDesc')}</p>
          </div>
        </div>
      ) : null}
    </motion.div>
  );
}
