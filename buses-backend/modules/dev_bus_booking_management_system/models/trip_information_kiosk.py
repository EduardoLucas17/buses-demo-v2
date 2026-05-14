# -*- coding: utf-8 -*-

from odoo import api, fields, models


class RapitechTripInformation(models.Model):
    """Extensión del viaje del módulo base para enlazar reservas temporales del kiosco."""

    _inherit = "trip.information"

    rapitech_kiosk_seat_hold_ids = fields.One2many(
        "rapitech.kiosk.seat.hold",
        "trip_id",
        string="Reservas temporales kiosco",
    )

    @api.depends(
        "trip_booking_line",
        "trip_booking_line.booked",
        "bus_id",
        "bus_id.maximum",
    )
    def _compute_seats(self):
        """El módulo base solo dependía de booked; falta bus_id.maximum → asientos desactualizadas."""
        for rec in self:
            rec.total_seat = rec.bus_id.maximum if rec.bus_id else 0
            rec.booked_seat = len([line for line in rec.trip_booking_line if line.booked])
            rec.remaining_seat = rec.total_seat - rec.booked_seat
            rec.cancel_seat = len([line for line in rec.trip_booking_line if not line.booked])
