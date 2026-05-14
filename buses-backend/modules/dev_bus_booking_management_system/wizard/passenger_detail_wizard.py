# -*- coding: utf-8 -*-
##############################################################################
#
#    OpenERP, Open Source Management Solution
#    Copyright (C) 2015 DevIntelle Consulting Service Pvt.Ltd (<http://www.devintellecs.com>).
#
#    For Module Support : devintelle@gmail.com  or Skype : devintelle
#
##############################################################################
import logging
from datetime import datetime, time, timedelta

import pytz
from odoo import fields, models
from odoo.exceptions import ValidationError

_logger = logging.getLogger(__name__)


class PassengerDetailWizard(models.TransientModel):
    _name = "passenger.detail"
    _description = "Passenger Detail"
    _inherit = ["mail.thread", "mail.activity.mixin"]

    passenger_ids = fields.One2many("passenger.detail.info", "passenger_id", string="Passenger")
    company_id = fields.Many2one("res.company", string="Company", default=lambda self: self.env.company)

    def action_confirm_booking(self):
        selected_seats = self.env.context.get("selected_seats", [])
        pickup_id = self.env.context.get("start_point")
        drop_id = self.env.context.get("end_point")
        route_id = self.env.context.get("route_id")
        journey_date = self.env.context.get("journey_date")
        price = self.env.context.get("price")
        route = self.env["route.route"].browse(int(route_id))
        selected_seat = len(selected_seats)
        _logger.info("Number of selected seats: %d", selected_seat)
        _logger.info("Passenger count: %d", len(self.passenger_ids))
        if len(selected_seats) != len(self.passenger_ids):
            raise ValidationError(
                f"You selected {selected_seat} seat(s), so you must add {selected_seat} Passenger(s)."
            )

        booking_lines = []
        selected_seat = [int(seat) for seat in selected_seats]
        for seat, passenger in zip(selected_seat, self.passenger_ids, strict=False):
            booking_lines.append(
                (
                    0,
                    0,
                    {
                        "seat_id": seat,
                        "customer": passenger.partner_id,
                        "paternal_surname": passenger.paternal_surname,
                        "maternal_surname": passenger.maternal_surname,
                        "document_type": passenger.document_type,
                        "document_number": passenger.document_number,
                        "email": passenger.email,
                        "phone": passenger.mobile,
                        "pickup": pickup_id,
                        "drop": drop_id,
                        "ticket_number": self.env.context.get("ticket_number"),
                        "booked": True,
                        "price": price,
                        "status": "confirm",
                    },
                )
            )

        trip_day = route.trip_days
        if isinstance(journey_date, str):
            journey_date = datetime.strptime(journey_date, "%Y-%m-%d").date()
        start_time_obj = self.float_to_time(route.start_time)
        end_time_obj = self.float_to_time(route.end_time)

        user_tz = self.env.user.tz or "UTC"
        tz = pytz.timezone(user_tz)

        start_naive = datetime.combine(journey_date, start_time_obj)
        end_naive = datetime.combine(journey_date, end_time_obj) + timedelta(days=trip_day)

        start_aware = tz.localize(start_naive).astimezone(pytz.UTC)
        end_aware = tz.localize(end_naive).astimezone(pytz.UTC)

        start_datetime = start_aware.replace(tzinfo=None)
        end_datetime = end_aware.replace(tzinfo=None)

        existing_trip = self.env["trip.information"].search(
            [("route_id", "=", route.id), ("bus_type", "=", route.bus_type_id.id), ("journey_date", "=", journey_date)],
            limit=1,
        )

        if existing_trip:
            existing_trip.trip_booking_line = [(0, 0, line[2]) for line in booking_lines]
        else:
            self.env["trip.information"].create(
                {
                    "trip_booking_line": booking_lines,
                    "route_id": route_id,
                    "bus_id": route.bus_id.id,
                    "start_point": route.boarding_point.id,
                    "end_point": route.drop_point.id,
                    "journey_date": journey_date,
                    "start_state_time": start_datetime,
                    "end_date_time": end_datetime,
                    "bus_type": route.bus_type_id.id,
                }
            )

        # Compose message
        first_passenger = self.passenger_ids[0]
        mobile = first_passenger.mobile.replace(" ", "").replace("+", "")
        name = first_passenger.partner_id
        ticket_number = self.env.context.get("ticket_number") or "N/A"
        route_name = route.name or "N/A"
        start_time = self.float_to_time(route.start_time).strftime("%H:%M") if route.start_time else "00:00"
        pickup = route.boarding_point.name or "N/A"
        drop = route.drop_point.name or "N/A"
        bus_name = route.bus_id.id or "N/A"
        booking_lines_text = str(len(self.passenger_ids))

        message = (
            f"Dear *{name}*, your ticket *{ticket_number}* is confirmed for route *{route_name}*.\n"
            f"Departure: *{start_time}*, Boarding Point: *{pickup}*, Drop Point: *{drop}*, "
            f"Seats: *{selected_seat}*, Bus: *{bus_name}*\nThank you!"
        )

        # Company email flags
        company = self.env.company
        enable_whatsapp = company.enable_whatsapp
        enable_sms = company.enable_sms
        enable_email = company.enable_email

        if not enable_whatsapp and not enable_sms:
            raise ValidationError("Please enable either WhatsApp or SMS in the settings.")

        # WhatsApp
        if enable_whatsapp:
            formatted_message = message.replace(" ", "%20").replace("\n", "%0a")
            whatsapp_url = f"https://web.whatsapp.com/send?phone={mobile}&text={formatted_message}"

        # SMS
        if enable_sms:
            mobile_numbers = ",".join(
                [
                    passenger.mobile.replace(" ", "").replace("+", "")
                    for passenger in self.passenger_ids
                    if passenger.mobile
                ]
            )
            textlocal_sms = self.env["textlocal.sms"].create(
                {
                    "name": name,
                    "message": message,
                    "mobile_number": mobile_numbers,
                    "message_send_by": "mobile",
                }
            )
            textlocal_sms.send_message()

        print("selected_seats=================", selected_seats)

        # EMAIL via dynamic Python-side template
        if enable_email and first_passenger.email:
            template = self.env.ref("dev_bus_booking_management_system.mail_template_bus_ticket_confirmation")
            booking_lines_text = ", ".join(selected_seats)  # ✅ Comma-separated format
            template.with_context(
                ticket_number=ticket_number,
                route_name=route_name,
                start_time=start_time,
                pickup=pickup,
                drop=drop,
                booking_lines_text=booking_lines_text,
                company_email=self.env.company.email_formatted,
            ).send_mail(first_passenger.id, force_send=True)

        # Payment
        payment_vals = {
            "payment_type": "inbound",
            "partner_type": "customer",
            "passenger": first_passenger.partner_id,
            "amount": price,
            "currency_id": self.env.company.currency_id.id,
            "payment_method_id": self.env.ref("account.account_payment_method_manual_in").id,
            "journal_id": self.env["account.journal"].search([("type", "=", "bank")], limit=1).id,
            "date": journey_date,
            "memo": f"Bus Ticket Payment - {ticket_number}",
            "route_id": route_id,
        }
        payment = self.env["account.payment"].create(payment_vals)
        payment.action_post()
        payment.action_validate()

        if enable_whatsapp:
            return {
                "type": "ir.actions.act_url",
                "target": "new",
                "url": whatsapp_url,
            }
        return {"type": "ir.actions.client", "tag": "reload"}

    def float_to_time(self, float_time):
        hours = int(float_time)
        minutes = int(round((float_time - hours) * 60))
        return time(hour=hours, minute=minutes)


class PassengerDetailInfo(models.TransientModel):
    _name = "passenger.detail.info"
    _description = "Passenger Detail Information"
    _rec_name = "partner_id"

    partner_id = fields.Char(string="Nombre del Pasajero", required=True)
    paternal_surname = fields.Char(string="Apellido Paterno", required=True)
    maternal_surname = fields.Char(string="Apellido Materno", required=True)
    document_type = fields.Selection(
        [
            ("passport", "Passaporte"),
            ("DNI", "DNI"),
        ],
        string="Tipo de Documento",
        required=True,
    )
    document_number = fields.Char(string="Número de Documento", required=True)
    date_of_birth = fields.Date(string="Fecha de Nacimiento")
    mobile = fields.Char(string="Mobile", required=True, readonly=False)
    email = fields.Char(string="Email")
    gender = fields.Selection(
        [
            ("male", "Male"),
            ("female", "Female"),
            ("other", "Other"),
        ],
        string="Gender",
        required=True,
    )

    passenger_id = fields.Many2one("passenger.detail", string="Passenger")
