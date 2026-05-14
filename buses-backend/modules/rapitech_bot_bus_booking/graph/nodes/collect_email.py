# -*- coding: utf-8 -*-
"""
Nodo COLLECT_EMAIL.

Pide email global. Si email_source=partner (lookup encontró
partner con email), confirma; sino captura.
"""

from __future__ import annotations

from odoo.addons.rapitech_bot_engine.graph.nlu import extract_with_retry

from ..helpers import env_from_config
from ..schemas import EmailExtraction
from ..templating import render


def collect_email(state, config):
    env = env_from_config(config)
    user = (state.get("last_inbound") or "").strip()
    existing = state.get("email")
    existing_source = state.get("email_source")

    if not user:
        if existing and existing_source == "partner":
            text = render("confirm_email", email=existing)
        else:
            text = render("ask_email_blank")
        return {"last_outbound": text, "current_step": "COLLECT_EMAIL"}

    parsed = extract_with_retry(
        env,
        user,
        EmailExtraction,
        hint=f"Email previo registrado: {existing or 'ninguno'}.",
    )
    if parsed and parsed.intent == "provide_new" and parsed.email:
        return {
            "email": parsed.email,
            "email_source": "user_typed",
            "last_inbound": "",
            "last_outbound": "",
            "current_step": "COLLECT_EMAIL",
        }
    if parsed and parsed.intent == "confirm" and existing:
        return {
            "email": existing,
            "last_inbound": "",
            "last_outbound": "",
            "current_step": "COLLECT_EMAIL",
        }
    return {
        "last_outbound": render(
            "retry_unparsed",
            retry_hint="Indícame tu correo (ej: nombre@dominio.com).",
        ),
        "current_step": "COLLECT_EMAIL",
    }
