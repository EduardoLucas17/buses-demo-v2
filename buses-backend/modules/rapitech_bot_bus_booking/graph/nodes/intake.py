# -*- coding: utf-8 -*-
"""
Nodo INTAKE — mega-extractor multi-slot.

Corre PRIMERO en cada turn (antes del router determinístico).
Invoca ``BookingIntake`` (schema mega) con todos los slots posibles
y mergea al state los no-vacíos.


Lógica:

- Si ``last_inbound`` vacío → no-op.
- Si tiene texto → invoca ``BookingIntake`` con hint dinámico
  (slots ya conocidos, terminales ofrecidos).
- Maneja correcciones (``correction_intent`` o detección
  implícita por slot DISTINTO al ya capturado).
- Distribuye DNIs múltiples a pasajeros sin DNI.
- Mezcla floors uniformes vs por-pasajero.
- Inquiry mode: ``inquiry_only`` → entra modo consulta;
  ``purchase_intent`` → sale del modo.
- Off-flow intents (greeting, wants_options, etc) NO consumen
  ``last_inbound`` para que el nodo activo los procese.
"""

from __future__ import annotations

from odoo.addons.rapitech_bot_engine.graph.nlu import (
    extract,
    extract_with_retry,
)

from ..helpers import env_from_config
from ..helpers.catalog import (
    list_cities,
    resolve_city_canonical,
    resolve_terminal_canonical,
)
from ..schemas import BookingIntake, DateExtraction
from ..state import (
    Passenger,
    passengers_as_models,
    passengers_to_dicts,
)


