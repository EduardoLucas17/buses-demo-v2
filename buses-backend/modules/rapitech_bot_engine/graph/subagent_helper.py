# -*- coding: utf-8 -*-
"""
Subagent helper para context quarantine.

Un **subagent** es una sub-llamada al LLM con su propio contexto
aislado, su propio system prompt, su propio set de tools y un
schema de output estructurado. El padre NO ve las tool calls
intermedias del subagent — solo recibe el resultado final
(``BaseModel`` instance).

Ventaja: evita ensuciar el contexto principal con resultados de
tools ruidosos (búsqueda catálogo, FAQ, RAG). El padre delega y
recibe un JSON pequeño.

Engine NO conoce tools concretas, schemas concretos ni dominios.
Solo provee el wrapper genérico ``run_subagent(...)``.

Patrón típico desde un nodo dominio::

    from odoo.addons.rapitech_bot_engine.graph.subagent_helper import (
        run_subagent,
    )
    from .schemas import QueryResult

    def node_query(state, config):
        env = config['configurable']['env']
        result = run_subagent(
            env,
            system_prompt='Busca en el catálogo...',
            tools=[_search_tool, _detail_tool],
            output_schema=QueryResult,
            input_text=state['query'],
            max_iterations=4,
        )
        if result is None:
            return {'last_outbound': 'No encontré resultados.'}
        return {'last_outbound': render_result(result)}

Implementación:

- El subagent corre como un mini-grafo agéntico:
  ``LLM → (tool_call → tool_result)* → final_structured_output``.
- Por simplicidad, esta versión inicial implementa el loop manual
  (sin LangGraph anidado) — alternativa LangGraph subgraph queda
  como mejora futura.
- Cuenta tokens consumidos via ``rapitech_ai`` si el provider lo
  soporta.

Limitaciones de la versión inicial:

- No hace streaming (subagent es síncrono blocking).
- Sin retry automático en tool calls fallidos (el caller debe
  envolver tools si quiere retry).
"""

from __future__ import annotations

import json
import logging
from typing import Callable, Iterable, Optional, Type

_logger = logging.getLogger(__name__)


def run_subagent(
    env,
    system_prompt: str,
    tools: Iterable[Callable] = None,
    output_schema: Type = None,
    input_text: str = "",
    max_iterations: int = 5,
) -> Optional[object]:
    """Ejecuta un subagent que devuelve estructured output.

    Args:
        env: ``odoo.api.Environment``.
        system_prompt: instrucción del subagent (qué tarea hace,
            cómo usar las tools, formato del output).
        tools: lista de callables expuestos como tools al subagent.
            Cada callable debe tener:
            - ``__name__`` (nombre de la tool).
            - ``__doc__`` (descripción para el LLM).
            - Argumentos JSON-serializables.
            - Retorno JSON-serializable.
        output_schema: subclase ``BaseModel`` del schema final.
        input_text: input inicial al subagent.
        max_iterations: máximo número de iteraciones tool→llm
            antes de forzar finalización.

    Returns:
        Instancia ``output_schema`` o ``None`` si falló.

    Notas:

    - Si ``tools`` está vacío, el subagent es solo un wrapper de
      ``extract`` que parsea ``output_schema`` directo del input.
    - Si ``tools`` provee, el subagent itera: pregunta al LLM →
      si pide tool, ejecuta y devuelve resultado → repite hasta
      que LLM devuelva el JSON estructurado o se agote
      ``max_iterations``.
    """
    from .nlu import extract  # local para evitar circular imports

    if not output_schema:
        raise ValueError("subagent requiere output_schema")

    tools_list = list(tools or [])

    # Caso 1: sin tools → simple extract.
    if not tools_list:
        return extract(env, input_text or "(sin input)", output_schema, hint=system_prompt)

    # Caso 2: con tools → loop manual.
    Cfg = env["rapitech.ai.configuration"]
    cfg_rec = Cfg.sudo().search(
        [
            ("company_id", "=", env.company.id),
        ],
        limit=1,
    )
    if not cfg_rec:
        cfg_rec = Cfg.sudo().search([], limit=1)
    if not cfg_rec:
        return None

    tool_specs = _format_tool_specs(tools_list)
    augmented_prompt = (
        f"{system_prompt}\n\n"
        f"Tools disponibles:\n{tool_specs}\n\n"
        f"Para usar una tool, devuelve JSON con forma "
        f'{{"tool": "<name>", "args": {{...}}}}.\n'
        f"Para finalizar con el resultado, devuelve JSON con forma "
        f'{{"final": <output_schema_json>}}.\n'
        f"Solo JSON, sin markdown."
    )

    transcript = [f"USER: {input_text}".strip()]
    for it in range(max_iterations):
        try:
            raw = cfg_rec.generate_structured_reply(
                "\n".join(transcript),
                system_instruction=augmented_prompt,
            )
            data = cfg_rec.parse_json_object_from_model_text(raw)
        except Exception:
            _logger.exception("Subagent iter %d: LLM/parse falló.", it)
            return None
        if not isinstance(data, dict):
            return None
        if "final" in data:
            try:
                return output_schema(**(data["final"] or {}))
            except Exception:
                _logger.warning(
                    "Subagent: output schema no valida: %s",
                    data,
                )
                return None
        if "tool" in data:
            tool_name = data["tool"]
            args = data.get("args") or {}
            tool = next(
                (t for t in tools_list if t.__name__ == tool_name),
                None,
            )
            if tool is None:
                transcript.append(f"ERROR: tool '{tool_name}' no existe.")
                continue
            try:
                result = tool(**args) if isinstance(args, dict) else tool(args)
            except Exception as exc:
                transcript.append(f"ERROR ejecutando {tool_name}: {exc}")
                continue
            try:
                result_str = json.dumps(result, ensure_ascii=False)
            except (TypeError, ValueError):
                result_str = repr(result)
            transcript.append(f"TOOL_RESULT[{tool_name}]: {result_str}")
            continue
        # Sin tool ni final → fuerza next iteration.
    _logger.warning(
        "Subagent: agotó max_iterations=%d sin output final.",
        max_iterations,
    )
    return None


def _format_tool_specs(tools):
    lines = []
    for t in tools:
        name = getattr(t, "__name__", "tool")
        doc = (t.__doc__ or "").strip().splitlines()
        summary = doc[0] if doc else ""
        lines.append(f"- {name}: {summary}")
    return "\n".join(lines)
