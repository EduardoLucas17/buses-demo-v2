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
from odoo.exceptions import UserError


class TripBookingLine(models.Model):
    _name = "trip.booking.line"
    _description = "Trip Booking Line"
    _rec_name = "seat_id"
    _order = "seat_id asc"

    trip_id = fields.Many2one("trip.information", string="Trip")
    # seat_no = fields.Char(string="Seat No")
    customer = fields.Char(string="Passenger")
    email = fields.Char(string="Email")
    phone = fields.Char(string="Phone")
    paternal_surname = fields.Char(string="Apellido Paterno")
    maternal_surname = fields.Char(string="Apellido Materno")
    document_type = fields.Char(string="Tipo de Documento")
    document_number = fields.Char(string="Número de Documento")
    pickup = fields.Many2one("bus.droping.point", string="Pickup Point")
    drop = fields.Many2one("bus.droping.point", string="Drop Point")
    booked = fields.Boolean(string="Booked")
    ticket_number = fields.Char(string="Ticket Number")
    seat_id = fields.Many2one("bus.seat.layout", string="Seat No")
    is_cancelled = fields.Boolean(string="Cancelled")
    company_id = fields.Many2one("res.company", string="Company", default=lambda self: self.env.user.company_id.id)
    user_id = fields.Many2one("res.users", string="User", default=lambda self: self.env.user.id)
    price = fields.Float(string="Fare")
    trip_date = fields.Datetime(related="trip_id.start_state_time", store=True)
    status = fields.Selection(
        [("in_process", "In Process"), ("confirm", "Confirm")], string="State", default="in_process"
    )

    def print_line_ticket(self):

        return self.env.ref("dev_bus_booking_management_system.menu_bus_ticket_report").report_action(self)

    def action_send_email(self):
        for record in self:
            if not record.email:
                raise UserError("No email found for this booking line.")

            template = self.env.ref(
                "dev_bus_booking_management_system.email_template_trip_booking_line1", raise_if_not_found=False
            )

            if not template:
                raise UserError("Email template not found.")

            print(template.send_mail(record.id, force_send=True))
