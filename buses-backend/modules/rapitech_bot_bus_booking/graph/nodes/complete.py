# -*- coding: utf-8 -*-
"""
Nodo COMPLETE — estado terminal post-booking.

Re-emite confirmación si cliente vuelve a escribir; no hace nada
nuevo.
"""

from __future__ import annotations


def complete_node(state, config):
    if state.get("booking_code"):
        return {
            "last_outbound": (f"Tu reserva *{state['booking_code']}* está confirmada. ¿Algo más con eso?"),
            "current_step": "COMPLETE",
        }
    return {"last_outbound": "", "current_step": "COMPLETE"}
