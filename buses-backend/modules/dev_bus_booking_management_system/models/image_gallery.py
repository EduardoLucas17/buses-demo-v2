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


class dev_image_gallery(models.Model):
    _name = "dev.image.gallery"
    _description = "Image Gallery"

    fleet_id = fields.Many2one("fleet.vehicle", string="Vehicle")
    name = fields.Char("Name", required=True)
    image = fields.Binary("Image", required=True)


# vim:expandtab:smartindent:tabstop=4:softtabstop=4:shiftwidth=4:
