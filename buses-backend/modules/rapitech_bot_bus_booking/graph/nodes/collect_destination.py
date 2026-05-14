# -*- coding: utf-8 -*-
"""
Nodo COLLECT_DESTINATION_CITY.

Captura la ciudad de destino del viaje. Maneja:

- ``wants_options`` → render ``list_destinations`` (destinos
  alcanzables desde el origen).
- ``recommendation_query`` acotado por origin → render
  ``recommend_destinations``.
- Extracción de destination, fallback a origin si el LLM puso el
  lugar suelto en el campo equivocado.
- Guard: rechaza destination == origin.
"""

from __future__ import annotations

from odoo.addons.rapitech_bot_engine.graph.nlu import extract

from ..helpers import env_from_config
from ..helpers.catalog import (
    list_cities,
    list_destinations_from,
    recommend_destinations,
    resolve_city_canonical,
)
from ..helpers.format import journey_label
from ..schemas import JourneyExtraction
from ..templating import render


def collect_destination_city(state, config):
    env = env_from_config(config)
    user = (state.get("last_inbound") or "").strip()

    if not user:
        return {
            "last_outbound": render(
                "ask_destination",
                origin_label=journey_label(state, "origin"),
            ),
            "current_step": "COLLECT_DESTINATION_CITY",
        }

    origin_city = state.get("origin_city") or ""
    parsed = extract(
        env,
        user,
        JourneyExtraction,
        hint=(
            f"Tarea: clasificar el mensaje. Origen ya confirmado: "
            f"*{origin_city}*. Categorías posibles: "
            "(a) pide opciones del catálogo → wants_options=true; "
            "(b) pregunta recomendaciones por categoría "
            "(playas/sierra/etc) → recommendation_query con la frase; "
            "(c) da info de DESTINO → destination con la ciudad/terminal. "
            'NO devuelvas el origen como destino. Si dice "de X a Y", '
            f"el DESTINO es Y (Y != {origin_city}). "
            f"Catálogo: {', '.join(list_cities(env))}."
        ),
    )

    # Recomendaciones acotadas a destinos desde el origen.
    if parsed and parsed.recommendation_query:
        recs = recommend_destinations(
            env,
            parsed.recommendation_query,
            origin_city=origin_city,
        )
        if recs:
            return {
                "last_outbound": render(
                    "recommend_destinations",
                    cities=recs,
                    origin_city=origin_city,
                ),
                "last_inbound": "",
                "current_step": "COLLECT_DESTINATION_CITY",
            }
        dests = list_destinations_from(env, origin_city)
        return {
            "last_outbound": render(
                "list_destinations",
                origin_city=origin_city,
                cities=dests,
            ),
            "last_inbound": "",
            "current_step": "COLLECT_DESTINATION_CITY",
        }

    # Lista de destinos disponibles desde el origen.
    if parsed and parsed.wants_options:
        dests = list_destinations_from(env, origin_city)
        return {
            "last_outbound": render(
                "list_destinations",
                origin_city=origin_city,
                cities=dests,
            ),
            "last_inbound": "",
            "current_step": "COLLECT_DESTINATION_CITY",
        }

    # Aceptamos `destination` si está, fallback a `origin` si solo dijo
    # un lugar suelto (LLM puede ponerlo en cualquiera).
    dest_raw = None
    if parsed:
        if parsed.destination:
            dest_raw = parsed.destination
        elif parsed.origin and (not origin_city or parsed.origin.strip().lower() != origin_city.lower()):
            dest_raw = parsed.origin
    if not dest_raw:
        return {
            "last_outbound": render(
                "retry_unparsed",
                retry_hint="¿A qué ciudad viajas?",
            ),
            "current_step": "COLLECT_DESTINATION_CITY",
        }

    # Guard: destination != origin.
    if origin_city and dest_raw.strip().lower() == origin_city.lower():
        return {
            "last_outbound": render(
                "retry_unparsed",
                retry_hint="Origen y destino no pueden ser iguales. ¿A qué ciudad vas?",
            ),
            "current_step": "COLLECT_DESTINATION_CITY",
        }

    canonical = resolve_city_canonical(env, dest_raw)
    if not canonical:
        return {
            "last_outbound": render(
                "retry_unparsed",
                retry_hint=f"No reconozco «{dest_raw}».",
            ),
            "current_step": "COLLECT_DESTINATION_CITY",
        }

    update = {
        "destination_city": canonical["city"],
        "has_multiple_dest_terminals": canonical["has_multiple_terminals"],
        "current_step": "COLLECT_DESTINATION_CITY",
        "last_inbound": "",
        "last_outbound": "",
    }
    if canonical["terminal"]:
        update["destination_terminal"] = canonical["terminal"]
    return update
