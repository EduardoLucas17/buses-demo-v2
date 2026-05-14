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


class BusTicketWizard(models.TransientModel):
    _name = "bus.ticket.wizard"
    _description = "Bus Ticket Booking Wizard"

    route_id = fields.Many2one("route.route", string="Route")
    route_line_id = fields.Many2one("route.line", string="Route", readonly=True)
    seat_no = fields.Char(string="Seat No", required=True)
    name = fields.Char(string="Name", required=True)
    email = fields.Char(string="Email", required=True)
    phone = fields.Char(string="Phone", required=True)
    journey_date = fields.Date(string="Journey Date", required=True)
    bus_type = fields.Many2one("bus.type", string="Bus Type")

    def action_confirm_booking(self):
        self.ensure_one()
        route = self.route_id
        trip = self.env["trip.information"].search(
            [("route_line_id", "=", self.route_line_id.id), ("journey_date", "=", self.journey_date)], limit=1
        )

        if not trip:
            trip = self.env["trip.information"].create(
                {
                    "route_id": route.id,
                    "journey_date": self.journey_date,
                    "start_point": route.boarding_point.id,
                    "end_point": route.drop_point.id,
                    "bus_id": route.bus_id.id,
                }
            )

        self.env["trip.booking.line"].create(
            {
                "trip_id": trip.id,
                "seat_no": self.seat_no,
                "customer": self.name,
                "email": self.email,
                "phone": self.phone,
            }
        )
