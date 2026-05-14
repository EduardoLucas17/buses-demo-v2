# -*- coding: utf-8 -*-
"""
AbstractModel ``rapitech.bot.bus_booking``.

Capa **dominio** del bot conversacional para venta de pasajes de
bus. Hereda de ``rapitech.bot.engine`` y registra:

- 23 nodos del flujo (``graph.nodes.NODE_HANDLERS``).
- Router determinístico (``graph.router.route``).
- State schema (``graph.state.BookingState``).

NO sabe de canal (WhatsApp, kiosk). Los canales heredan este modelo
y sobrescriben los nodos que rinden output específico de canal.

NO contiene lógica de los nodos — solo orquesta la registración.
Los nodos son funciones puras (testeables sin Odoo) que viven en
``graph/nodes/``.
"""

from __future__ import annotations

import logging

from odoo import api, models

_logger = logging.getLogger(__name__)


class BusBookingBot(models.AbstractModel):
    _name = "rapitech.bot.bus_booking"
    _inherit = "rapitech.bot.engine"
    _description = "Bot dominio bus_booking (venta de pasajes)"

    @api.model
    def build(self):
        """Compila el grafo con topología booking-específica.

        Usa ``compile_booking_graph`` en vez del ``build_graph`` genérico
        del engine porque el router ``route()`` nunca retorna ``__end__``
        — necesita el wrapper ``_continue_or_end`` para terminar turns.
        """
        from ..graph.builder import compile_booking_graph

        return compile_booking_graph(checkpointer=self._get_checkpointer())

    def _get_node_handlers(self):
        """Diccionario de los 23 nodos del flujo bus_booking.

        Cada handler es una función pura
        ``def node(state, config) -> state_delta``.
        """
        from ..graph.nodes import NODE_HANDLERS

        return NODE_HANDLERS

    def _get_router(self):
        """Router determinístico que decide el siguiente nodo según
        el state actual."""
        from ..graph.router import route

        return route

    def _get_state_schema(self):
        """``BookingState`` TypedDict con ~40 slots."""
        from ..graph.state import BookingState

        return BookingState

    def _resolve_thread_id(self, state):
        """Default: ``state['remote_jid']``. Cada canal puede
        sobrescribir (kiosk usa session_uuid)."""
        jid = (state or {}).get("remote_jid")
        if not jid:
            raise ValueError(
                "No se pudo resolver thread_id: falta 'remote_jid' "
                "en state. El canal debe sobrescribir "
                "_resolve_thread_id si usa otra convención."
            )
        return jid

    def _get_initial_state(self, inbound, extra=None):
        """Crea state inicial usando ``empty_state`` del dominio."""
        from ..graph.state import empty_state

        company_id = self.env.company.id
        jid = (extra or {}).get("remote_jid") or ""
        state = empty_state(company_id, jid)
        state["last_inbound"] = inbound or ""
        if extra:
            state.update(extra)
        return state
