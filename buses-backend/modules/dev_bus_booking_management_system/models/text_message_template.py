# -*- coding: utf-8 -*-
##############################################################################
#
#    OpenERP, Open Source Management Solution
#    Copyright (C) 2015 Devintelle Software Solutions (<http://devintellecs.com>).
#
##############################################################################
from odoo import fields, models


class textlocal_sms_template(models.Model):
    _name = "textlocal.sms.template"
    _description = "Textlocal SMS Template"

    name = fields.Char(string="Name", required=True)
    message = fields.Text("Message")


# vim:expandtab:smartindent:tabstop=4:softtabstop=4:shiftwidth=4:
