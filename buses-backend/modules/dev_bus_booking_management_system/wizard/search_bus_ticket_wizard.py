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


class SearchBusTicketWizard(models.TransientModel):
    _name = "search.bus.ticket.wizard"
    _description = "Search Bus Ticket Wizard"

    start_point = fields.Many2one("bus.droping.point", string="Start Point", required=True)
    end_point = fields.Many2one("bus.droping.point", string="End Point", required=True)
    journey_date = fields.Date(string="Journey Date", required=True)
    bus_type = fields.Many2one("bus.type", string="Bus Type")

    def action_search_bus(self):
        self.ensure_one()
        domain = [
            ("from_point.dropping_point", "=", self.start_point.id),
            ("to_point.dropping_point", "=", self.end_point.id),
        ]
        if self.bus_type:
            domain.append(("route_id.bus_id", "=", self.bus_type.id))

        route_lines = self.env["route.line"].search(domain)

        return {
            "type": "ir.actions.act_window",
            "name": "Available Buses",
            "res_model": "route.line",
            "view_mode": "tree",
            "views": [
                (self.env.ref("dev_bus_booking_management_system.view_route_line_tree_with_book_button").id, "tree")
            ],
            "domain": [("id", "in", route_lines.ids)],
            "target": "current",
        }
