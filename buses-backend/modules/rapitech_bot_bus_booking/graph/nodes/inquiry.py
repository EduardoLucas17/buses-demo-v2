# -*- coding: utf-8 -*-
"""
Nodo INQUIRY — modo consulta sin compra.

Cliente pregunta disponibilidad sin querer comprar todavía. Responde
breve sin pedir terminales ni avanzar a captura de datos.

Estrategia:

- Si tenemos origen + destino + fecha → llama ``tool_search_trips``
  directo (sin disambig). Responde "Sí hay viajes / no hay" + precio.
- Si falta data → pide la mínima necesaria con tono natural.
- Cuando el cliente confirma compra (``purchase_intent=True``),
  INTAKE resetea ``inquiry_mode`` y el flujo determinístico avanza.
"""

from __future__ import annotations

import logging

from ..helpers import env_from_config

_logger = logging.getLogger(__name__)


def inquiry(state, config):
    env = env_from_config(config)
    origin = state.get("origin_city")
    dest = state.get("destination_city")
    date = state.get("travel_date")

    if not (origin and dest and date):
        missing = []
        if not origin:
            missing.append("desde dónde")
        if not dest:
            missing.append("a dónde")
        if not date:
            missing.append("para qué fecha")
        text = "Para decirte si tengo buses, dime " + " y ".join(missing) + "."
        return {
            "last_outbound": text,
            "current_step": "INQUIRY",
        }

    try:
        from odoo.addons.rapitech_bot_bus_booking.models.rapitech_kiosk_tools import (
            tool_search_trips,
        )

        result = tool_search_trips(
            env,
            origin_city=origin,
            destination_city=dest,
            journey_date=date,
            origin_terminal=state.get("origin_terminal"),
            destination_terminal=state.get("destination_terminal"),
        )
    except Exception as error:
        _logger.warning("inquiry search: %s", error)
        return {
            "last_outbound": "Tuve un problema consultando los viajes. Intentémoslo de nuevo en un momento.",
            "current_step": "INQUIRY",
        }

    trips = result.get("trips") or []

    # `needs_terminal_choice` significa que SÍ hay viajes city-to-city
    # pero el sistema necesita disambiguar terminal. En modo inquiry
    # esto cuenta como "sí hay viajes" — pedimos los detalles via tool
    # de cada terminal para sumar trips reales.
    if not trips and result.get("needs_terminal_choice"):
        ot = (result.get("origin_terminals") or [{}])[0]
        dt = (result.get("destination_terminals") or [{}])[0]
        try:
            secondary = tool_search_trips(
                env,
                origin_city=origin,
                destination_city=dest,
                journey_date=date,
                origin_terminal=ot.get("name") or state.get("origin_terminal"),
                destination_terminal=dt.get("name") or state.get("destination_terminal"),
            )
            trips = secondary.get("trips") or []
        except Exception as error:
            _logger.warning("inquiry secondary search: %s", error)

    if not trips:
        text = (
            f"Para *{origin}* → *{dest}* el *{date}* no tengo viajes "
            "disponibles 😕. ¿Quieres probar con otra fecha u otro destino?"
        )
        return {
            "last_outbound": text,
            "current_step": "INQUIRY",
        }

    # Hay viajes — resumen breve. NO pedimos terminales (eso es para
    # el flujo de compra).
    prices = [t.get("price_pen") for t in trips if t.get("price_pen")]
    times = [t.get("departure_time") for t in trips if t.get("departure_time")]
    min_price = min(prices) if prices else None
    lines = [
        f"Sí, tengo viajes *{origin}* → *{dest}* el *{date}* ✅",
    ]
    if times:
        lines.append("Salidas: " + ", ".join(sorted(set(times))))
    if min_price:
        lines.append(f"Precios desde *S/{min_price}*")
    lines.append("")
    lines.append("¿Quieres reservar?")
    return {
        "last_outbound": "\n".join(lines),
        "current_step": "INQUIRY",
    }
