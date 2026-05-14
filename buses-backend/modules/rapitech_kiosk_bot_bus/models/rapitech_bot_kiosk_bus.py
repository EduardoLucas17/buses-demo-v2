# -*- coding: utf-8 -*-
"""
AbstractModel ``rapitech.bot.kiosk.bus``.

Capa **canal kiosk + dominio bus_booking** del bot conversacional.
Hereda ``rapitech.bot.bus_booking`` (lógica de venta de pasajes) y
override hooks canal-específicos:

- ``_resolve_thread_id`` → ``f'kiosk:{device_id}:{session_uuid}'``
  (efímero, reset por timeout ~30min, sin memoria filtrada entre
  clientes distintos).
- ``invoke()`` → inyecta ``KioskBusRenderer`` en config para que los
  nodos divergentes (CREATE_BOOKING, SHOW_SEAT_MAP, etc) lo
  consulten y rinda como kiosk espera (texto plano + ui_hints, sin
  PNG ni markdown).

NO override de nodos individuales — los nodos del dominio leen el
renderer del config y delegan. Esto permite que un mismo nodo
funcione en cualquier canal sin saber cuál.

Threading efímero: si ``state`` no trae ``session_uuid``, se genera
automáticamente con ``new_session_uuid()`` del engine. El frontend
debe persistir el ``session_uuid`` por sesión y pasarlo en cada
turn para mantener contexto. Cuando el cliente cierra la pantalla
o pasa timeout, el frontend descarta el uuid → próxima sesión es
nueva.

Convención naming:

- ``rapitech.bot.kiosk.bus`` = canal kiosk + dominio bus.
- Si mañana hay otro dominio en kiosk:
  ``rapitech.bot.kiosk.mercado``, etc.
"""

from __future__ import annotations

import logging

from odoo import models
from odoo.addons.rapitech_bot_engine.graph.threading import (
    new_session_uuid,
)

_logger = logging.getLogger(__name__)


class KioskBotBus(models.AbstractModel):
    _name = "rapitech.bot.kiosk.bus"
    _inherit = "rapitech.bot.bus_booking"
    _description = "Bot kiosk + dominio bus_booking (canal específico)"

    def _resolve_thread_id(self, state):
        """Threading efímero kiosk.

        Formato: ``kiosk:{device_id}:{session_uuid}``.

        - ``device_id``: identificador del kiosko físico
          (``state['device_id']``). Si falta → 'unknown'.
        - ``session_uuid``: UUID hex 16 chars generado por sesión
          del cliente. Si ``state`` no lo trae, se genera nuevo.

        Cron limpia checkpoints ``kiosk:*`` con last_update >30min
        para evitar memoria filtrada (futuro F-ARCH.X).
        """
        device = (state or {}).get("device_id") or "unknown"
        session = (state or {}).get("session_uuid")
        if not session:
            session = new_session_uuid()
        return f"kiosk:{device}:{session}"

    def invoke(self, inbound, state_extra=None, config_extra=None):
        """Override de ``rapitech.bot.engine.invoke`` para inyectar
        ``KioskBusRenderer`` en config['configurable']['renderer'].

        Los nodos divergentes (CREATE_BOOKING, SHOW_SEAT_MAP, etc)
        leen el renderer y delegan el rendering específico de canal.
        """
        from ..renderers import KioskBusRenderer

        cfg_extra = dict(config_extra or {})
        cfg_extra.setdefault("channel", "kiosk")

        config_for_renderer = {
            "configurable": dict(cfg_extra),
        }
        cfg_extra["renderer"] = KioskBusRenderer(config=config_for_renderer)

        return super().invoke(
            inbound,
            state_extra=state_extra,
            config_extra=cfg_extra,
        )
