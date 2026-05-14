# -*- coding: utf-8 -*-
"""
Nodo COLLECT_PAX_COUNT.

Captura cantidad de pasajeros vía ``PaxCountExtraction``.
"""

from __future__ import annotations

from odoo.addons.rapitech_bot_engine.graph.nlu import extract

from ..helpers import env_from_config
from ..schemas import PaxCountExtraction
from ..templating import render


def collect_pax_count(state, config):
    env = env_from_config(config)
    user = (state.get("last_inbound") or "").strip()

    if not user:
        return {
            "last_outbound": "¿Cuántos pasajeros van?",
            "current_step": "COLLECT_PAX_COUNT",
        }

    parsed = extract(
        env,
        user,
        PaxCountExtraction,
        hint="Número entero entre 1 y 20.",
    )
    if not parsed or not parsed.count:
        return {
            "last_outbound": render(
                "retry_unparsed",
                retry_hint="¿Cuántas personas viajan? (un número)",
            ),
            "current_step": "COLLECT_PAX_COUNT",
        }

    return {
        "passenger_count": parsed.count,
        "last_inbound": "",
        "last_outbound": "",
        "current_step": "COLLECT_PAX_COUNT",
    }
