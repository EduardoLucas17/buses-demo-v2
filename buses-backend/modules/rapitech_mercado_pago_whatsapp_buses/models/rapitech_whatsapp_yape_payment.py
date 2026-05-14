# -*- coding: utf-8 -*-

from odoo import fields, models


class RapitechWhatsappYapePayment(models.Model):
    _name = "rapitech.whatsapp.yape.payment"
    _description = "Registro de intentos de cobro Yape por WhatsApp"
    _order = "id desc"

    company_id = fields.Many2one(
        comodel_name="res.company",
        string="Compañía",
        required=True,
        ondelete="cascade",
    )
    remote_contact = fields.Char(
        string="Contacto WhatsApp",
        help="Identificador del chat (JID) para trazabilidad.",
    )
    fingerprint = fields.Char(
        string="Huella del intento",
        index=True,
        help="Hash de correo, celular, OTP y monto para evitar cobros duplicados aprobados.",
    )
    external_reference = fields.Char(string="Referencia externa Mercado Pago")
    mercado_pago_payment_identifier = fields.Char(
        string="Identificador de pago Mercado Pago",
    )
    amount = fields.Float(string="Monto")
    currency_name = fields.Char(string="Moneda")
    payment_state = fields.Selection(
        selection=[
            ("approved", "Aprobado"),
            ("pending", "Pendiente"),
            ("rejected", "Rechazado"),
            ("error", "Error"),
            ("requires_manual_review", "Requiere revisión manual"),
            ("refunded", "Devuelto (auto-refund)"),
        ],
        string="Estado",
        required=True,
        help="requires_manual_review: MP aprobó el cobro, bus_sell falló y "
        "el refund automático TAMBIÉN falló — soporte debe intervenir.\n"
        "refunded: MP aprobó, bus_sell falló, el dispatcher disparó un "
        "refund MP exitoso. El cliente está cobrado y devuelto; no hay "
        "pasaje emitido.",
    )
    refund_payment_identifier = fields.Char(
        string="Id de refund MP",
        size=64,
        help="Id del refund devuelto por /v1/payments/{id}/refunds cuando se "
        "dispara auto-refund (payment_state=refunded).",
    )
    error_message = fields.Text(string="Mensaje de error")
    partner_id = fields.Many2one(
        comodel_name="res.partner",
        string="Cliente",
        help="Contacto asociado al correo del pagador.",
    )
    route_id = fields.Many2one(
        comodel_name="route.route",
        string="Ruta",
        help="Ruta de referencia del contexto de búsqueda (ida).",
    )
    trip_id = fields.Many2one(
        comodel_name="trip.information",
        string="Viaje",
        help="Servicio (trip.information) usado para el precio de referencia.",
    )
    account_payment_id = fields.Many2one(
        comodel_name="account.payment",
        string="Pago contable",
        help="Registro en Odoo cuando Mercado Pago devuelve cobro aprobado.",
        ondelete="set null",
    )
    booking_ticket_number = fields.Char(
        string="Código de reserva (ticket)",
        help="Número de ticket generado por la venta en trip.booking.line (mismo flujo que el kiosco).",
    )
