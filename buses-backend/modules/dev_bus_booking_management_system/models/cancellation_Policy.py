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


class CancellationPolicy(models.Model):
    _name = "bus.cancellation.policy"
    _description = "Cancellation Policy"

    name = fields.Char(string="Name", required=True)
    policy_html = fields.Html(string="Policy Details")
    active = fields.Boolean(string="Active", default=True)
