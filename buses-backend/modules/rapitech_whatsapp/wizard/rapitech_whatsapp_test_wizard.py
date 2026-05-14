# -*- coding: utf-8 -*-
from odoo import fields, models
from odoo.exceptions import UserError


class RapitechWhatsappTestWizard(models.TransientModel):
    _name = "rapitech.whatsapp.test.wizard"
    _description = "Envío de prueba por Evolution API"

    configuration_id = fields.Many2one(
        "rapitech.whatsapp.configuration",
        string="Configuración",
        required=True,
    )
    destination_phone = fields.Char(
        string="Número destino",
        help="Número con código de país (solo dígitos o con +).",
    )
    message_to_send = fields.Text(
        string="Texto a enviar",
        default="Mensaje de prueba enviado desde Odoo.",
    )

    def action_run_test(self):
        self.ensure_one()
        configuration = self.configuration_id
        if not (self.destination_phone or "").strip():
            raise UserError("Indique el número destino.")
        if not (self.message_to_send or "").strip():
            raise UserError("Indique el texto a enviar.")
        self.env["rapitech.whatsapp.evolution.api"].sudo().send_text(
            configuration,
            self.destination_phone.strip(),
            self.message_to_send.strip(),
        )
        return {
            "type": "ir.actions.client",
            "tag": "display_notification",
            "params": {
                "title": "WhatsApp",
                "message": "Mensaje de prueba enviado correctamente.",
                "type": "success",
                "sticky": False,
            },
        }
