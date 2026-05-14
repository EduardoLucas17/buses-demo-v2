# -*- coding: utf-8 -*-
"""
Nodo COLLECT_SEATS.

Extrae asientos vía ``SeatsExtraction``. Asigna a pax pendientes
del piso actual.

Si hay pisos mixtos, este nodo solo asigna a los pax cuyo ``floor``
coincide con ``floor_preference`` actual. Cuando el router detecta
pax pendientes en otro piso, resetea ``seat_map_sent`` y vuelve a
``SHOW_SEAT_MAP`` para el siguiente piso.
"""

from __future__ import annotations

from odoo.addons.rapitech_bot_engine.graph.nlu import extract

from ..helpers import env_from_config
from ..schemas import SeatsExtraction
from ..state import (
    Passenger,
    passengers_as_models,
    passengers_to_dicts,
)
from ..templating import render


def collect_seats(state, config):
    env = env_from_config(config)
    user = (state.get("last_inbound") or "").strip()
    pcount = int(state.get("passenger_count") or 1)
    pax = passengers_as_models(state)
    while len(pax) < pcount:
        pax.append(Passenger(seq=len(pax) + 1))

    # Pasajeros esperando asiento EN EL PISO ACTUAL.
    current_floor = state.get("floor_preference")
    pending_indices = [
        i for i, p in enumerate(pax[:pcount]) if not p.seat_code and (p.floor or current_floor) == current_floor
    ]
    n_pending = len(pending_indices)

    if not user:
        if n_pending == 1:
            text = "¿Qué asiento eliges?"
        else:
            text = f"Indícame los asientos para {n_pending} pasajeros."
        return {
            "last_outbound": text,
            "current_step": "COLLECT_SEATS",
        }
    parsed = extract(
        env,
        user,
        SeatsExtraction,
        hint=f"Cliente tiene {n_pending} pasajeros para el piso {current_floor}.",
    )
    if not parsed or not parsed.seats:
        return {
            "last_outbound": render(
                "retry_unparsed",
                retry_hint="¿Cuáles son los códigos de asiento?",
            ),
            "current_step": "COLLECT_SEATS",
        }
    # Asignar a los pax pendientes del piso actual, en orden.
    for code, pax_idx in zip(parsed.seats[:n_pending], pending_indices, strict=False):
        pax[pax_idx].seat_code = str(code).strip()
        if not pax[pax_idx].floor:
            pax[pax_idx].floor = current_floor

    update = {
        "passengers": passengers_to_dicts(pax),
        "last_inbound": "",
        "last_outbound": "",
        "current_step": "COLLECT_SEATS",
    }
    # Si quedan pax sin asiento en OTRO piso, resetear flags.
    next_pending_floor = None
    for p in pax[:pcount]:
        if not p.seat_code:
            next_pending_floor = p.floor or current_floor
            break
    if next_pending_floor and next_pending_floor != current_floor:
        update["seat_map_sent"] = False
        update["floor_preference"] = next_pending_floor
    return update
