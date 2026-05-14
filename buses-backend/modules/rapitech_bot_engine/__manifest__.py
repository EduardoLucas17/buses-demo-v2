# -*- coding: utf-8 -*-
{
    "name": "Rapitech Bot Engine",
    "version": "18.0.0.0.0",
    "summary": "Runtime LangGraph agnóstico para agentes de IA ",
    "description": """

Capa base del sistema de agentes. Provee el runtime
LangGraph **agnóstico**

- AbstractModel ``rapitech.bot.engine`` con hooks vacíos para que
  módulos de dominio y canal hereden y registren nodos / router /
  thread_id.
- Builder genérico que arma ``StateGraph`` a partir de los handlers
  registrados.
- Checkpointer Postgres (``langgraph-checkpoint-postgres``) que
  reusa la misma DB de Odoo.
- Helpers NLU genéricos sobre ``rapitech_ai`` (extract con schema
  Pydantic + retry).
- Templating Jinja2 base (con ``ChainableUndefined`` para no romper
  ante atributos faltantes).
- Patrón mega-extractor (intake) reusable.
- Skills loader genérico (lee ``SKILL.md`` de paths configurables).
- Subagent helper (context quarantine + structured output).
- Middleware base (logging PII, retry, telemetría).


""",
    "category": "Tools",
    "author": "Rapitech",
    "website": "https://rapi.tech",
    "license": "LGPL-3",
    "depends": [
        "rapitech_ai",
    ],
    "external_dependencies": {
        "python": [
            "langgraph",
            "langchain_core",
            "langgraph_checkpoint_postgres",
        ],
    },
    "data": [
        "security/ir.model.access.csv",
    ],
    "installable": True,
    "application": False,
    "auto_install": False,
}
