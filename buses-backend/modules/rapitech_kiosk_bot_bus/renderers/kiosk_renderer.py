# -*- coding: utf-8 -*-
"""
``KioskBusRenderer`` — implementación del contrato
``BusBookingRenderer`` para canal kiosko táctil.

Kiosko espera:

- Texto plano sin markdown WhatsApp (``*bold*`` se renderea
  literal en pantalla y suena mal en TTS).
- Sin emojis (TTS los pronuncia mal).
- SIN attachments PNG — el frontend React tiene UI nativa para
  seat map.
- ``ui_hints``: list de dicts ``{type, ...}`` que el adapter del
  canal traduce a ``VoiceAction[]`` que el frontend ejecuta:
  - ``set_screen``: navega a otra pantalla.
  - ``mark_seat``: pinta asiento elegido.
  - ``show_seat_map``: muestra plano del piso.
  - ``show_qr``: muestra QR (Yape o voucher).
  - ``print_ticket``: dispara impresión local.

Diseño Strategy pattern: el ``KioskBusRenderer`` se inyecta vía
``config['configurable']['renderer']`` desde
``rapitech.bot.kiosk.bus.invoke()``. Los nodos divergentes leen el
renderer y delegan el rendering específico.

NOTA: card_checkout_url NO aplica a kiosko (POS local). Lanza
``NotImplementedError`` heredado de ABC; el nodo escala a
``needs_human=True`` automáticamente.
"""

from __future__ import annotations

import logging

from odoo.addons.rapitech_bot_bus_booking.graph.renderer import (
    BusBookingRenderer,
)

_logger = logging.getLogger(__name__)


def _strip_markdown(text):
    """Quita markdown WhatsApp básico (`*X*`, `_X_`, `~X~`) para
    que el TTS suene natural en kiosk.

    Esto NO es regex de habla — es transformación de texto técnico
    de un formato (markdown WhatsApp) a otro (texto plano TTS).
    """
    if not text:
        return ""
    import re

    # *bold* → bold
    text = re.sub(r"\*([^*\n]+)\*", r"\1", text)
    # _italic_ → italic
    text = re.sub(r"_([^_\n]+)_", r"\1", text)
    # ~strike~ → strike
    text = re.sub(r"~([^~\n]+)~", r"\1", text)
    return text


class KioskBusRenderer(BusBookingRenderer):
    """Renderer canal kiosko táctil para nodos del dominio bus_booking."""

    def __init__(self, config=None):
        super().__init__(channel="kiosk")
        self._config = config

    def show_seat_map(self, state, seat_map, floor, text) -> dict:
        """Frontend tiene UI nativa — emite ui_hint, NO PNG."""
        return {
            "seat_map_sent": True,
            "floor_preference": floor,
            "last_outbound": _strip_markdown(text),
            "current_step": "SHOW_SEAT_MAP",
            "ui_hints": [
                {
                    "type": "show_seat_map",
                    "floor": floor,
                    "seat_map": seat_map,
                }
            ],
        }

    def create_booking(
        self,
        state,
        booking_code,
        total_amount,
        passengers,
    ) -> dict:
        """QR del voucher en pantalla + dispara impresión local."""
        return {
            "last_outbound": _strip_markdown(
                f"Reserva {booking_code} confirmada. Total S/{total_amount}. Toma tu boleto impreso."
            ),
            "current_step": "COMPLETE",
            "ui_hints": [
                {
                    "type": "show_qr",
                    "value": f"BOOKING:{booking_code}",
                    "caption": f"Ticket {booking_code}",
                },
                {
                    "type": "print_ticket",
                    "booking_code": booking_code,
                },
            ],
        }

    def payment_instructions(self, state, amount, yape_phone) -> dict:
        """QR Yape grande en pantalla + voz TTS breve."""
        return {
            "last_outbound": _strip_markdown(f"Para pagar S/{amount}, escanea el QR Yape en pantalla."),
            "current_step": "COLLECT_OTP",
            "ui_hints": [
                {
                    "type": "show_yape_qr",
                    "amount": amount,
                    "phone": yape_phone,
                }
            ],
        }

    # card_checkout_url heredado de ABC → raise NotImplementedError.
    # El nodo `card_checkout_url` lo captura y escala a needs_human.
