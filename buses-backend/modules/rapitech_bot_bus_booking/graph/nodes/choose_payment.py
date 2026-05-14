# -*- coding: utf-8 -*-
"""
Nodo CHOOSE_PAYMENT_METHOD.

Pide al cliente elegir método de pago (yape | card) vía
``PaymentMethodExtraction``.
"""

from __future__ import annotations

from odoo.addons.rapitech_bot_engine.graph.nlu import extract

from ..helpers import env_from_config
from ..helpers.format import compute_total_amount
from ..schemas import PaymentMethodExtraction
from ..templating import render


def choose_payment_method(state, config):
    env = env_from_config(config)
    user = (state.get("last_inbound") or "").strip()
    if not user:
        total = compute_total_amount(state)
        return {
            "last_outbound": render("ask_payment_method", total_amount=total),
            "current_step": "CHOOSE_PAYMENT_METHOD",
        }
    parsed = extract(
        env,
        user,
        PaymentMethodExtraction,
        hint="Yape o tarjeta.",
    )
    if parsed and parsed.method:
        return {
            "payment_method": parsed.method,
            "last_inbound": "",
            "last_outbound": "",
            "current_step": "CHOOSE_PAYMENT_METHOD",
        }
    return {
        "last_outbound": render(
            "retry_unparsed",
            retry_hint="¿Yape o tarjeta?",
        ),
        "current_step": "CHOOSE_PAYMENT_METHOD",
    }
