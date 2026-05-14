# -*- coding: utf-8 -*-
"""
``WhatsappBusRenderer`` — implementación del contrato
``BusBookingRenderer`` para canal WhatsApp.

WhatsApp espera:

- Texto plano con markdown WhatsApp (``*bold*``, ``_italic_``).
- Emojis moderados.
- ``attachments`` para imágenes (PNG seat map) y PDF (voucher).
- Sin ``ui_hints`` (no hay frontend nativo en WhatsApp).

Este renderer se inyecta vía
``config['configurable']['renderer'] = WhatsappBusRenderer()``
desde el dispatch de WhatsApp al invocar el grafo.
"""

from __future__ import annotations

import logging

from odoo.addons.rapitech_bot_bus_booking.graph.helpers import (
    persona_from_config,
)
from odoo.addons.rapitech_bot_bus_booking.graph.renderer import (
    BusBookingRenderer,
)
from odoo.addons.rapitech_bot_bus_booking.graph.templating import render

_logger = logging.getLogger(__name__)


class WhatsappBusRenderer(BusBookingRenderer):
    """Renderer canal WhatsApp para nodos del dominio bus_booking."""

    def __init__(self, config=None):
        super().__init__(channel="whatsapp")
        self._config = config

    def show_seat_map(self, state, seat_map, floor, text) -> dict:
        """Adjunta PNG con el plano del piso.

        Genera el PNG via ``render_seat_map_png`` (de
        ``rapitech_context_kiosk``) y lo agrega como attachment.
        """
        try:
            from odoo.addons.rapitech_bot_bus_booking.models.rapitech_seat_map_renderer import (
                render_seat_map_png,
            )

            png = render_seat_map_png(
                seat_map,
                floor_preference=floor,
                title=f"Plano · Piso {floor}",
            )
        except Exception as error:
            _logger.warning("WhatsappBusRenderer.show_seat_map: %s", error)
            png = None

        update = {
            "seat_map_sent": True,
            "floor_preference": floor,
            "last_outbound": text,
            "current_step": "SHOW_SEAT_MAP",
        }
        if png:
            update["attachments"] = [
                {
                    "type": "image",
                    "bytes": png,
                    "caption": "",
                }
            ]
        return update

    def create_booking(
        self,
        state,
        booking_code,
        total_amount,
        passengers,
    ) -> dict:
        """Renderiza ``booking_complete.j2`` con persona inyectada.

        F-ARCH.7 (futuro): generar PDF voucher como attachment.
        """
        return {
            "last_outbound": render(
                "booking_complete",
                persona=persona_from_config(self._config),
                booking_code=booking_code,
                total_amount=total_amount,
                passengers=passengers,
            ),
            "current_step": "COMPLETE",
        }

    def payment_instructions(self, state, amount, yape_phone) -> dict:
        """Renderiza ``yape_instructions.j2`` con monto."""
        return {
            "last_outbound": render(
                "yape_instructions",
                total_amount=amount,
                yape_phone=yape_phone,
            ),
            "current_step": "COLLECT_OTP",
        }

    def card_checkout_url(self, state, url) -> dict:
        """Renderiza link MP Checkout Pro."""
        return {
            "last_outbound": render("card_checkout", url=url),
            "current_step": "CARD_CHECKOUT_URL",
        }
