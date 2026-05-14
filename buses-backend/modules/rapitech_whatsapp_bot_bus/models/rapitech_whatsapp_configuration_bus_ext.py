# -*- coding: utf-8 -*-
from odoo import fields, models


class RapitechWhatsappConfiguration(models.Model):
    _inherit = "rapitech.whatsapp.configuration"

    def action_purge_whatsapp_history(self):
        """Elimina todos los mensajes WhatsApp y cuotas de consulta de la compañía (pruebas / reinicio)."""
        self.ensure_one()
        company = self.company_id
        Msg = self.env["rapitech.whatsapp.message"].sudo()
        Quota = self.env["rapitech.whatsapp.lookup_quota"].sudo()
        domain = [("company_id", "=", company.id)]
        n_msg = Msg.search_count(domain)
        n_quota = Quota.search_count(domain)
        Msg.search(domain).unlink()
        Quota.search(domain).unlink()
        return {
            "type": "ir.actions.client",
            "tag": "display_notification",
            "params": {
                "title": "Historial vaciado",
                "message": "Mensajes eliminados: %s. Registros de cuota eliminados: %s." % (n_msg, n_quota),
                "type": "success",
                "sticky": False,
            },
        }

    use_kiosk_business_context = fields.Boolean(
        string="Añadir contexto desde kiosco (Odoo)",
        default=False,
        help="Si está activo, se consulta el servicio de reservas cuando el mensaje permite inferir ruta "
        "y fecha, y ese resultado se envía a la IA genérica como contexto de negocio para este canal "
        "WhatsApp.",
    )
    kiosk_system_prompt_override = fields.Text(
        string="Reemplazo total del system prompt (kiosco)",
        groups="base.group_system",
        tracking=True,
        help="Técnico/admin. Si está lleno, este texto reemplaza **por completo** el system "
        "prompt por defecto del canal kiosco WhatsApp. El contrato JSON estructurado "
        "a este texto. El input se sanitiza (escape de role markers, truncado a 4000 "
        "chars) y al final se apendizan reglas inmutables anti-injection. "
        "Dejá vacío para usar el prompt por defecto.",
    )
    kiosk_business_context_extra = fields.Text(
        string="Contexto de negocio extra (kiosco)",
        groups="base.group_system",
        tracking=True,
        help="Técnico/admin. Texto libre que se anexa al final del contexto de negocio que "
        "arma el canal kiosco (catálogo, precios, viajes, etc.). Útil para dar al LLM "
        'reglas puntuales del día (p. ej. "esta semana la ruta Lima-Ica tiene 20% off", '
        '"no vender para el servicio 14:00 del sábado, está bajo revisión"). '
        "Sanitizado y truncado a 2000 chars.",
    )
    kiosk_whatsapp_message_retention_days = fields.Integer(
        string="Retención mensajes WhatsApp (días)",
        default=7,
        help="Los mensajes entrantes/salientes de este canal más antiguos que este plazo se eliminan "
        "automáticamente para reducir carga y contexto acumulado.",
    )
    kiosk_lookup_quota_retention_days = fields.Integer(
        string="Retención registros de cuota (días)",
        default=90,
        help="Registros de límites por chat más antiguos que este plazo se eliminan.",
    )
    kiosk_conversation_merge_hours = fields.Integer(
        string="Horas de historial fusionado",
        default=24,
        help="Ventana temporal al unir mensajes del mismo chat antes de enviar el texto a la IA.",
    )
    kiosk_conversation_merge_max_messages = fields.Integer(
        string="Máximo mensajes fusionados",
        default=24,
        help="Cantidad máxima de mensajes entrantes recientes que se concatenan en el contexto.",
    )
    kiosk_lookup_dni_max = fields.Integer(
        string="Máximo consultas DNI por chat y ventana",
        default=10,
        help="Tras superar este número de consultas automáticas por documento (MIGO/Odoo) en la misma "
        "ventana, el chat queda bloqueado temporalmente para ese tipo de consulta.",
    )
    kiosk_lookup_ticket_max = fields.Integer(
        string="Máximo consultas pasaje/código por chat y ventana",
        default=10,
    )
    kiosk_lookup_ruc_max = fields.Integer(
        string="Máximo consultas RUC por chat y ventana",
        default=10,
    )
    kiosk_lookup_sensitive_window_hours = fields.Integer(
        string="Ventana horas (límites DNI/RUC/pasaje)",
        default=24,
    )
    kiosk_lookup_sensitive_block_hours = fields.Integer(
        string="Horas de bloqueo al superar límite",
        default=24,
    )
    kiosk_whatsapp_test_mobile = fields.Char(
        string="Celular de prueba (9 dígitos)",
        default="111111111",
        help="Si el usuario envía exactamente este número, el canal lo trata como celular válido para pruebas "
        "Mercado Pago (sandbox). No debe confundirse con DNI (8 dígitos). Vacío = desactivado.",
    )
