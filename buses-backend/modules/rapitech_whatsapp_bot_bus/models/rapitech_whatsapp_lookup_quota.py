# -*- coding: utf-8 -*-
import logging
from datetime import timedelta

from odoo import api, fields, models

_logger = logging.getLogger(__name__)


class RapitechWhatsappLookupQuota(models.Model):
    _name = "rapitech.whatsapp.lookup_quota"
    _description = "Cuotas de consultas sensibles por chat WhatsApp"
    _rec_name = "remote_contact"

    company_id = fields.Many2one(
        "res.company",
        string="Compañía",
        required=True,
        ondelete="cascade",
        index=True,
    )
    remote_contact = fields.Char(string="Contacto remoto", required=True, index=True)
    dni_count = fields.Integer(string="Consultas DNI", default=0)
    dni_window_start = fields.Datetime(string="Inicio ventana DNI")
    dni_blocked_until = fields.Datetime(string="Bloqueo consultas DNI hasta")
    ticket_count = fields.Integer(string="Consultas pasaje", default=0)
    ticket_window_start = fields.Datetime(string="Inicio ventana pasaje")
    ticket_blocked_until = fields.Datetime(string="Bloqueo consultas pasaje hasta")
    ruc_count = fields.Integer(string="Consultas RUC", default=0)
    ruc_window_start = fields.Datetime(string="Inicio ventana RUC")
    ruc_blocked_until = fields.Datetime(string="Bloqueo consultas RUC hasta")

    _sql_constraints = [
        (
            "company_remote_unique",
            "unique(company_id, remote_contact)",
            "Ya existe registro de cuota para este contacto en la compañía.",
        ),
    ]

    @api.model
    def _get_or_create_row(self, company_id, remote_contact):
        if not company_id or not remote_contact:
            return self.browse()
        row = self.sudo().search(
            [
                ("company_id", "=", company_id),
                ("remote_contact", "=", remote_contact),
            ],
            limit=1,
        )
        if row:
            return row
        return self.sudo().create(
            {
                "company_id": company_id,
                "remote_contact": remote_contact,
            }
        )

    @api.model
    def check_increment_sensitive(
        self,
        company_id,
        remote_contact,
        kind,
        max_calls,
        window_hours,
        block_hours,
    ):
        """Incrementa contador ``kind`` y devuelve (allowed: bool, reason: str|None).

        kind: dni | ticket | ruc
        Se bloquea cuando tras incrementar el contador supera ``max_calls``.
        """
        if not company_id or not remote_contact or max_calls <= 0:
            return True, None
        row = self._get_or_create_row(company_id, remote_contact)
        if not row:
            return True, None
        now = fields.Datetime.now()
        if kind == "dni":
            block_f, count_f, start_f = "dni_blocked_until", "dni_count", "dni_window_start"
        elif kind == "ticket":
            block_f, count_f, start_f = "ticket_blocked_until", "ticket_count", "ticket_window_start"
        else:
            block_f, count_f, start_f = "ruc_blocked_until", "ruc_count", "ruc_window_start"
        blocked_until = getattr(row, block_f)
        if blocked_until:
            if blocked_until > now:
                return False, "blocked_active"
            row.sudo().write({block_f: False, count_f: 0, start_f: False})
            row.invalidate_recordset()
            row = self._get_or_create_row(company_id, remote_contact)
        window_end = timedelta(hours=window_hours or 24)
        current = getattr(row, count_f) or 0
        start = getattr(row, start_f)
        if start and (now - start) > window_end:
            current = 0
            start = False
        if not start:
            start = now
        current += 1
        vals = {count_f: current, start_f: start}
        if current > max_calls:
            vals[block_f] = now + timedelta(hours=block_hours or 24)
        row.sudo().write(vals)
        if current > max_calls:
            return False, "limit_exceeded"
        return True, None

    @api.model
    def cron_prune_storage(self):
        """Elimina mensajes WhatsApp antiguos y registros de cuota viejos según configuración."""
        Wap = self.env["rapitech.whatsapp.configuration"].sudo()
        Msg = self.env["rapitech.whatsapp.message"].sudo()
        for wap in Wap.search([]):
            company = wap.company_id
            days_msg = int(wap.kiosk_whatsapp_message_retention_days or 7)
            horizon_msg = fields.Datetime.now() - timedelta(days=days_msg)
            Msg.search(
                [
                    ("company_id", "=", company.id),
                    ("create_date", "<", horizon_msg),
                ]
            ).unlink()
            days_quota = int(wap.kiosk_lookup_quota_retention_days or 90)
            horizon_q = fields.Datetime.now() - timedelta(days=days_quota)
            self.sudo().search(
                [
                    ("company_id", "=", company.id),
                    ("write_date", "<", horizon_q),
                ]
            ).unlink()
        return True
