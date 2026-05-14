# -*- coding: utf-8 -*-
"""
Wrapper Jinja del dominio bus_booking.

Usa ``rapitech_bot_engine.graph.templating.get_jinja_env`` con el
directorio ``templates/`` local. Helper ``render(name, persona, **kw)``
inyecta la persona al contexto con merge del fallback.

Por defecto los templates contienen markdown WhatsApp (``*bold*``)
+ emojis. Los canales kiosk/web podrán sobreescribir templates por
canal en F-ARCH.4/.5 (``templates/kiosk/X.j2``).

Fallback persona: si nadie pasa persona o el dict viene parcial,
se mergea con ``DEFAULT_PERSONA_FALLBACK`` para que templates con
``{{ persona.bot_name }}`` no rompan en tests sin DB.
"""

from __future__ import annotations

import os

from odoo.addons.rapitech_bot_engine.graph.templating import (
    get_jinja_env,
)

_TEMPLATES_DIR = os.path.join(os.path.dirname(__file__), "templates")


# Fallback hardcoded duplicado a propósito desde
# `rapitech_bot_persona.models.rapitech_bot_persona.DEFAULT_PERSONA_FALLBACK`
# para evitar import de Odoo en tests unitarios sin bootstrap.
_DEFAULT_PERSONA = {
    "bot_name": "Moqui",
    "tone": "neutral_cordial",
    "tone_label": "neutral cordial peruano",
    "emoji_set": "🚌",
    "greeting_extras": "",
    "closing_extras": "Buen viaje 🚌",
    "persona_prompt": "",
}


_env = get_jinja_env([_TEMPLATES_DIR])


def render(template_name: str, *, persona=None, **kwargs) -> str:
    """Renderiza ``<name>.j2`` con los kwargs como contexto.

    Args:
        template_name: nombre del archivo. Si no termina en ``.j2``,
            se agrega.
        persona: dict, recordset Odoo, o ``None``.
            - Si ``None``: usa fallback hardcoded.
            - Si dict: merge con fallback.
            - Si recordset: pasa tal cual (Jinja accede attrs).
        **kwargs: variables del template.

    Returns:
        Texto renderizado, strip de whitespace inicio/final.
    """
    if not template_name.endswith(".j2"):
        template_name = f"{template_name}.j2"
    if persona is None:
        kwargs["persona"] = dict(_DEFAULT_PERSONA)
    elif isinstance(persona, dict):
        merged = dict(_DEFAULT_PERSONA)
        merged.update(persona)
        kwargs["persona"] = merged
    else:
        kwargs["persona"] = persona
    tpl = _env.get_template(template_name)
    return tpl.render(**kwargs).strip()
