# -*- coding: utf-8 -*-
"""
Nodo PICK_TRIP.

Cliente eligió horario entre múltiples opciones del mismo día.
NO usa LLM — parsea hora del input con regex sobre formato técnico
(``21:00``, ``9pm``, ``9 de la noche``).

Match exacto preferido. Si no hay → top 3 más cercanos en tiempo.
Si todos lejos (>3h) → listar todos.

Regex `_TIME_RE` valida FORMATO de dato (hora). NO clasifica habla
— el cliente puede expresarse libremente, solo extraemos los dígitos.
"""

from __future__ import annotations

import re

_TIME_RE = re.compile(
    r"\b(\d{1,2})\s*(?:[:.]\s*(\d{2}))?\s*(am|pm|hs|h)?\b",
    flags=re.IGNORECASE,
)


def _parse_time_to_minutes(text):
    """Extrae primera hora mencionada → minutos desde 00:00.

    Reconoce: ``21:00``, ``21``, ``9pm``, ``9 pm``, ``9 de la noche``,
    ``21hs``. Heurística sin LLM porque corre en nodo no-LLM.

    Returns:
        Minutos desde medianoche o ``None`` si no se pudo parsear.
    """
    if not text:
        return None
    t = text.lower()
    m = _TIME_RE.search(t)
    if not m:
        return None
    hour = int(m.group(1))
    minute = int(m.group(2) or 0)
    suffix = (m.group(3) or "").strip()
    if suffix == "pm" and hour < 12:
        hour += 12
    if suffix == "am" and hour == 12:
        hour = 0
    night_words = ("noche", "tarde noche")
    if not suffix and any(w in t for w in night_words) and hour < 12:
        hour += 12
    if hour > 23 or minute > 59:
        return None
    return hour * 60 + minute


def _trip_minutes(trip):
    """Minutos desde 00:00 del horario del viaje."""
    dep = (trip.get("departure_time") or "").strip()
    return _parse_time_to_minutes(dep)


def _format_trip_summary(trip):
    return f"• {trip.get('departure_time', '?')} → {trip.get('arrival_time', '?')} · S/{trip.get('price_pen', 0)}"


def pick_trip(state, config):
    user = (state.get("last_inbound") or "").strip()
    options = state.get("trip_options") or []
    if not options:
        return {
            "last_outbound": "No tengo opciones de viaje para mostrar.",
            "current_step": "PICK_TRIP",
        }
    if not user:
        lines = (
            ["Tenemos estos horarios disponibles:"]
            + [_format_trip_summary(t) for t in options]
            + ["", "¿Cuál prefieres?"]
        )
        return {
            "last_outbound": "\n".join(lines),
            "current_step": "PICK_TRIP",
        }

    target_min = _parse_time_to_minutes(user)
    if target_min is None:
        lines = (
            [
                "No entendí el horario. Tenemos:",
            ]
            + [_format_trip_summary(t) for t in options]
            + [
                "",
                'Indícame cuál con la hora exacta (ej: "21:00").',
            ]
        )
        return {
            "last_outbound": "\n".join(lines),
            "current_step": "PICK_TRIP",
        }

    # Match exacto.
    for trip in options:
        tm = _trip_minutes(trip)
        if tm is not None and tm == target_min:
            return {
                "trip_id": trip["trip_id"],
                "trip_price_pen": trip.get("price_pen"),
                "trip_options": [],
                "last_inbound": "",
                "last_outbound": "",
                "current_step": "PICK_TRIP",
            }

    # Top 3 más cercanos en tiempo.
    scored = []
    for trip in options:
        tm = _trip_minutes(trip)
        if tm is None:
            continue
        dist = abs(tm - target_min)
        scored.append((dist, trip))
    scored.sort(key=lambda x: x[0])

    if scored and scored[0][0] <= 180:  # 3 horas
        nearest = [t for _, t in scored[:3]]
        lines = (
            [
                "No tengo viaje a esa hora exacta. Lo más cerca que tengo:",
            ]
            + [_format_trip_summary(t) for t in nearest]
            + [
                "",
                "¿Cuál prefieres? (indícame la hora)",
            ]
        )
        return {
            "last_outbound": "\n".join(lines),
            "current_step": "PICK_TRIP",
        }

    # Sin opciones cercanas — listamos todas.
    lines = (
        [
            "No tengo viaje cerca de esa hora. Estos son los disponibles:",
        ]
        + [_format_trip_summary(t) for t in options]
        + [
            "",
            "¿Cuál prefieres?",
        ]
    )
    return {
        "last_outbound": "\n".join(lines),
        "current_step": "PICK_TRIP",
    }
