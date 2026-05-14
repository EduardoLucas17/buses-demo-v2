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


class bus_amenities(models.Model):
    _name = "bus.amenities"
    _description = "Bus Amenities"
    _inherit = ["mail.thread.cc", "mail.activity.mixin"]

    name = fields.Char(string="Name", required=True, tracking=True)
    image = fields.Binary(string="Reference Image")


# vim:expandtab:smartindent:tabstop=4:softtabstop=4:shiftwidth=4:
