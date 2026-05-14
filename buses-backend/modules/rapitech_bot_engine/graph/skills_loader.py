# -*- coding: utf-8 -*-
"""
Skills loader genérico.

Convención: cada módulo (dominio o canal) puede exponer un
directorio ``skills/`` con subdirectorios. Cada subdirectorio
contiene un archivo ``SKILL.md`` con instrucciones para el LLM
(tono, restricciones, capacidades, formato de output, etc.).

Engine NO conoce ningún skill concreto. Solo provee la utilidad
de cargar y cachear ``SKILL.md`` desde paths configurables.

Uso típico desde un nodo o módulo dominio::

    import os
    from odoo.addons.rapitech_bot_engine.graph.skills_loader import (
        load_skills,
    )

    SKILLS = load_skills([
        os.path.join(os.path.dirname(__file__),
                     'skills', 'peru-spanish'),
        os.path.join(os.path.dirname(__file__),
                     'skills', 'cities-resolver'),
    ])
    # SKILLS = {'peru-spanish': '...', 'cities-resolver': '...'}

Luego inyecta los bloques al system prompt LLM::

    from .nlu import extract_with_retry
    parsed = extract_with_retry(
        env, text, schema_class,
        skills=[SKILLS['peru-spanish']],
    )

Diseño:

- Lectura disco con caché en memoria (TTL infinito durante el
  proceso). Para reload, reinicia el worker.
- Si el path no existe, retorna ``None`` (no rompe).
- Si el ``SKILL.md`` está vacío o solo whitespace, retorna ``None``.
"""

from __future__ import annotations

import logging
import os
from typing import Iterable, Mapping

_logger = logging.getLogger(__name__)

_SKILL_FILENAME = "SKILL.md"
_SKILL_CACHE: dict = {}


def _read_skill(skill_dir: str):
    """Lee el SKILL.md de un directorio. Retorna texto o None."""
    if not skill_dir:
        return None
    if skill_dir in _SKILL_CACHE:
        return _SKILL_CACHE[skill_dir]
    path = os.path.join(skill_dir, _SKILL_FILENAME)
    if not os.path.isfile(path):
        _SKILL_CACHE[skill_dir] = None
        return None
    try:
        with open(path, "r", encoding="utf-8") as f:
            text = f.read().strip()
    except OSError:
        _logger.exception("Skill loader: error leyendo %s", path)
        _SKILL_CACHE[skill_dir] = None
        return None
    if not text:
        _SKILL_CACHE[skill_dir] = None
        return None
    _SKILL_CACHE[skill_dir] = text
    return text


def load_skills(skill_paths: Iterable[str]) -> Mapping[str, str]:
    """Carga múltiples skills desde paths absolutos.

    Args:
        skill_paths: lista de paths a directorios skill (cada uno
            debe contener ``SKILL.md``).

    Returns:
        ``dict {skill_name: text}`` donde ``skill_name`` es el
        ``basename`` del directorio. Skills no encontrados u oviados
        no aparecen en el dict.
    """
    out = {}
    for path in skill_paths or []:
        text = _read_skill(path)
        if text:
            name = os.path.basename(os.path.normpath(path))
            out[name] = text
    return out


def clear_skill_cache():
    """Borra la caché de skills (útil en tests o al recargar)."""
    _SKILL_CACHE.clear()
