# -*- coding: utf-8 -*-
"""
Nodo PAX_LOOP_CONFIRM_NAME.

Confirma nombre traído por lookup, o lo captura si no hay.
"""

from __future__ import annotations

from odoo.addons.rapitech_bot_engine.graph.nlu import extract_with_retry

from ..helpers import env_from_config
from ..helpers.passenger_lookup import first_pax_without
from ..schemas import NameConfirmation
from ..state import (
    passengers_as_models,
    passengers_to_dicts,
)
from ..templating import render


def pax_loop_confirm_name(state, config):
    env = env_from_config(config)
    user = (state.get("last_inbound") or "").strip()
    pcount = int(state.get("passenger_count") or 1)
    pax = passengers_as_models(state)
    # Pax sin nombre completo O con nombre traído por lookup pero
    # todavía no ratificado por el cliente.
    idx, target = first_pax_without(
        pax[:pcount],
        lambda p: not (p.name_complete and p.name_confirmed),
    )
    if target is None:
        return {
            "last_inbound": "",
            "last_outbound": "",
            "current_step": "PAX_LOOP_CONFIRM_NAME",
        }

    if not user:
        if target.full_name:
            text = f"¿*{target.full_name}* es correcto?"
        else:
            text = "Indícame tu *nombre completo* (nombres y apellidos)."
        return {
            "current_pax_index": idx,
            "last_outbound": text,
            "current_step": "PAX_LOOP_CONFIRM_NAME",
        }

    parsed = extract_with_retry(
        env,
        user,
        NameConfirmation,
        hint=f'Cliente revisa el nombre "{target.full_name}".',
    )

    if parsed and parsed.intent == "confirm" and target.full_name:
        # Batch confirm: si hay varios pax con name_complete pero no
        # confirmed (todos vinieron de lookup), confirmamos a todos.
        confirmed_count = 0
        for j, p in enumerate(pax[:pcount]):
            if p.name_complete and not p.name_confirmed:
                p.name_confirmed = True
                pax[j] = p
                confirmed_count += 1
        next_idx = min(idx + 1, max(pcount - 1, 0)) if idx + 1 < pcount else idx
        return {
            "current_pax_index": next_idx,
            "passengers": passengers_to_dicts(pax),
            "last_inbound": "",
            "last_outbound": "",
            "current_step": "PAX_LOOP_CONFIRM_NAME",
        }

    if parsed and parsed.intent == "provide_new" and (parsed.first_name or parsed.paternal_surname):
        target.first_name = parsed.first_name or target.first_name
        target.paternal_surname = parsed.paternal_surname or target.paternal_surname
        if parsed.maternal_surname is not None:
            target.maternal_surname = parsed.maternal_surname
        target.name_source = "user"
        target.name_confirmed = True
        pax[idx] = target
        return {
            "passengers": passengers_to_dicts(pax),
            "current_pax_index": idx,
            "last_inbound": "",
            "last_outbound": "",
            "current_step": "PAX_LOOP_CONFIRM_NAME",
        }

    return {
        "last_outbound": render(
            "retry_unparsed",
            retry_hint="¿Es correcto el nombre o me pasás los datos exactos?",
        ),
        "current_step": "PAX_LOOP_CONFIRM_NAME",
    }
