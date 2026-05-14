# -*- coding: utf-8 -*-
{
    "name": "Rapitech WhatsApp (Evolution API)",
    "version": "18.0.0.0",
    "category": "Technical",
    "license": "LGPL-3",
    "summary": "Integración WhatsApp mediante Evolution API",
    "description": """
        Webhook de mensajes entrantes, envío de texto, adjuntos y hooks para extensiones.
    """,
    "author": "Rapitech",
    "website": "https://www.rapitech.com",
    "depends": ["base", "mail"],
    "data": [
        "security/rapitech_whatsapp_security.xml",
        "security/ir.model.access.csv",
        "data/ir_cron.xml",
        "wizard/rapitech_whatsapp_test_wizard_views.xml",
        "views/rapitech_whatsapp_configuration_views.xml",
        "views/rapitech_whatsapp_message_views.xml",
    ],
    "installable": True,
    "application": False,
}
