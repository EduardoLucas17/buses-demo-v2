# -*- coding: utf-8 -*-
{
    "name": "Rapitech IA",
    "version": "18.0.0.0.1",
    "category": "Technical",
    "summary": "Capa genérica de IA",
    "description": """
        Configuración centralizada de proveedores de IA.
        - Google Gemini (REST).
        - OpenAI Chat Completions y transcripción compatible.
        - Anthropic Claude (Messages API).
    """,
    "author": "Rapid Technologies SAC",
    "website": "https://www.rapi.tech",
    "depends": ["base", "mail"],
    "data": [
        "security/rapitech_ai_security.xml",
        "security/ir.model.access.csv",
        "wizard/rapitech_ai_playground_wizard_views.xml",
        "views/rapitech_ai_configuration_views.xml",
    ],
    "license": "LGPL-3",
    "installable": True,
    "application": False,
}
