# -*- coding: utf-8 -*-
"""
ABC ``BusBookingRenderer`` — contrato canal-específico para nodos
divergentes del dominio bus_booking.

Diseño Strategy pattern (recomendado por consultoría F-ARCH).

Los nodos del dominio son funciones puras: la lógica de negocio
(cargar seat_map, cobrar Yape, emitir ticket) es **idéntica** entre
canales. Solo el OUTPUT diverge (PNG en WhatsApp, ui_hints en kiosk,
QR en pantalla, etc).

Cada canal debe registrar una instancia ``BusBookingRenderer`` en
``config['configurable']['renderer']`` al invocar el grafo. Los
nodos divergentes leen el renderer y delegan el render final.

Métodos del contrato:

- ``show_seat_map(state, seat_map, floor, text)`` — render del mapa
  de asientos (WhatsApp adjunta PNG, kiosk emite ui_hint nativo).
- ``create_booking(state, code, total, pax)`` — confirmación post
  emisión ticket (WhatsApp adjunta PDF voucher, kiosk muestra QR
  pantalla + imprime).
- ``payment_instructions(state, amount, phone)`` — render
  instrucciones Yape (WhatsApp texto, kiosk QR + voz TTS).
- ``card_checkout_url(state, url)`` — solo WhatsApp; kiosk lanza
  ``NotImplementedError`` (POS local, no link).

Override por canal:

- ``rapitech_whatsapp_bot_bus/renderers/whatsapp_renderer.py``
  → ``WhatsappBusRenderer(BusBookingRenderer)``.
- ``rapitech_kiosk_bot_bus/renderers/kiosk_renderer.py`` (futuro)
  → ``KioskBusRenderer(BusBookingRenderer)``.
"""

from __future__ import annotations

from abc import abstractmethod

from odoo.addons.rapitech_bot_engine.graph.output_renderer import (
    OutputRenderer,
)


class BusBookingRenderer(OutputRenderer):
    """Contrato para canales que rendering nodos del dominio
    bus_booking.

    Subclases (por canal) DEBEN implementar todos los métodos.
    """

    @abstractmethod
    def show_seat_map(self, state, seat_map, floor, text) -> dict:
        """Render del mapa de asientos.

        Args:
            state: dict del state del grafo.
            seat_map: estructura del mapa (output de
                ``bus_seat_map(trip_id)``).
            floor: int (1 o 2) del piso a mostrar.
            text: texto base a usar en ``last_outbound``.

        Returns:
            Dict con state delta. Típicamente incluye:
            - ``last_outbound`` (texto).
            - ``seat_map_sent`` (bool).
            - ``floor_preference`` (int).
            - WhatsApp: ``attachments`` con PNG.
            - kiosk: ``ui_hints`` con datos para frontend.
        """

    @abstractmethod
    def create_booking(
        self,
        state,
        booking_code,
        total_amount,
        passengers,
    ) -> dict:
        """Render de la confirmación post-emisión de ticket.

        Args:
            state: dict del state.
            booking_code: str del ticket emitido.
            total_amount: monto cobrado.
            passengers: list de Passenger Pydantic.

        Returns:
            Dict con state delta + ``current_step='COMPLETE'``.
            WhatsApp incluye ``attachments`` (PDF voucher); kiosk
            incluye ``ui_hints`` (show_qr + print_ticket).
        """

    @abstractmethod
    def payment_instructions(self, state, amount, yape_phone) -> dict:
        """Render de instrucciones de pago Yape.

        Args:
            state: dict del state.
            amount: monto a cobrar (str formateado).
            yape_phone: número Yape al que el cliente paga (display).

        Returns:
            Dict con state delta. WhatsApp texto Jinja; kiosk QR
            grande en pantalla + voz TTS.
        """

    def card_checkout_url(self, state, url) -> dict:
        """Render de URL Mercado Pago Checkout Pro (solo WhatsApp).

        Default: ``NotImplementedError`` — kiosk override para
        rechazar (POS local no usa link MP).

        WhatsApp override: render texto con link clickeable.
        """
        raise NotImplementedError(
            f"Canal {self.channel!r} no soporta card_checkout_url. Solo WhatsApp ofrece este método de pago vía URL."
        )
