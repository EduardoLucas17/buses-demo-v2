# -*- coding: utf-8 -*-
##############################################################################
#
#    OpenERP, Open Source Management Solution
#    Copyright (C) 2015 DevIntelle Consulting Service Pvt.Ltd (<http://www.devintellecs.com>).
#
#    For Module Support : devintelle@gmail.com  or Skype : devintelle
#
##############################################################################

from odoo import api, fields, models


class TripInformation(models.Model):
    _name = "trip.information"
    _rec_name = "route_id"
    _description = "Trip Information"
    _order = "id desc"

    route_id = fields.Many2one("route.route", string="Route")
    route_line_id = fields.Many2one("route.line", string="Route")
    bus_id = fields.Many2one("bus.type", string="Bus")
    start_point = fields.Many2one("bus.point", string="Start Point")
    end_point = fields.Many2one("bus.point", string="End Point")
    journey_date = fields.Date(string="Journey Date")
    start_state_time = fields.Datetime(string="Start DateTime")
    end_date_time = fields.Datetime(string="End DateTime")
    trip_booking_line = fields.One2many("trip.booking.line", "trip_id", string="Trip Bookings")
    total_seat = fields.Integer(string="Total Seat", compute="_compute_seats", store=True)
    booked_seat = fields.Integer(string="Booked Seat", compute="_compute_seats", store=True)
    cancel_seat = fields.Integer(string="Cancelled Seat", compute="_compute_seats", store=True)
    remaining_seat = fields.Integer(string="Remaining Seat", compute="_compute_seats", store=True)
    bus_type = fields.Many2one("fleet.vehicle.model.category", string="Bus Type")

    @api.onchange("bus_id")
    def _onchange_fleet_vehicle_id(self):
        if self.bus_id:
            self.bus_type = self.bus_id.bus_type
        else:
            self.bus_type = False

    @api.depends("trip_booking_line.booked")
    def _compute_seats(self):
        for rec in self:
            rec.total_seat = rec.bus_id.maximum
            rec.booked_seat = len([line for line in rec.trip_booking_line if line.booked])
            rec.remaining_seat = rec.total_seat - rec.booked_seat
            rec.cancel_seat = len([line for line in rec.trip_booking_line if not line.booked])
