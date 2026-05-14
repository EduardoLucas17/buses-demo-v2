# -*- coding: utf-8 -*-
"""
Nodos DISAMBIG_TERMINAL_ORIGIN / DISAMBIG_TERMINAL_DEST.

Cuando una ciudad tiene múltiples terminales y el cliente no
especificó cuál, este nodo lista los disponibles y captura la
elección.

El cliente puede dar AMBOS terminales en una sola frase
("plaza norte y collasuyo"). Probamos extraer ambos — el de origen
con scope=origin_city, el de destino con scope=destination_city.
Si solo dio uno, el siguiente turno volverá a SEARCH_TRIPS y router
decidirá qué falta.

Diseño: lógica única ``_handle_disambig(state, config, side)`` con
2 wrappers públicos uno por side. Evita duplicar ~50 líneas como en
el builder original.
"""

from __future__ import annotations

from ..helpers import env_from_config
from ..helpers.catalog import (
    resolve_terminal_canonical,
    terminals_of_city,
)
from ..templating import render


def _handle_disambig(state, config, side):
    """side: 'origin' o 'dest'."""
    env = env_from_config(config)
    if side == "origin":
        primary_city_key = "origin_city"
        primary_term_key = "origin_terminal"
        primary_offered_key = "last_offered_origin_terminals"
        primary_multi_flag = "has_multiple_origin_terminals"
        secondary_city_key = "destination_city"
        secondary_term_key = "destination_terminal"
        secondary_multi_flag = "has_multiple_dest_terminals"
        template_name = "disambig_terminal_origin"
        template_var = "origin_city"
        step_name = "DISAMBIG_TERMINAL_ORIGIN"
    else:
        primary_city_key = "destination_city"
        primary_term_key = "destination_terminal"
        primary_offered_key = "last_offered_dest_terminals"
        primary_multi_flag = "has_multiple_dest_terminals"
        secondary_city_key = "origin_city"
        secondary_term_key = "origin_terminal"
        secondary_multi_flag = "has_multiple_origin_terminals"
        template_name = "disambig_terminal_dest"
        template_var = "destination_city"
        step_name = "DISAMBIG_TERMINAL_DEST"

    primary_city = state.get(primary_city_key)
    user = (state.get("last_inbound") or "").strip()
    terminals = terminals_of_city(env, primary_city)

    if not user:
        return {
            "last_outbound": render(
                template_name,
                **{template_var: primary_city or "esa ciudad"},
                terminals=terminals,
            ),
            primary_offered_key: terminals,
            "current_step": step_name,
        }

    update = {
        "current_step": step_name,
        "last_inbound": "",
        "last_outbound": "",
    }
    secondary_city = state.get(secondary_city_key)
    primary_canonical = resolve_terminal_canonical(env, user, primary_city)
    if primary_canonical:
        update[primary_term_key] = primary_canonical
        update[primary_multi_flag] = False

    secondary_canonical = resolve_terminal_canonical(env, user, secondary_city)
    if secondary_canonical and secondary_canonical != primary_canonical:
        update[secondary_term_key] = secondary_canonical
        update[secondary_multi_flag] = False

    if not primary_canonical:
        # No matchó — re-listamos terminales en lugar de rechazar.
        update["last_inbound"] = user
        update["last_outbound"] = render(
            template_name,
            **{template_var: primary_city or "esa ciudad"},
            terminals=terminals,
        )
        update[primary_offered_key] = terminals
    else:
        update[primary_offered_key] = []
    return update


def disambig_terminal_origin(state, config):
    return _handle_disambig(state, config, side="origin")


def disambig_terminal_dest(state, config):
    return _handle_disambig(state, config, side="dest")
