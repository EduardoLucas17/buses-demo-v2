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


class FleetVehicle(models.Model):
    _inherit = "fleet.vehicle"

    gallery_ids = fields.One2many("dev.image.gallery", "fleet_id", string="Image Gallery")
    amenity_ids = fields.Many2many("bus.amenities", string="Amenities")
