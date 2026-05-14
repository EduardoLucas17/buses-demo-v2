# -*- coding: utf-8 -*-
"""
Nodo COLLECT_DATE.

Captura la fecha de viaje en ISO YYYY-MM-DD via ``DateExtraction``.
"""

from __future__ import annotations

from odoo.addons.rapitech_bot_engine.graph.nlu import extract

from ..helpers import env_from_config
from ..helpers.format import journey_label
from ..schemas import DateExtraction
from ..templating import render


def collect_date(state, config):
    env = env_from_config(config)
    user = (state.get("last_inbound") or "").strip()

    if not user:
        return {
            "last_outbound": render(
                "ask_date",
                origin_label=journey_label(state, "origin"),
                destination_label=journey_label(state, "destination"),
            ),
            "current_step": "COLLECT_DATE",
        }

    parsed = extract(
        env,
        user,
        DateExtraction,
        hint="Año actual: 2026. Reservas permitidas hasta 90 días.",
    )
    if not parsed or not parsed.iso_date:
        return {
            "last_outbound": render(
                "retry_unparsed",
                retry_hint='Indícame la fecha (ej: "29 abril" o "29/04/2026").',
            ),
            "current_step": "COLLECT_DATE",
        }

    return {
        "travel_date": parsed.iso_date,
        "last_inbound": "",
        "last_outbound": "",
        "current_step": "COLLECT_DATE",
    }
