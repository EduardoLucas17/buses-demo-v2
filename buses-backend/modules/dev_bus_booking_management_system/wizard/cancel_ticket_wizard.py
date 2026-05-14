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


class CancelTicketWizard(models.TransientModel):
    _name = "cancel.ticket.wizard"
    _description = "Cancel Ticket Wizard"

    ticket_number = fields.Char(string="Ticket Number")
    booking_line_ids = fields.Many2many("trip.booking.line", string="Booking Lines")

    cancel_reason = fields.Text(string="Cancel Reason")

    @api.onchange("ticket_number")
    def _onchange_ticket_number(self):
        if self.ticket_number:
            matching_lines = self.env["trip.booking.line"].search([("ticket_number", "=", self.ticket_number)])
            print(f"Found {len(matching_lines)} matching lines")
            self.booking_line_ids = [(6, 0, matching_lines.ids)]
        else:
            self.booking_line_ids = [(5, 0, 0)]

    # def action_cancel_ticket(self):
    #     fresh_data = self.env['trip.booking.line'].browse(self.booking_line_ids.ids).read(['id', 'booked','ticket_number','phone','trip_id'])
    #     for record in fresh_data:
    #         booked_value = record['booked']
    #         line_id = record['id']
    #         ticket_number = record['ticket_number']
    #         phone = record['phone']
    #         trip_id = record['trip_id'][0]

    #         if not booked_value:
    #         # Check if already exists
    #             already_exists = self.env['cancel.ticket.history'].search_count([('booking_line_id', '=', line_id)]) > 0

    #             if not already_exists:
    #                 self.env['cancel.ticket.history'].create({
    #                     'booking_line_id': line_id,
    #                     'ticket_number': ticket_number,
    #                     'phone':phone,
    #                     'route_id':trip_id,
    #                     'cancel_reason':self.cancel_reason,
    #                 })

    #         self.env['trip.booking.line'].browse(record['id']).write({'booked': booked_value})

    def action_cancel_ticket(self):
        fresh_data = (
            self.env["trip.booking.line"]
            .browse(self.booking_line_ids.ids)
            .read(["id", "booked", "ticket_number", "phone", "trip_id", "email"])
        )

        for index, record in enumerate(fresh_data):
            booked_value = record["booked"]
            line_id = record["id"]
            ticket_number = record["ticket_number"]
            phone = record["phone"]
            trip_id = record["trip_id"][0]

            if not booked_value:
                already_exists = self.env["cancel.ticket.history"].search_count([("booking_line_id", "=", line_id)]) > 0

                if not already_exists:
                    self.env["cancel.ticket.history"].create(
                        {
                            "booking_line_id": line_id,
                            "ticket_number": ticket_number,
                            "phone": phone,
                            "route_id": trip_id,
                            "cancel_reason": self.cancel_reason,
                        }
                    )

                # ✅ Send email only for the first unbooked line
                if index == 0 and record.get("email"):
                    mail_template = self.env.ref(
                        "dev_bus_booking_management_system.email_template_cancel_ticket", raise_if_not_found=False
                    )
                    if mail_template:
                        mail_template.send_mail(line_id, force_send=True)

            self.env["trip.booking.line"].browse(record["id"]).write({"booked": booked_value})
