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


class BusDropingPoint(models.Model):
    _name = "bus.droping.point"
    _rec_name = "name"
    _description = "Dropping Point"

    name = fields.Char(string="Ciudad", required=True)


class BusPoint(models.Model):
    _name = "bus.point"
    _rec_name = "name"
    _description = "Bus Point"
    _inherit = ["mail.thread", "mail.activity.mixin"]

    name = fields.Char(
        string="Ciudad",
        required=True,
        tracking=True,
        help="Ciudad en el flujo del kiosco; las paradas/terminales se eligen en un paso aparte.",
    )
    dropping_point = fields.Many2many("bus.droping.point", string="Dropping Points", required=True, tracking=True)
