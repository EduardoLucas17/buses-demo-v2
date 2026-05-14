# -*- coding: utf-8 -*-
"""
AbstractModel ``rapitech.bot.whatsapp.bus``.

Capa **canal WhatsApp + dominio bus_booking** del bot conversacional.
Hereda ``rapitech.bot.bus_booking`` (lógica de venta de pasajes) y
override hooks canal-específicos:

- ``_resolve_thread_id`` → ``state['remote_jid']`` (jid WhatsApp).
- ``invoke()`` → inyecta ``WhatsappBusRenderer`` en config para
  que los nodos divergentes (CREATE_BOOKING, SHOW_SEAT_MAP, etc)
  lo consulten y rinda como WhatsApp espera (texto + emojis +
  attachments PNG/PDF).

NO override de nodos individuales — los nodos del dominio leen el
renderer del config y delegan. Esto permite que un mismo nodo
funcione en cualquier canal sin saber cuál.

Convención de naming:

- ``rapitech.bot.whatsapp.bus`` = canal WhatsApp + dominio bus.
- Si mañana hay otro dominio en WhatsApp:
  ``rapitech.bot.whatsapp.mercado``, etc.
"""

from __future__ import annotations

import logging

from odoo import models

_logger = logging.getLogger(__name__)


class WhatsappBotBus(models.AbstractModel):
    _name = "rapitech.bot.whatsapp.bus"
    _inherit = "rapitech.bot.bus_booking"
    _description = "Bot WhatsApp + dominio bus_booking (canal específico)"

    def _resolve_thread_id(self, state):
        """En WhatsApp, el thread_id es el JID del cliente."""
        jid = (state or {}).get("remote_jid")
        if not jid:
            raise ValueError("No se pudo resolver thread_id WhatsApp: falta 'remote_jid' en state.")
        return jid

    def invoke(self, inbound, state_extra=None, config_extra=None):
        """Override de ``rapitech.bot.engine.invoke`` para inyectar
        ``WhatsappBusRenderer`` en config['configurable']['renderer'].

        Los nodos divergentes (CREATE_BOOKING, SHOW_SEAT_MAP, etc)
        leen el renderer y delegan el rendering específico de canal.
        """
        from ..renderers import WhatsappBusRenderer

        cfg_extra = dict(config_extra or {})
        cfg_extra.setdefault("channel", "whatsapp")

        # Construir config completo para que el renderer también
        # tenga acceso al config (necesita persona_id).
        config_for_renderer = {
            "configurable": dict(cfg_extra),
        }
        cfg_extra["renderer"] = WhatsappBusRenderer(config=config_for_renderer)

        return super().invoke(
            inbound,
            state_extra=state_extra,
            config_extra=cfg_extra,
        )
