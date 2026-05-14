# -*- coding: utf-8 -*-
"""
Patrón mega-extractor (INTAKE) reusable.

El INTAKE es un nodo que corre PRIMERO en cada turn y extrae
TODOS los slots posibles del input del usuario en una sola
llamada LLM. Luego mergea al state los slots no-vacíos.

Ventaja: si el usuario da múltiples datos en un solo mensaje,
el bot llena N slots de una vez en lugar de preguntar uno por uno.

Engine NO sabe qué slots existen en cada dominio. Solo provee la
factoría ``make_intake_node(schema_class, slot_resolver_fn)`` que
crea un handler genérico parametrizado.

Uso típico desde un módulo dominio::

    from odoo.addons.rapitech_bot_engine.graph.intake_pattern import (
        make_intake_node,
    )
    from .schemas import MyDomainIntake

    def _resolve_slots(parsed, state, env):
        update = {}
        if parsed.field_a and not state.get('field_a'):
            update['field_a'] = parsed.field_a
        # ... resto de slots
        return update

    intake_node = make_intake_node(MyDomainIntake, _resolve_slots)
"""

from __future__ import annotations

import logging
from typing import Callable, Type

from .nlu import extract_with_retry

_logger = logging.getLogger(__name__)


def _env_from_config(config):
    """Obtiene env de Odoo desde config['configurable']['env']."""
    if not isinstance(config, dict):
        return None
    return (config.get("configurable") or {}).get("env")


def make_intake_node(
    schema_class: Type,
    slot_resolver_fn: Callable,
    *,
    consume_inbound: bool = True,
    hint_resolver: Callable = None,
    skills_resolver: Callable = None,
):
    """Crea un nodo INTAKE genérico.

    Args:
        schema_class: subclase Pydantic ``BaseModel`` con slots
            opcionales (todos ``Optional[X]``) y atributo
            ``NLU_EXAMPLES``.
        slot_resolver_fn: callable
            ``(parsed, state, env) -> state_update_dict``.
            Recibe la instancia del schema parseado, el state actual
            y el env Odoo. Debe devolver un dict con los slots a
            actualizar. NO debe modificar ``state`` directamente.
        consume_inbound: si ``True`` (default), tras extraer slots
            limpia ``last_inbound`` para que los nodos siguientes
            no lo re-procesen. Pónlo a ``False`` si tu router
            depende del inbound original.
        hint_resolver: callable opcional ``(state, config) -> str``
            que devuelve un hint contextual (ej: "el usuario está
            confirmando su email").
        skills_resolver: callable opcional ``(state, config) -> list[str]``
            que devuelve bloques de skills a inyectar al prompt
            (ej: tono peruano neutral).

    Returns:
        Función ``intake_node(state, config)`` lista para registrar
        en el grafo.
    """

    def intake_node(state, config):
        env = _env_from_config(config)
        if env is None:
            _logger.debug("INTAKE: sin env en config; skip.")
            return {}
        text = (state.get("last_inbound") or "").strip()
        if not text:
            return {}

        hint = None
        if hint_resolver is not None:
            try:
                hint = hint_resolver(state, config)
            except Exception:
                _logger.exception("INTAKE: hint_resolver falló.")
        skills = None
        if skills_resolver is not None:
            try:
                skills = skills_resolver(state, config)
            except Exception:
                _logger.exception("INTAKE: skills_resolver falló.")

        parsed = extract_with_retry(
            env,
            text,
            schema_class,
            hint=hint,
            skills=skills,
        )
        if parsed is None:
            return {}

        try:
            update = slot_resolver_fn(parsed, state, env) or {}
        except Exception:
            _logger.exception("INTAKE: slot_resolver_fn falló.")
            return {}

        if not isinstance(update, dict):
            _logger.warning(
                "INTAKE: slot_resolver_fn devolvió %s (esperaba dict).",
                type(update),
            )
            return {}

        if update and consume_inbound:
            update.setdefault("last_inbound", "")
        return update

    intake_node.__name__ = f"intake_{schema_class.__name__.lower()}"
    return intake_node
