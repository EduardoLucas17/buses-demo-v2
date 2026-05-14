# -*- coding: utf-8 -*-
##############################################################################
#
#    OpenERP, Open Source Management Solution
#    Copyright (C) 2015 DevIntelle Consulting Service Pvt.Ltd (<http://www.devintellecs.com>).
#
#    For Module Support : devintelle@gmail.com  or Skype : devintelle
#
##############################################################################

from odoo import fields, models


class BusWhatsappTemplate(models.Model):
    _name = "bus.whatsapp.template"
    _description = "Bus WhatsApp Template"
    _inherit = ["mail.thread", "mail.activity.mixin"]

    name = fields.Char(string="Template Name", required=True, tracking=True)
    message = fields.Text(string="Message", tracking=True)
    active = fields.Boolean(string="Active", default=False, tracking=True)
    company_id = fields.Many2one("res.company", string="Company", default=lambda self: self.env.user.company_id.id)
    user_id = fields.Many2one("res.users", string="User", default=lambda self: self.env.user.id)


# vim:expandtab:smartindent:tabstop=4:softtabstop=4:shiftwidth=4:
