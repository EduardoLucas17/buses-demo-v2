# -*- coding: utf-8 -*-
"""
Nodo SEARCH_TRIPS.

Llama al servicio de búsqueda (``tool_search_trips``). NO usa LLM.

- Si encuentra 1 trip → llena ``trip_id`` + ``trip_price_pen`` y
  pasa a captura pax_count.
- Si encuentra >1 trips → guarda en ``trip_options``, router →
  ``PICK_TRIP``.
- Si necesita disambig terminal → render template correspondiente.
- Si no hay trips → render ``no_trips_found``.
"""

from __future__ import annotations

from ..helpers import env_from_config
from ..helpers.format import journey_label
from ..helpers.seat_map import seat_map_summary
from ..templating import render


def search_trips(state, config):
    env = env_from_config(config)
    if not env:
        return {"last_outbound": "Error de configuración.", "needs_human": True}
    try:
        from odoo.addons.rapitech_bot_bus_booking.models.rapitech_kiosk_tools import (
            tool_search_trips,
        )
    except Exception:
        return {"last_outbound": "Error interno.", "needs_human": True}

    result = tool_search_trips(
        env,
        origin_city=state.get("origin_city"),
        destination_city=state.get("destination_city"),
        journey_date=state.get("travel_date"),
        origin_terminal=state.get("origin_terminal"),
        destination_terminal=state.get("destination_terminal"),
    )

    if result.get("error"):
        return {
            "last_outbound": render(
                "no_trips_found",
                origin_label=journey_label(state, "origin"),
                destination_label=journey_label(state, "destination"),
                travel_date=state.get("travel_date"),
            ),
            "current_step": "SEARCH_TRIPS",
        }

    # Disambig terminal (heredada de tool viejo).
    if result.get("needs_terminal_choice"):
        update = {"current_step": "SEARCH_TRIPS"}
        if result.get("origin_terminals"):
            terminals = [t["name"] for t in result["origin_terminals"]]
            update["has_multiple_origin_terminals"] = True
            update["last_offered_origin_terminals"] = terminals
            update["last_outbound"] = render(
                "disambig_terminal_origin",
                origin_city=state.get("origin_city"),
                terminals=terminals,
            )
        elif result.get("destination_terminals"):
            terminals = [t["name"] for t in result["destination_terminals"]]
            update["has_multiple_dest_terminals"] = True
            update["last_offered_dest_terminals"] = terminals
            update["last_outbound"] = render(
                "disambig_terminal_dest",
                destination_city=state.get("destination_city"),
                terminals=terminals,
            )
        return update

    trips = result.get("trips") or []
    if not trips:
        return {
            "last_outbound": render(
                "no_trips_found",
                origin_label=journey_label(state, "origin"),
                destination_label=journey_label(state, "destination"),
                travel_date=state.get("travel_date"),
            ),
            "current_step": "SEARCH_TRIPS",
        }

    if len(trips) == 1:
        trip = trips[0]
        # Precio "desde": miramos los pisos del bus y tomamos el min
        # de los disponibles. Más honesto que mostrar un precio único
        # cuando los pisos cuestan distinto.
        floors = seat_map_summary(env, trip["trip_id"])
        floor_prices = [f.get("price_min") for f in floors if f.get("status") != "full" and f.get("price_min")]
        min_price = min(floor_prices) if floor_prices else trip.get("price_pen")
        return {
            "trip_id": trip["trip_id"],
            "trip_price_pen": min_price,
            "origin_terminal": trip.get("origin_terminal") or state.get("origin_terminal"),
            "destination_terminal": trip.get("destination_terminal") or state.get("destination_terminal"),
            "last_inbound": "",
            "last_outbound": render(
                "ask_pax_count",
                origin_label=journey_label(
                    {
                        **state,
                        "origin_terminal": trip.get("origin_terminal") or state.get("origin_terminal"),
                    },
                    "origin",
                ),
                destination_label=journey_label(
                    {
                        **state,
                        "destination_terminal": trip.get("destination_terminal") or state.get("destination_terminal"),
                    },
                    "destination",
                ),
                travel_date=state.get("travel_date"),
                departure_time=trip.get("departure_time"),
                arrival_time=trip.get("arrival_time"),
                price_pen=min_price,
            ),
            "current_step": "SEARCH_TRIPS",
        }

    # Múltiples trips → guardar opciones, router → PICK_TRIP.
    return {
        "trip_options": trips,
        "last_outbound": "Hay varios horarios. ¿Cuál prefieres? "
        + ", ".join(t.get("departure_time") or "" for t in trips),
        "current_step": "SEARCH_TRIPS",
    }
