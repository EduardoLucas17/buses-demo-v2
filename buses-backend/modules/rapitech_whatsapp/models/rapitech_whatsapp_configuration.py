# -*- coding: utf-8 -*-
import base64
import secrets

from odoo import api, fields, models


class RapitechWhatsappConfiguration(models.Model):
    _name = "rapitech.whatsapp.configuration"
    _description = "Configuración WhatsApp Evolution"
    _inherit = ["mail.thread", "mail.activity.mixin"]
    _rec_name = "evolution_instance_name"

    company_id = fields.Many2one(
        "res.company",
        string="Compañía",
        required=True,
        default=lambda self: self.env.company,
    )
    active = fields.Boolean(default=True, tracking=True)
    evolution_base_url = fields.Char(
        string="URL base Evolution",
        required=True,
        tracking=True,
        help="Por ejemplo https://evolution.ejemplo.com",
    )
    evolution_api_key = fields.Char(
        string="Clave API Evolution",
        required=True,
        tracking=True,
    )
    evolution_instance_name = fields.Char(
        string="Nombre de instancia",
        required=True,
        tracking=True,
        help="Debe coincidir con el campo instance de los webhooks.",
    )
    webhook_path_token = fields.Char(
        string="Token de URL del webhook",
        default=lambda self: secrets.token_urlsafe(24),
        required=True,
        tracking=True,
        help="Segmento secreto de la URL pública en Odoo; no compartir en cliente.",
    )
    webhook_secret = fields.Char(
        string="Secreto HMAC del webhook",
        tracking=True,
        help=(
            "Si se define, el webhook valida `X-Signature: sha256=HEX(hmac_sha256(body, secret))` "
            "y rechaza con 401 las firmas inválidas. Dejar vacío para compatibilidad con "
            "despliegues Evolution viejos que no firman (solo protege el token de URL)."
        ),
    )
    webhook_rate_limit_per_minute = fields.Integer(
        string="Límite por minuto",
        default=120,
        tracking=True,
        help=(
            "Cantidad máxima de peticiones por minuto por token de URL; al superar, el "
            "webhook responde 429 + Retry-After. Se cuenta por worker Odoo (en memoria), "
            "así que el total real es ~N_workers × este valor. 0 desactiva el límite."
        ),
    )
    webhook_url = fields.Char(
        string="URL del webhook",
        compute="_compute_webhook_url",
    )

    # --- Estado operativo (alimentado por eventos Evolution) -----------
    connection_state = fields.Selection(
        [
            ("unknown", "Desconocido"),
            ("open", "Conectado"),
            ("connecting", "Conectando"),
            ("close", "Desconectado"),
            ("logged_out", "Sesión cerrada"),
        ],
        string="Estado de conexión",
        default="unknown",
        readonly=True,
        tracking=True,
        help=(
            "Estado actual reportado por Evolution mediante el evento "
            "CONNECTION_UPDATE. Si está en `close` o `logged_out` el bot "
            "no puede recibir ni enviar mensajes hasta re-pairear."
        ),
    )
    last_connection_at = fields.Datetime(
        string="Último cambio de conexión",
        readonly=True,
    )
    last_disconnect_at = fields.Datetime(
        string="Última desconexión",
        readonly=True,
        help="Útil para alertas operativas: si esto es > 1h atrás y el bot debía estar arriba, alguien tiene que reconectar.",
    )
    last_qr_code = fields.Text(
        string="Último QR (base64)",
        readonly=True,
        help="Imagen QR codificada en base64 (data URL) que Evolution emite cuando hay que re-pairear. Cuando se actualiza, conviene escanearlo desde la app oficial de WhatsApp.",
    )
    last_qr_image = fields.Image(
        string="Último QR",
        compute="_compute_last_qr_image",
        store=False,
        readonly=True,
        help="Imagen QR derivada de last_qr_code para mostrar como widget image en el form.",
    )
    last_qr_at = fields.Datetime(
        string="Último QR emitido",
        readonly=True,
    )

    @api.depends("last_qr_code")
    def _compute_last_qr_image(self):
        """Decodifica el data URL base64 → bytes para widget image."""
        for rec in self:
            raw = rec.last_qr_code or ""
            if not raw:
                rec.last_qr_image = False
                continue
            payload = raw.split(",", 1)[1] if "," in raw else raw
            try:
                rec.last_qr_image = base64.b64decode(payload)
            except Exception:
                rec.last_qr_image = False

    _sql_constraints = [
        (
            "rapitech_whatsapp_configuration_instance_unique",
            "unique(evolution_instance_name)",
            "El nombre de instancia Evolution debe ser único globalmente "
            "(el nombre lo elige Evolution y sirve para enrutar webhooks; "
            "dos compañías con la misma instancia se pisarían).",
        ),
    ]

    @api.depends("webhook_path_token")
    def _compute_webhook_url(self):
        base = self.env["ir.config_parameter"].sudo().get_param("web.base.url") or ""
        base = base.rstrip("/")
        for record in self:
            token = (record.webhook_path_token or "").strip()
            if base and token:
                record.webhook_url = f"{base}/rapitech/whatsapp/incoming/{token}/messages-upsert"
            else:
                record.webhook_url = ""

    def action_open_test_wizard(self):
        self.ensure_one()
        return {
            "type": "ir.actions.act_window",
            "name": "Envío de prueba",
            "res_model": "rapitech.whatsapp.test.wizard",
            "view_mode": "form",
            "target": "new",
            "context": {
                "default_configuration_id": self.id,
            },
        }

    @api.model
    def get_by_instance_name(self, instance_name):
        if not instance_name:
            return self.env["rapitech.whatsapp.configuration"]
        return self.sudo().search(
            [("evolution_instance_name", "=", instance_name), ("active", "=", True)],
            limit=1,
        )

    def action_refresh_connection_state(self):
        """Botón manual: pulla el estado actual desde Evolution API.

        Útil cuando los webhooks `connection.update` no están configurados
        en Evolution (algunas instalaciones solo mandan eventos de
        mensajes). Llama GET /instance/connectionState/{instance}.
        """
        from odoo import fields as odoo_fields

        Api = self.env["rapitech.whatsapp.evolution.api"].sudo()
        for rec in self:
            state = Api.fetch_connection_state(rec)
            now = odoo_fields.Datetime.now()
            values = {
                "connection_state": state,
                "last_connection_at": now,
            }
            if state == "close":
                values["last_disconnect_at"] = now
            rec.write(values)
        return True

    def action_pull_qr_code(self):
        """Botón manual: pulla un QR fresco desde Evolution para
        re-pairear la sesión. Útil cuando connection_state está en
        close/connecting y necesitamos escanear sin abrir el panel
        Evolution externo.
        """
        from odoo import fields as odoo_fields
        from odoo.exceptions import UserError

        Api = self.env["rapitech.whatsapp.evolution.api"].sudo()
        for rec in self:
            qr = Api.fetch_qr_code(rec)
            if not qr:
                raise UserError(
                    "Evolution no devolvió QR. La instancia puede "
                    "estar ya conectada (state=open) o el endpoint no "
                    "responde. Revisa el estado primero."
                )
            rec.write(
                {
                    "last_qr_code": qr,
                    "last_qr_at": odoo_fields.Datetime.now(),
                }
            )
        return True

    @api.model
    def cron_refresh_connection_state(self):
        """Cron: refresca estado de conexión de todas las instancias
        activas. Frecuencia recomendada: cada 5-10 min."""
        configurations = self.sudo().search([("active", "=", True)])
        for config in configurations:
            try:
                config.action_refresh_connection_state()
            except Exception as error:
                self.env["ir.logging"].sudo().create(
                    {
                        "name": "rapitech.whatsapp.connection",
                        "type": "server",
                        "level": "WARNING",
                        "message": f"Cron refresh state {config.evolution_instance_name}: {error}",
                        "path": "rapitech_whatsapp.cron",
                        "func": "cron_refresh_connection_state",
                        "line": "0",
                    }
                )
