# -*- coding: utf-8 -*-
"""
Nodo COLLECT_ORIGIN_CITY.

Captura la ciudad de origen del viaje. Maneja:

- Saludo simple → render ``welcome``.
- ``wants_options`` (cliente pide ver catálogo) → render ``list_origins``.
- ``recommendation_query`` (categoría tipo "playas norte") → render
  ``recommend_destinations`` con intersección catálogo.
- Extracción de origen + (opcional) destino en mismo mensaje.
- Canonicalización vía ``resolve_city_canonical``.
"""

from __future__ import annotations

from odoo.addons.rapitech_bot_engine.graph.nlu import extract

from ..helpers import env_from_config, persona_from_config
from ..helpers.catalog import (
    list_cities,
    recommend_destinations,
    resolve_city_canonical,
)
from ..schemas import JourneyExtraction
from ..templating import render


def collect_origin_city(state, config):
    env = env_from_config(config)
    user = (state.get("last_inbound") or "").strip()
    cities = list_cities(env)
    persona = persona_from_config(config, env)

    if not user:
        return {
            "last_outbound": render("ask_origin", persona=persona, cities=cities),
            "current_step": "COLLECT_ORIGIN_CITY",
        }

    parsed = extract(
        env,
        user,
        JourneyExtraction,
        hint=(
            "Tarea: clasificar el mensaje en una de estas categorías: "
            "(a) saludo simple → is_greeting=true; "
            "(b) pide ver opciones del catálogo → wants_options=true; "
            "(c) pregunta recomendaciones por categoría "
            "(playas/sierra/selva/etc) → recommendation_query con la "
            "categoría tal cual la dijo; "
            "(d) da info de viaje → completar origin/destination si los "
            'menciona. Si menciona DOS lugares ("de X a Y", "X a Y"), '
            "extrae ambos. Si menciona uno solo suelto, ponlo en origin. "
            f"Catálogo de ciudades válidas: {', '.join(cities)}."
        ),
    )
    is_clean_state = not state.get("error_count")

    # Recomendaciones por categoría (priorizar antes de wants_options).
    if parsed and parsed.recommendation_query:
        recs = recommend_destinations(env, parsed.recommendation_query)
        if recs:
            return {
                "last_outbound": render(
                    "recommend_destinations",
                    cities=recs,
                    origin_city=None,
                ),
                "last_inbound": "",
                "current_step": "COLLECT_ORIGIN_CITY",
            }
        return {
            "last_outbound": render("list_origins", cities=cities),
            "last_inbound": "",
            "current_step": "COLLECT_ORIGIN_CITY",
        }

    # Pide ver opciones del catálogo.
    if parsed and parsed.wants_options:
        return {
            "last_outbound": render("list_origins", cities=cities),
            "last_inbound": "",
            "current_step": "COLLECT_ORIGIN_CITY",
        }

    # Saludo puro o NLU sin extracción en state limpio → bienvenida.
    if parsed and parsed.is_greeting and not parsed.origin and not parsed.destination:
        return {
            "last_outbound": render("welcome", persona=persona, cities=cities),
            "last_inbound": "",
            "current_step": "COLLECT_ORIGIN_CITY",
        }
    if not parsed or not (parsed.origin or parsed.destination):
        if is_clean_state:
            return {
                "last_outbound": render("welcome", persona=persona, cities=cities),
                "last_inbound": "",
                "current_step": "COLLECT_ORIGIN_CITY",
            }
        return {
            "last_outbound": render(
                "retry_unparsed",
                retry_hint="Dime de qué ciudad vas a salir.",
            ),
            "current_step": "COLLECT_ORIGIN_CITY",
        }

    # Lugar suelto sin "a/hasta": tratarlo como origen.
    origin_raw = parsed.origin or parsed.destination

    canonical = resolve_city_canonical(env, origin_raw)
    if not canonical:
        return {
            "last_outbound": render(
                "retry_unparsed",
                retry_hint=f"No reconozco «{origin_raw}». ¿Probás con otra ciudad?",
            ),
            "current_step": "COLLECT_ORIGIN_CITY",
        }

    update = {
        "origin_city": canonical["city"],
        "has_multiple_origin_terminals": canonical["has_multiple_terminals"],
        "current_step": "COLLECT_ORIGIN_CITY",
        "last_inbound": "",
        "last_outbound": "",
        "error_count": 0,
    }
    if canonical["terminal"]:
        update["origin_terminal"] = canonical["terminal"]

    # Si el LLM extrajo destino en la misma frase, pre-poblamos.
    dest_raw = parsed.destination if parsed.origin else None
    if dest_raw and dest_raw.strip().lower() != canonical["city"].lower():
        dest_canonical = resolve_city_canonical(env, dest_raw)
        if dest_canonical and dest_canonical["city"] and dest_canonical["city"].lower() != canonical["city"].lower():
            update["destination_city"] = dest_canonical["city"]
            update["has_multiple_dest_terminals"] = dest_canonical["has_multiple_terminals"]
            if dest_canonical["terminal"]:
                update["destination_terminal"] = dest_canonical["terminal"]
    return update
