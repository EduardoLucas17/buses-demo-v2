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


class CancelTicketHistory(models.Model):
    _name = "cancel.ticket.history"
    _description = "Cancelled Ticket History"
    _rec_name = "ticket_number"

    booking_line_id = fields.Many2one("trip.booking.line", string="Cancelled Seat")
    route_id = fields.Many2one("trip.information", string="Route")
    ticket_number = fields.Char(string="Ticket Number")
    cancel_date = fields.Datetime(string="Cancelled On", default=fields.Datetime.now)
    phone = fields.Char(string="Phone")
    cancel_reason = fields.Text(string="Cancel Reason")
