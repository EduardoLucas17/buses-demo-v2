# -*- coding: utf-8 -*-
"""Campos extra para venta kiosco (factura / contacto de pago)."""

from odoo import fields, models


class TripBookingLine(models.Model):
    _inherit = "trip.booking.line"

    kiosk_wants_invoice = fields.Boolean(string="Solicita factura (kiosco)", default=False)
    kiosk_invoice_vat = fields.Char(string="RUC / documento fiscal")
    kiosk_invoice_name = fields.Char(string="Razón social (factura)")
