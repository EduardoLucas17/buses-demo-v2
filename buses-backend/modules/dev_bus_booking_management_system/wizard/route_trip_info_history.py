# -*- coding: utf-8 -*-
##############################################################################
#
#    OpenERP, Open Source Management Solution
#    Copyright (C) 2015 DevIntelle Consulting Service Pvt.Ltd (<http://www.devintellecs.com>).
#
#    For Module Support : devintelle@gmail.com  or Skype : devintelle
#
##########################################################################

from datetime import date

from odoo import fields, models


class RouteTripHistory(models.TransientModel):
    _name = "route.trip.history"
    _description = "Route Trip History Report"

    def print_pdf(self):
        return self.env.ref("dev_bus_booking_management_system.menu_bus_trip_history_report").report_action(self)

    route_id = fields.Many2many("route.route", string="Route")
    journey_date = fields.Date(string="Jouney Date", default=date.today(), required=True)


# vim:expandtab:smartindent:tabstop=4:softtabstop=4:shiftwidth=4:
