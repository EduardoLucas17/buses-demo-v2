# -*- coding: utf-8 -*-
"""
Templating Jinja2 base para bots.

Provee un ``Environment`` configurado con ``ChainableUndefined``
para que un template no falle si referencia un atributo que no
existe (ej: ``{{ persona.greeting_extras }}`` cuando persona es
``None``).

Es **agnóstico**: NO sabe de persona, theme ni de qué dominio
viene el template. Solo provee la infraestructura Jinja base.

Uso típico desde un módulo dominio::

    import os
    from odoo.addons.rapitech_bot_engine.graph.templating import (
        get_jinja_env, render,
    )

    TEMPLATE_DIR = os.path.join(
        os.path.dirname(__file__), 'templates'
    )
    JINJA_ENV = get_jinja_env([TEMPLATE_DIR])

    def render_welcome(persona, **kw):
        return render(JINJA_ENV, 'welcome.j2', persona=persona, **kw)
"""

from __future__ import annotations

import logging
from typing import Iterable

_logger = logging.getLogger(__name__)


def get_jinja_env(template_dirs: Iterable[str], **kwargs):
    """Crea un ``jinja2.Environment`` con defaults razonables para
    bots conversacionales.

    Defaults aplicados:

    - ``undefined=ChainableUndefined`` (no rompe ante atributos
      faltantes — útil cuando persona/theme son None).
    - ``trim_blocks=True``, ``lstrip_blocks=True``.
    - ``autoescape=False`` (los outputs son texto plano para chat,
      NO HTML).
    - Loader: ``FileSystemLoader`` con los paths recibidos.

    Args:
        template_dirs: lista de paths absolutos a directorios con
            templates ``.j2``.
        **kwargs: overrides que se pasan al constructor de
            ``Environment``.

    Returns:
        ``jinja2.Environment`` listo para usar.
    """
    try:
        from jinja2 import ChainableUndefined, Environment, FileSystemLoader
    except ImportError as exc:
        raise RuntimeError("jinja2 no está instalado (debería venir con Odoo).") from exc

    paths = [str(p) for p in template_dirs]
    defaults = dict(
        loader=FileSystemLoader(paths),
        undefined=ChainableUndefined,
        trim_blocks=True,
        lstrip_blocks=True,
        # autoescape=False intencional: el bot envía texto plano a WhatsApp,
        # no HTML. Autoescape rompería emojis y formatting de markdown.
        autoescape=False,
    )
    defaults.update(kwargs)
    return Environment(**defaults)  # nosec B701 — output es texto WhatsApp, no HTML


def render(jinja_env, template_name: str, **context) -> str:
    """Renderiza un template y retorna el texto.

    Args:
        jinja_env: ``Environment`` retornado por ``get_jinja_env``.
        template_name: nombre del template (ej: ``welcome.j2``,
            ``whatsapp/booking_complete.j2``).
        **context: variables a inyectar al template.

    Returns:
        Texto renderizado, con whitespace strip al inicio/final.
    """
    tpl = jinja_env.get_template(template_name)
    return tpl.render(**context).strip()
