# -*- coding: utf-8 -*-
##############################################################################
#
#    OpenERP, Open Source Management Solution
#    Copyright (C) 2015 Devintelle Software Solutions (<http://devintellecs.com>).
#
##############################################################################

from odoo import api, fields, models


class ResCompany(models.Model):
    _inherit = "res.company"

    textlocal_api_key = fields.Char(string="TextLocal API key", readonly=False)
    description = fields.Char(string="Description", readonly=False)
    textlocal_allow = fields.Boolean(string="TextLocal SMS Gateway", readonly=False)


class ResConfigSettings(models.TransientModel):
    _inherit = "res.config.settings"

    textlocal_allow = fields.Boolean(
        related="company_id.textlocal_allow", readonly=False, string="TextLocal SMS Gateway"
    )
    textlocal_api_key = fields.Char(related="company_id.textlocal_api_key", readonly=False, string="TextLocal API key")
    description = fields.Char(related="company_id.description", readonly=False, string="Description")

    rapitech_kiosk_default_origin_id = fields.Many2one(
        "bus.droping.point",
        string="Ubicación del tótem (origen por defecto)",
        help=(
            "Parada donde está instalada la máquina. El kiosco usará esta ciudad como origen "
            "inicial; el pasajero puede cambiarla en pantalla. Se pueden elegir todas las paradas del catálogo."
        ),
    )

    @api.model
    def get_values(self):
        res = super().get_values()
        raw = self.env["ir.config_parameter"].sudo().get_param("rapitech.kiosk.default_origin_id", "")
        res["rapitech_kiosk_default_origin_id"] = int(raw) if str(raw).strip().isdigit() else False
        return res

    def set_values(self):
        super().set_values()
        icp = self.env["ir.config_parameter"].sudo()
        origin = self.rapitech_kiosk_default_origin_id
        if origin:
            icp.set_param("rapitech.kiosk.default_origin_id", str(origin.id))
        else:
            icp.set_param("rapitech.kiosk.default_origin_id", "")


# vim:expandtab:smartindent:tabstop=4:softtabstop=4:shiftwidth=4:
