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


class res_company(models.Model):
    _inherit = "res.company"

    enable_whatsapp = fields.Boolean(string="Enable WhatsApp")
    enable_sms = fields.Boolean(string="Enable SMS")
    enable_email = fields.Boolean(string="Enable Email")


class ResConfigSettings(models.TransientModel):
    _inherit = "res.config.settings"

    enable_whatsapp = fields.Boolean(string="Enable WhatsApp", related="company_id.enable_whatsapp", readonly=False)

    enable_sms = fields.Boolean(string="Enable SMS", related="company_id.enable_sms", readonly=False)
    enable_email = fields.Boolean(string="Enable Email", related="company_id.enable_email", readonly=False)


# vim:expandtab:smartindent:tabstop=4:softtabstop=4:shiftwidth=4:
