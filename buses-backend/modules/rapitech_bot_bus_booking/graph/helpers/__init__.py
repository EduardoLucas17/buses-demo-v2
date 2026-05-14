# -*- coding: utf-8 -*-
"""
Helpers del dominio bus_booking.

Submódulos:

- ``catalog``: ciudades, terminales, recomendaciones por categoría.
- ``passenger_lookup``: cascada DNI → partner / booking / migo / user.
- ``seat_map``: resúmenes de mapa de asientos por piso.
- ``format``: formateo de teléfono, label de viaje, totales.
- ``mp``: helpers de Mercado Pago (provider, sandbox detection).

Utilidades comunes consumidas por nodos:

- ``env_from_config(config)``: obtiene Odoo Environment desde el
  config de invocación LangGraph.
"""

import logging

_logger = logging.getLogger(__name__)


def env_from_config(config):
    """Obtiene el ``odoo.api.Environment`` del config de invocación.

    LangGraph propaga ``config['configurable']['env']`` a cada
    handler. Este helper centraliza el unwrap defensivo.

    Returns:
        Environment o ``None`` si el config no tiene env (tests
        unitarios sin Odoo bootstrap).
    """
    if not config:
        return None
    return (config.get("configurable") or {}).get("env")


def persona_from_config(config, env=None):
    """Resuelve la persona activa desde config + env.

    ``config['configurable']`` puede traer:

    - ``persona_id``: int (override explícito).
    - ``channel``: ``'whatsapp'`` | ``'kiosk'`` (default whatsapp).

    Si Odoo no está disponible (tests), devuelve dict fallback.

    Returns:
        ``dict`` (consistencia para templates Jinja). El nuevo
        modelo ``rapitech.bot.persona`` retorna recordset; lo
        convertimos con ``to_render_dict()``.
    """
    cfg = (config or {}).get("configurable") or {}
    env = env or cfg.get("env")
    explicit_id = cfg.get("persona_id")
    channel = cfg.get("channel") or "whatsapp"
    if env:
        try:
            persona = (
                env["rapitech.bot.persona"]
                .sudo()
                .resolve_active(
                    channel=channel,
                    company=env.company,
                    explicit_persona_id=explicit_id,
                )
            )
            if persona:
                return persona.to_render_dict()
        except Exception as error:
            _logger.warning("persona_from_config: %s", error)
    # Fallback hardcoded — duplicado de templating._DEFAULT_PERSONA
    # para evitar import circular.
    return {
        "bot_name": "Moqui",
        "tone": "neutral_cordial",
        "emoji_set": "🚌",
        "greeting_extras": "",
        "closing_extras": "Buen viaje 🚌",
        "persona_prompt": "",
    }
