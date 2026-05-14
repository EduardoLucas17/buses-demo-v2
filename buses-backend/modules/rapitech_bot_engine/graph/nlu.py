# -*- coding: utf-8 -*-
"""
Helpers NLU genéricos sobre ``rapitech_ai``.

Provee ``extract`` y ``extract_with_retry`` que llaman al LLM con
un system prompt armado a partir de un schema Pydantic y parsean
la respuesta a una instancia del schema.

Es **agnóstico**: NO contiene schemas concretos. Cada dominio
define los suyos y los pasa como argumento.

Convención del schema:

- Schema es una subclase de ``pydantic.BaseModel``.
- ``__doc__`` del schema describe qué se extrae.
- Atributo de clase ``NLU_EXAMPLES``: lista de tuplas
  ``(input_text, expected_dict)`` para few-shot.

Uso típico desde un nodo::

    from odoo.addons.rapitech_bot_engine.graph.nlu import (
        extract_with_retry,
    )
    parsed = extract_with_retry(env, user_text, MyDomainSchema)
    if parsed and parsed.some_field:
        ...
"""

from __future__ import annotations

import json
import logging
import time
from typing import Type

_logger = logging.getLogger(__name__)


def _get_ai_config(env):
    """Obtiene la configuración activa de ``rapitech.ai.configuration``.

    Returns:
        Recordset con 1 record o ``None`` si no hay configurada.
    """
    Cfg = env["rapitech.ai.configuration"]
    cfg = Cfg.sudo().search(
        [
            ("company_id", "=", env.company.id),
        ],
        limit=1,
    )
    if not cfg:
        cfg = Cfg.sudo().search([], limit=1)
    return cfg or None


def build_system_prompt(
    schema_class: Type,
    hint: str = None,
    skills: list = None,
) -> str:
    """Construye el system prompt para extraer un schema.

    Estructura del prompt:

    ::

        Eres un extractor de información estructurada.
        Devuelve SOLO un JSON válido que cumpla con este schema:

        {schema_json_descriptor}

        {hint si presente}

        {skills inyectados si presentes}

        Ejemplos:
        Input: "..."
        Output: {...}
        ...

    Args:
        schema_class: subclase ``BaseModel``.
        hint: instrucción extra opcional (ej: "el usuario está
            confirmando su email").
        skills: lista de bloques de texto (de SKILL.md) a inyectar.

    Returns:
        System prompt completo.
    """
    schema_doc = (schema_class.__doc__ or "").strip()
    schema_name = schema_class.__name__

    # Schema fields summary.
    fields_lines = []
    try:
        for name, field in schema_class.model_fields.items():
            ftype = getattr(field.annotation, "__name__", str(field.annotation))
            desc = (field.description or "").strip()
            fields_lines.append(f"- {name} ({ftype}): {desc}")
    except Exception:
        fields_lines = ["(schema fields no disponibles)"]
    fields_block = "\n".join(fields_lines)

    parts = [
        f"Eres un extractor de información estructurada para el schema `{schema_name}`.",
        f"Schema: {schema_doc}" if schema_doc else "",
        "",
        "Campos disponibles:",
        fields_block,
        "",
        "Devuelve SOLO un objeto JSON válido. Sin explicaciones, sin "
        "markdown fence, sin texto antes o después. Solo el JSON.",
        "Cada campo es OPCIONAL — si el usuario no lo mencionó, omítelo del JSON o ponlo en null.",
    ]

    if hint:
        parts.extend(["", f"Pista: {hint}"])

    if skills:
        parts.append("")
        for sk in skills:
            if sk:
                parts.append(sk)

    examples = getattr(schema_class, "NLU_EXAMPLES", None)
    if examples:
        parts.extend(["", "Ejemplos:"])
        for inp, out in examples:
            try:
                out_json = json.dumps(out, ensure_ascii=False)
            except (TypeError, ValueError):
                continue
            parts.append(f"Input: {inp!r}")
            parts.append(f"Output: {out_json}")
    return "\n".join(parts).strip()


def extract(
    env,
    text: str,
    schema_class: Type,
    hint: str = None,
    skills: list = None,
):
    """Una llamada al LLM y parsea respuesta a instancia del schema.

    Args:
        env: ``odoo.api.Environment``.
        text: input del usuario.
        schema_class: subclase ``BaseModel``.
        hint: instrucción extra para el system prompt.
        skills: bloques de skills a inyectar.

    Returns:
        Instancia ``schema_class`` o ``None`` si no se pudo parsear.
    """
    if not text or not text.strip():
        return None
    cfg = _get_ai_config(env)
    if cfg is None:
        _logger.warning("NLU extract: sin rapitech.ai.configuration activa.")
        return None
    system = build_system_prompt(schema_class, hint=hint, skills=skills)
    try:
        raw = cfg.generate_structured_reply(text, system_instruction=system)
    except Exception:
        _logger.exception("NLU extract: LLM falló para %s", schema_class.__name__)
        return None
    try:
        data = cfg.parse_json_object_from_model_text(raw)
    except Exception:
        _logger.warning("NLU extract: JSON parse falló: %r", raw[:200])
        return None
    if not isinstance(data, dict):
        return None
    try:
        return schema_class(**data)
    except Exception:
        _logger.warning(
            "NLU extract: schema validation falló para %s: %s",
            schema_class.__name__,
            data,
        )
        return None


def extract_with_retry(
    env,
    text: str,
    schema_class: Type,
    max_retries: int = 2,
    hint: str = None,
    skills: list = None,
    backoff_ms: int = 200,
):
    """``extract`` + reintentos con backoff exponencial.

    Returns:
        Instancia ``schema_class`` o ``None`` si todos los intentos
        fallan.
    """
    last = None
    for attempt in range(max_retries + 1):
        last = extract(env, text, schema_class, hint=hint, skills=skills)
        if last is not None:
            return last
        if attempt < max_retries:
            sleep = (backoff_ms / 1000.0) * (2**attempt)
            time.sleep(sleep)
    return None
