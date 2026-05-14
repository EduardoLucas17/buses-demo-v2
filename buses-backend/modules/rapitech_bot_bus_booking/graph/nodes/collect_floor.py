# -*- coding: utf-8 -*-
"""
Nodo COLLECT_FLOOR.

Captura piso preferido (1 o 2) vía ``FloorExtraction``. Muestra
summary del seat_map cuando pregunta inicial.
"""

from __future__ import annotations

from odoo.addons.rapitech_bot_engine.graph.nlu import extract

from ..helpers import env_from_config
from ..helpers.seat_map import seat_map_summary
from ..schemas import FloorExtraction
from ..templating import render


def collect_floor(state, config):
    env = env_from_config(config)
    user = (state.get("last_inbound") or "").strip()

    if not user:
        floor_summary = seat_map_summary(env, state.get("trip_id"))
        return {
            "last_outbound": render("ask_floor", floors=floor_summary),
            "current_step": "COLLECT_FLOOR",
        }

    parsed = extract(env, user, FloorExtraction, hint="Piso 1 o 2.")
    if not parsed or not parsed.floor:
        return {
            "last_outbound": render(
                "retry_unparsed",
                retry_hint="¿Piso 1 o piso 2?",
            ),
            "current_step": "COLLECT_FLOOR",
        }

    return {
        "floor_preference": parsed.floor,
        "last_inbound": "",
        "last_outbound": "",
        "current_step": "COLLECT_FLOOR",
    }
