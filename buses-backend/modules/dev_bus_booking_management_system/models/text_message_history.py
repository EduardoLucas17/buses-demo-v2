# -*- coding: utf-8 -*-
##############################################################################
#
#    OpenERP, Open Source Management Solution
#    Copyright (C) 2015 Devintelle Software Solutions (<http://devintellecs.com>).
#
##############################################################################
from odoo import fields, models


class textlocal_sms_history(models.Model):
    _name = "textlocal.sms.history"
    _description = "Textlocal SMS History"

    name = fields.Char(string="Name")
    partner_id = fields.Many2one("res.partner", string="Customer")
    mobile = fields.Char(string="Mobile")
    email = fields.Char(string="Email")
    state = fields.Selection(
        [
            ("failed", "Failed"),
            ("sent", "Send"),
        ],
        string="Status",
    )
    textlocal_sms_id = fields.Many2one("textlocal.sms", string="Textlocal SMS")


# vim:expandtab:smartindent:tabstop=4:softtabstop=4:shiftwidth=4:
