# -*- coding: utf-8 -*-
"""
Nodo CONFIRM_YAPE_PHONE.

Confirma qué número usar para el cobro Yape via Mercado Pago.

Por defecto propone el ``cellphone`` (que el cliente ya confirmó
como contacto). Si quiere usar otro, INTAKE captura el nuevo en
``parsed.phone`` y/o ``confirm_yes=False``.

Sandbox MP (CLAUDE.md regla #6): cuando provider está en
``state='test'``:

- ``111111111`` → fuerza pago rechazado.
- ``111111112`` → fuerza pago aprobado.

Pasan tal cual sin validación adicional.
"""

from __future__ import annotations

from odoo.addons.rapitech_bot_engine.graph.nlu import extract_with_retry

from ..helpers import env_from_config
from ..helpers.format import format_phone
from ..schemas import PhoneExtraction
from ..templating import render


def confirm_yape_phone(state, config):
    env = env_from_config(config)
    user = (state.get("last_inbound") or "").strip()
    default_phone = state.get("cellphone") or ""
    formatted = format_phone(default_phone) or default_phone

    if not user:
        return {
            "last_outbound": render(
                "confirm_yape_phone",
                phone_formatted=formatted,
            ),
            "current_step": "CONFIRM_YAPE_PHONE",
        }

    parsed = extract_with_retry(
        env,
        user,
        PhoneExtraction,
        hint=f"Cliente confirma usar {formatted} para Yape o da otro número.",
    )
    if parsed and parsed.intent == "change" and parsed.new_phone:
        return {
            "yape_phone": parsed.new_phone,
            "yape_phone_confirmed": True,
            "last_inbound": "",
            "last_outbound": "",
            "current_step": "CONFIRM_YAPE_PHONE",
        }
    if parsed and parsed.intent == "confirm" and default_phone:
        return {
            "yape_phone": default_phone,
            "yape_phone_confirmed": True,
            "last_inbound": "",
            "last_outbound": "",
            "current_step": "CONFIRM_YAPE_PHONE",
        }
    return {
        "last_outbound": render(
            "retry_unparsed",
            retry_hint=f"¿Uso {formatted} para tu pago Yape o me das otro número?",
        ),
        "current_step": "CONFIRM_YAPE_PHONE",
    }
