# -*- coding: utf-8 -*-
"""
Helpers Mercado Pago.

- ``mp_provider(env)``: devuelve ``payment.provider`` con
  ``code='rapitech_mercado_pago'``, o ``None``.
- ``mp_is_test_mode(env)``: ``True`` si el provider está en estado
  sandbox.
- ``get_yape_number(env)``: lee número Yape comercial de
  ``ir.config_parameter`` ``rapitech.yape.number``.
- ``mp_external_reference(state)``: genera referencia única para
  llamadas a MP (formato ``'wapp-{jid}-{trip_id}-{ts}'``).

Reglas firmes (CLAUDE.md regla #6):

- Cuando provider está en ``state='test'``, los teléfonos
  ``111111111`` (rechazo) y ``111111112`` (aprobación) son números
  mágicos del sandbox MP. Pasan tal cual sin validación.
"""

from __future__ import annotations

import logging
import time

_logger = logging.getLogger(__name__)


def mp_provider(env):
    """Devuelve el ``payment.provider`` de Rapitech Mercado Pago,
    o ``None``."""
    if not env:
        return None
    try:
        return (
            env["payment.provider"]
            .sudo()
            .search(
                [("code", "=", "rapitech_mercado_pago")],
                limit=1,
            )
        )
    except Exception as error:
        _logger.warning("mp_provider: %s", error)
        return None


def mp_is_test_mode(env):
    """True si el provider MP está en estado ``'test'`` (sandbox)."""
    provider = mp_provider(env)
    if not provider:
        return False
    return getattr(provider, "state", "") == "test"


def get_yape_number(env):
    """Lee el Yape number comercial de ``ir.config_parameter``.

    Default ``'+51 999 999 999'`` si no hay config.
    """
    default = "+51 999 999 999"
    if not env:
        return default
    try:
        return (
            env["ir.config_parameter"]
            .sudo()
            .get_param(
                "rapitech.yape.number",
                default=default,
            )
        )
    except Exception:
        return default


def mp_external_reference(state):
    """Genera ``external_reference`` único para MP.

    Formato: ``'wapp-{jid_local}-{trip_id}-{timestamp}'``.
    """
    jid = (state.get("remote_jid") or "anon").split("@")[0]
    trip = state.get("trip_id") or 0
    return f"wapp-{jid}-{trip}-{int(time.time())}"
