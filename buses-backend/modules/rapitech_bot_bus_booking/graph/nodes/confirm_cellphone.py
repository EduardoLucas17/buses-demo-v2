# -*- coding: utf-8 -*-
"""
Nodo CONFIRM_CELLPHONE.

Propone el JID detectado, espera confirmación o nuevo número.
"""

from __future__ import annotations

import re

from odoo.addons.rapitech_bot_engine.graph.nlu import extract_with_retry

from ..helpers import env_from_config
from ..helpers.format import format_phone
from ..schemas import PhoneExtraction
from ..templating import render


def confirm_cellphone(state, config):
    env = env_from_config(config)
    user = (state.get("last_inbound") or "").strip()
    raw_jid = state.get("cellphone_jid_raw") or ""
    if not raw_jid:
        # Parsear el remote_jid (formato +51999@s.whatsapp.net) →
        # solo dígitos. Esto NO es regex de habla — es parsing de
        # identifier técnico canal-específico.
        rj = state.get("remote_jid") or ""
        digits = re.sub(r"\D+", "", rj.split("@")[0])
        raw_jid = digits

    formatted = format_phone(raw_jid)

    if not user:
        return {
            "cellphone_jid_raw": raw_jid,
            "last_outbound": render(
                "confirm_cellphone",
                phone_formatted=formatted or "(sin detectar)",
            ),
            "current_step": "CONFIRM_CELLPHONE",
        }

    parsed = extract_with_retry(
        env,
        user,
        PhoneExtraction,
        hint=f"Número detectado del chat: {raw_jid}.",
    )
    if parsed and parsed.intent == "change" and parsed.new_phone:
        return {
            "cellphone": parsed.new_phone,
            "cellphone_confirmed": True,
            "last_inbound": "",
            "last_outbound": "",
            "current_step": "CONFIRM_CELLPHONE",
        }
    if parsed and parsed.intent == "confirm" and raw_jid:
        return {
            "cellphone": raw_jid,
            "cellphone_confirmed": True,
            "last_inbound": "",
            "last_outbound": "",
            "current_step": "CONFIRM_CELLPHONE",
        }
    return {
        "last_outbound": render(
            "retry_unparsed",
            retry_hint="¿Te llamo a este número o me das otro?",
        ),
        "current_step": "CONFIRM_CELLPHONE",
    }
