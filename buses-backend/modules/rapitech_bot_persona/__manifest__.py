# -*- coding: utf-8 -*-
{
    "name": "Rapitech Bot Persona",
    "version": "18.0.0.0.0",
    "summary": ("Personalidad del bot (nombre, tono, emojis, prompt LLM)"),
    "description": """
Capa que define la **personalidad** del bot conversacional —
nombre, tono, frases extras, emojis, prompt LLM, fechas seasonal,
canales soportados. Solo aplica a bots **customer-facing**.

Reusable cross-empresa: hotel, restaurante, mercado, FAQ, soporte,
WhatsApp, kiosko táctil, web chat — cualquier bot que hable con un
cliente final puede consumir personas configuradas desde acá.
    """,
    "category": "Tools",
    "author": "Rapitech",
    "website": "https://rapi.tech",
    "license": "LGPL-3",
    "depends": [
        "rapitech_bot_engine",
    ],
    "data": [
        "security/ir.model.access.csv",
        "views/rapitech_bot_persona_views.xml",
        "data/bot_persona_data.xml",
    ],
    "installable": True,
    "application": False,
    "auto_install": False,
}
