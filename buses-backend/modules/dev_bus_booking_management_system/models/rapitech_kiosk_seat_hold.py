# -*- coding: utf-8 -*-

from odoo import fields, models


class RapitechKioskSeatHold(models.Model):
    _name = "rapitech.kiosk.seat.hold"
    _description = "Reserva temporal de asientos para el kiosco"
    _order = "expiration asc"

    trip_id = fields.Many2one(
        "trip.information",
        string="Viaje",
        required=True,
        ondelete="cascade",
        index=True,
    )
    expiration = fields.Datetime(string="Caducidad", required=True, index=True)
    company_id = fields.Many2one(
        "res.company",
        string="Compañía",
        required=True,
        default=lambda self: self.env.company,
    )
    whatsapp_remote_jid = fields.Char(
        string="Chat WhatsApp",
        index=True,
        help="Si la reserva temporal viene del canal WhatsApp, identificador del contacto (JID).",
    )
    seat_line_ids = fields.One2many(
        "rapitech.kiosk.seat.hold.line",
        "hold_id",
        string="Asientos",
    )

    def unlink_expired(self):
        """Elimina holds cuya caducidad ya pasó."""
        now = fields.Datetime.now()
        expired = self.search([("expiration", "<", now)])
        expired.unlink()
        return True


class RapitechKioskSeatHoldLine(models.Model):
    _name = "rapitech.kiosk.seat.hold.line"
    _description = "Línea de asiento en reserva temporal (kiosco)"

    hold_id = fields.Many2one(
        "rapitech.kiosk.seat.hold",
        string="Reserva",
        required=True,
        ondelete="cascade",
    )
    seat_id = fields.Many2one(
        "bus.seat.layout",
        string="Asiento",
        required=True,
        ondelete="cascade",
    )

    _sql_constraints = [
        (
            "rapitech_kiosk_hold_seat_unique",
            "unique(hold_id, seat_id)",
            "El mismo asiento no puede repetirse en una reserva.",
        ),
    ]
