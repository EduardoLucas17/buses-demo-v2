# -*- coding: utf-8 -*-
"""
Graph helpers — runtime LangGraph agnóstico.

Submódulos:

- ``builder``: StateGraph factory genérico.
- ``checkpointer``: PostgresSaver factory + setup tablas.
- ``middleware``: clases base (Logging, Retry, Telemetry).
- ``templating``: Jinja2 con ChainableUndefined.
- ``nlu``: extract con schema Pydantic + retry.
- ``intake_pattern``: mega-extractor reusable.
- ``threading``: interfaz ThreadIdResolver.
- ``skills_loader``: lee SKILL.md de paths.
- ``subagent_helper``: context quarantine.
- ``output_renderer``: ABC para renderers canal-específicos.
"""
