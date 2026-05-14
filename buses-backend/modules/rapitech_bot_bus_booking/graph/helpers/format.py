# -*- coding: utf-8 -*-
"""
Helpers de formateo y cálculos.

- ``journey_label(state, side)``: ``'Lima (Plaza Norte)'`` o
  ``'Lima'`` según haya terminal.
- ``format_phone(raw)``: normaliza display de teléfono peruano.
- ``compute_total_amount(state)``: total = precio × pasajeros.
- ``normalize_phone_for_mp(raw)``: 9 dígitos sin código país para
  Yape via MP.
"""

from __future__ import annotations


def journey_label(state, side):
    """'Lima (Plaza Norte)' o 'Lima' según haya terminal."""
    city = state.get(f"{side}_city") or ""
    term = state.get(f"{side}_terminal") or ""
    if term:
        return f"{city} ({term})"
    return city


def format_phone(raw):
    """Normaliza display de teléfono peruano.

    - 11 dígitos comenzando en ``51`` → ``+51 NNN NNN NNN``.
    - 9 dígitos → ``NNN NNN NNN``.
    - Otros → tal cual.
    """
    if not raw:
        return ""
    if len(raw) == 11 and raw.startswith("51"):
        country, mob = raw[:2], raw[2:]
        return f"+{country} {mob[:3]} {mob[3:6]} {mob[6:]}"
    if len(raw) == 9:
        return f"{raw[:3]} {raw[3:6]} {raw[6:]}"
    return raw


def compute_total_amount(state):
    """Calcula total = ``precio_pen × pasajeros``.

    Returns:
        String con el total formato ``'XX.XX'``, o
        ``'a confirmar'`` si falta info.
    """
    pcount = int(state.get("passenger_count") or 1)
    price = state.get("trip_price_pen") or 0
    try:
        total = float(price) * pcount
        return f"{total:.2f}"
    except (TypeError, ValueError):
        return "a confirmar"


def normalize_phone_for_mp(raw):
    """MP Yape espera 9 dígitos del número Perú sin código de país.

    - Quita ``+`` y separadores.
    - Si lleva ``51`` al inicio, lo quita.
    - Devuelve los últimos 9 dígitos.
    """
    if not raw:
        return ""
    digits = "".join(ch for ch in str(raw) if ch.isdigit())
    if digits.startswith("51") and len(digits) > 9:
        digits = digits[2:]
    return digits[-9:] if len(digits) >= 9 else digits
