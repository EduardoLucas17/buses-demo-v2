# -*- coding: utf-8 -*-
from odoo import fields, models


class RapitechAiConfiguration(models.Model):
    _inherit = "rapitech.ai.configuration"

    whatsapp_automated_reply = fields.Boolean(
        string="Respuestas automáticas en WhatsApp",
        default=True,
        help="Si está desactivado, los mensajes entrantes no generan respuesta por IA.",
    )
