# -*- coding: utf-8 -*-
"""
Nodo YAPE_INSTRUCTIONS / COLLECT_OTP (combinado).

Pide OTP de Yape al cliente.

Asume que CONFIRM_YAPE_PHONE ya estableció ``yape_phone``. La
primera entrada muestra instrucciones; respuestas siguientes
parsean el código de 6 dígitos (``OtpExtraction``).
"""

from __future__ import annotations

import logging

from odoo.addons.rapitech_bot_engine.graph.nlu import extract
from odoo.addons.rapitech_bot_engine.graph.output_renderer import (
    get_renderer,
)

from ..helpers import env_from_config
from ..helpers.format import compute_total_amount
from ..schemas import OtpExtraction

_logger = logging.getLogger(__name__)


def yape_instructions_or_otp(state, config):
    env = env_from_config(config)
    user = (state.get("last_inbound") or "").strip()

    if state.get("yape_otp"):
        return {"last_outbound": "", "current_step": "COLLECT_OTP"}

    if user:
        parsed = extract(
            env,
            user,
            OtpExtraction,
            hint="Código de 6 dígitos del Yape.",
        )
        if parsed and parsed.code:
            return {
                "yape_otp": parsed.code,
                "last_inbound": "",
                "last_outbound": "",
                "current_step": "COLLECT_OTP",
            }
        return {
            "last_outbound": "Necesito el *código de 6 dígitos* de tu app Yape.",
            "current_step": "COLLECT_OTP",
        }

    # Sin user input → mostrar instrucciones. Delegar al canal.
    total = compute_total_amount(state)
    yape_phone = state.get("yape_phone") or state.get("cellphone") or ""

    renderer = get_renderer(config)
    if renderer is None:
        _logger.error("YAPE_INSTRUCTIONS: sin renderer en config.")
        return {
            "last_outbound": f"Monto a pagar: S/ {total}.",
            "current_step": "COLLECT_OTP",
        }
    return renderer.payment_instructions(state, total, yape_phone)
