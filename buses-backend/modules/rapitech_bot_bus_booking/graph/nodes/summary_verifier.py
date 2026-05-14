# -*- coding: utf-8 -*-
"""
Nodo SUMMARY_VERIFIER.

Verifica que TODOS los slots requeridos estén completos antes de
pedir método de pago. Si algo falta, marca ``needs_human=True``
para escalar.

Lee SOLO el state estructurado (no la conversación) para evitar
hallucinations.
"""

from __future__ import annotations

import logging

from ..state import passengers_as_models
from ..templating import render

_logger = logging.getLogger(__name__)


def summary_verifier(state, config):
    issues = []
    if not state.get("trip_id"):
        issues.append("falta trip_id")
    pcount = int(state.get("passenger_count") or 0)
    pax = passengers_as_models(state)
    if len(pax) < pcount:
        issues.append(f"pasajeros: tengo {len(pax)} pero passenger_count={pcount}")
    for p in pax[:pcount]:
        if not p.is_ready:
            issues.append(f"pax #{p.seq} incompleto (dni/nombre/asiento)")
    if not state.get("email"):
        issues.append("falta email")
    if not state.get("cellphone_confirmed"):
        issues.append("cellphone sin confirmar")

    if issues:
        _logger.warning("summary_verifier issues: %s", issues)
        return {
            "needs_human": True,
            "last_outbound": render("needs_human"),
            "current_step": "SUMMARY_VERIFIER",
        }

    # Pasó verificación — encadenamos a CHOOSE_PAYMENT_METHOD.
    # NO limpiamos `last_inbound` — si el cliente ya dijo "yape" en
    # el mismo turno, queremos que CHOOSE_PAYMENT_METHOD lo procese.
    return {
        "verifier_passed": True,
        "last_outbound": "",
        "current_step": "SUMMARY_VERIFIER",
    }