def intake(state, config):
    """Mega-extracción multi-slot ANTES del router determinístico.

    Pilar 2: capturar todos los slots que el inbound mencione en una
    sola llamada LLM, para que el bot avance N pasos cuando el cliente
    fue verboso.

    Estrategia:

    - Si ``last_inbound`` vacío → no hace nada (deja que router decida).
    - Si tiene texto → invoca ``BookingIntake``.
    - Mergea campos no-vacíos al state (solo slots aún vacíos en state,
      no piso encima de info ya confirmada).
    - Si extrajo info de FLOW → consume ``last_inbound`` para que los
      siguientes nodos no reprocesen.
    - Si solo trajo intents off-flow → preserva ``last_inbound`` para
      que el nodo de slot actual lo maneje.
    """
    env = env_from_config(config)
    user = (state.get("last_inbound") or "").strip()
    if not user:
        return {}

    # Hint dinámico: slots ya llenos para que el LLM no repita.
    filled_slots = []
    for k in ("origin_city", "destination_city", "travel_date", "passenger_count", "floor_preference", "email"):
        v = state.get(k)
        if v:
            filled_slots.append(f"{k}={v}")
    cities = list_cities(env)
    hint = (
        "Tarea: extraer TODA la información de viaje que el mensaje "
        "mencione (origen, destino, fecha, cantidad de pasajeros, piso, "
        "asientos, DNI, email, etc). El usuario puede dar varios datos "
        "en un mismo mensaje. Si solo da un saludo o pide ver opciones, "
        "marcá los flags correspondientes y dejá los demás en null.\n"
        f"Catálogo de ciudades: {', '.join(cities)}.\n"
    )
    if filled_slots:
        hint += (
            f"Slots ya conocidos en este chat: {', '.join(filled_slots)}. "
            "No los repitas — solo extrae datos NUEVOS del mensaje.\n"
        )

    # Contexto de terminales ofrecidos: si el bot recién listó una
    # lista de terminales, pasamos esa lista al LLM y le pedimos que
    # ponga el NOMBRE EXACTO en el hint correspondiente cuando el
    # cliente eligió uno (por nombre, posición ordinal o palabra clave).
    offered_origin = list(state.get("last_offered_origin_terminals") or [])
    offered_dest = list(state.get("last_offered_dest_terminals") or [])
    if offered_origin:
        opts = "; ".join(f"{i + 1}) {t}" for i, t in enumerate(offered_origin))
        hint += (
            f"Terminales de ORIGEN disponibles: {opts}. Si el cliente "
            'eligió uno (por nombre exacto, palabra clave como "terrestre" '
            'o "internacional", posición ordinal "el primero"/"la '
            'segunda"), poné el NOMBRE EXACTO de la lista en '
            "`origin_terminal_hint`. Si no eligió ninguno, dejalo null. "
            'No interpretes "el primero" como piso.\n'
        )
    if offered_dest:
        opts = "; ".join(f"{i + 1}) {t}" for i, t in enumerate(offered_dest))
        hint += (
            f"Terminales de DESTINO disponibles: {opts}. Si el cliente "
            "eligió uno (por nombre exacto, palabra clave o posición "
            "ordinal), poné el NOMBRE EXACTO de la lista en "
            "`destination_terminal_hint`. No interpretes ordinales como "
            "piso.\n"
        )

    parsed = extract_with_retry(env, user, BookingIntake, hint=hint)
    if not parsed:
        return {}

    update = {}

    # ----- Inquiry / purchase intent -----
    if parsed.inquiry_only and not state.get("inquiry_mode"):
        update["inquiry_mode"] = True
    if parsed.purchase_intent and state.get("inquiry_mode"):
        update["inquiry_mode"] = False

    # ----- Trip slots -----
    consumed_flow = False
    correction = bool(parsed.correction_intent)

    # Fallback: si el LLM no marcó correction pero el cliente da un
    # slot DISTINTO al ya capturado, lo tratamos como corrección
    # implícita. Cada slot independiente (no elif) — un slot puede
    # coincidir y otro cambiar en el mismo mensaje.
    if not correction:
        if parsed.destination and state.get("destination_city"):
            if parsed.destination.strip().lower() != state["destination_city"].lower():
                correction = True
    if not correction:
        if parsed.origin and state.get("origin_city"):
            if parsed.origin.strip().lower() != state["origin_city"].lower():
                correction = True
    if not correction:
        if parsed.date_text and state.get("travel_date"):
            new_date = extract(env, parsed.date_text, DateExtraction)
            if new_date and new_date.iso_date and new_date.iso_date != state["travel_date"]:
                correction = True
    if not correction:
        if parsed.passenger_count and state.get("passenger_count"):
            if parsed.passenger_count != state["passenger_count"]:
                correction = True
    if not correction:
        if parsed.floor_preference and state.get("floor_preference"):
            if parsed.floor_preference != state["floor_preference"]:
                correction = True

    # Cambio de origen (corrección): reemplaza Y limpia derivados.
    if correction and parsed.origin:
        canon = resolve_city_canonical(env, parsed.origin)
        if canon and canon.get("city"):
            update["origin_city"] = canon["city"]
            update["origin_terminal"] = canon.get("terminal") or None
            update["has_multiple_origin_terminals"] = canon["has_multiple_terminals"]
            update["last_offered_origin_terminals"] = []
            update["trip_id"] = None
            update["trip_options"] = []
            consumed_flow = True

    # Cambio de destino (corrección).
    if correction and parsed.destination:
        cur_origin = update.get("origin_city") or state.get("origin_city")
        if not cur_origin or parsed.destination.strip().lower() != cur_origin.lower():
            canon = resolve_city_canonical(env, parsed.destination)
            if canon and canon.get("city") and (not cur_origin or canon["city"].lower() != cur_origin.lower()):
                update["destination_city"] = canon["city"]
                update["destination_terminal"] = canon.get("terminal") or None
                update["has_multiple_dest_terminals"] = canon["has_multiple_terminals"]
                update["last_offered_dest_terminals"] = []
                update["trip_id"] = None
                update["trip_options"] = []
                consumed_flow = True

    # Cambio de fecha.
    if correction and parsed.date_text:
        date_parsed = extract(env, parsed.date_text, DateExtraction)
        if date_parsed and date_parsed.iso_date:
            update["travel_date"] = date_parsed.iso_date
            update["trip_id"] = None
            update["trip_options"] = []
            consumed_flow = True

    # Cambio de pasajeros.
    if correction and parsed.passenger_count:
        update["passenger_count"] = parsed.passenger_count
        existing_pax = state.get("passengers") or []
        new_pcount = parsed.passenger_count
        existing_pax = existing_pax[:new_pcount]
        update["passengers"] = existing_pax
        update["seat_map_sent"] = False
        consumed_flow = True

    # Cambio de piso.
    if correction and parsed.floor_preference:
        update["floor_preference"] = parsed.floor_preference
        update["seat_map_sent"] = False
        existing_pax = state.get("passengers") or []
        cleaned = []
        for p in existing_pax:
            p_copy = dict(p)
            p_copy["seat_code"] = None
            p_copy["floor"] = parsed.floor_preference
            cleaned.append(p_copy)
        if cleaned:
            update["passengers"] = cleaned
        consumed_flow = True

    # Si fue corrección, no aplicamos también la lógica "solo si vacío".
    if correction and consumed_flow:
        update["last_inbound"] = ""
        update["error_count"] = 0
        update["current_step"] = "INTAKE"
        return update

    # Origen.
    if parsed.origin and not state.get("origin_city"):
        canon = resolve_city_canonical(env, parsed.origin)
        if canon and canon.get("city"):
            update["origin_city"] = canon["city"]
            update["has_multiple_origin_terminals"] = canon["has_multiple_terminals"]
            if canon.get("terminal"):
                update["origin_terminal"] = canon["terminal"]
            consumed_flow = True

    # Destino.
    if parsed.destination and not state.get("destination_city"):
        candidate_origin = update.get("origin_city") or state.get("origin_city")
        if not candidate_origin or parsed.destination.strip().lower() != candidate_origin.lower():
            canon = resolve_city_canonical(env, parsed.destination)
            if (
                canon
                and canon.get("city")
                and (not candidate_origin or canon["city"].lower() != candidate_origin.lower())
            ):
                update["destination_city"] = canon["city"]
                update["has_multiple_dest_terminals"] = canon["has_multiple_terminals"]
                if canon.get("terminal"):
                    update["destination_terminal"] = canon["terminal"]
                consumed_flow = True

    # Terminal hints.
    if parsed.origin_terminal_hint and not state.get("origin_terminal"):
        canon_term = None
        hint_lower = parsed.origin_terminal_hint.strip().lower()
        for t in offered_origin:
            if t.strip().lower() == hint_lower:
                canon_term = t
                break
        if not canon_term:
            scope = update.get("origin_city") or state.get("origin_city")
            canon_term = resolve_terminal_canonical(
                env,
                parsed.origin_terminal_hint,
                scope,
            )
        if canon_term:
            update["origin_terminal"] = canon_term
            update["has_multiple_origin_terminals"] = False
            consumed_flow = True

    if parsed.destination_terminal_hint and not state.get("destination_terminal"):
        canon_term = None
        hint_lower = parsed.destination_terminal_hint.strip().lower()
        for t in offered_dest:
            if t.strip().lower() == hint_lower:
                canon_term = t
                break
        if not canon_term:
            scope = update.get("destination_city") or state.get("destination_city")
            canon_term = resolve_terminal_canonical(
                env,
                parsed.destination_terminal_hint,
                scope,
            )
        if canon_term:
            update["destination_terminal"] = canon_term
            update["has_multiple_dest_terminals"] = False
            consumed_flow = True

    # Fecha — pasamos el texto al DateExtraction para parsear ISO.
    if parsed.date_text and not state.get("travel_date"):
        date_parsed = extract(env, parsed.date_text, DateExtraction)
        if date_parsed and date_parsed.iso_date:
            update["travel_date"] = date_parsed.iso_date
            consumed_flow = True

    # Pax count.
    if parsed.passenger_count and not state.get("passenger_count"):
        update["passenger_count"] = parsed.passenger_count
        consumed_flow = True

    # Floor — soporta uniforme (`floor_preference`) o mixto (`floors`).
    if parsed.floors:
        pcount = int(state.get("passenger_count") or 0)
        if "passenger_count" in update:
            pcount = int(update["passenger_count"])
        if len(parsed.floors) > pcount:
            pcount = len(parsed.floors)
            update["passenger_count"] = pcount
        existing_pax = update.get("passengers") or state.get("passengers") or []
        any_floor_set = any(p.get("floor") for p in existing_pax)
        if not any_floor_set:
            pax_models = passengers_as_models({"passengers": existing_pax})
            while len(pax_models) < pcount:
                pax_models.append(Passenger(seq=len(pax_models) + 1))
            for i, fl in enumerate(parsed.floors[:pcount]):
                if fl in (1, 2):
                    pax_models[i].floor = fl
            update["passengers"] = passengers_to_dicts(pax_models)
            update["floor_preference"] = parsed.floors[0]
            consumed_flow = True
    elif parsed.floor_preference and not state.get("floor_preference"):
        update["floor_preference"] = parsed.floor_preference
        consumed_flow = True

    # DNIs — distribuye a pasajeros sin DNI todavía.
    incoming_dnis = []
    if parsed.dni:
        incoming_dnis.append(parsed.dni)
    if parsed.dnis:
        incoming_dnis.extend(parsed.dnis)
    incoming_dnis = [d for d in incoming_dnis if d and len(d) == 8]
    seen = set()
    incoming_dnis = [d for d in incoming_dnis if not (d in seen or seen.add(d))]
    if incoming_dnis:
        pcount = int(state.get("passenger_count") or 0)
        pax_models = passengers_as_models(state)
        target_len = max(pcount, len(pax_models), len(incoming_dnis))
        while len(pax_models) < target_len:
            pax_models.append(Passenger(seq=len(pax_models) + 1))
        next_idx = 0
        for dni in incoming_dnis:
            while next_idx < len(pax_models) and pax_models[next_idx].dni:
                next_idx += 1
            if next_idx >= len(pax_models):
                pax_models.append(Passenger(seq=len(pax_models) + 1))
            pax_models[next_idx].dni = dni
            next_idx += 1
        update["passengers"] = passengers_to_dicts(pax_models)
        if len(incoming_dnis) > pcount:
            update["passenger_count"] = max(pcount, len(incoming_dnis))
        consumed_flow = True

    # Email global.
    if parsed.email and not state.get("email"):
        update["email"] = parsed.email
        update["email_source"] = "user_typed"
        consumed_flow = True

    # Off-flow intents: NO consumimos last_inbound.
    has_off_flow = parsed.is_greeting or parsed.wants_options or parsed.recommendation_query or parsed.cancel

    if consumed_flow and not has_off_flow:
        update["last_inbound"] = ""
        update["error_count"] = 0

    update["current_step"] = "INTAKE"
    return update
