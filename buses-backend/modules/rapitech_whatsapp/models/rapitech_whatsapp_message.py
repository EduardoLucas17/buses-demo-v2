# -*- coding: utf-8 -*-
from odoo import fields, models


class RapitechWhatsappMessage(models.Model):
    _name = "rapitech.whatsapp.message"
    _description = "Mensaje WhatsApp"
    _order = "create_date desc"

    company_id = fields.Many2one(
        "res.company",
        string="Compañía",
        required=True,
        default=lambda self: self.env.company,
        index=True,
    )
    direction = fields.Selection(
        [
            ("incoming", "Entrante"),
            ("outgoing", "Saliente"),
        ],
        string="Dirección",
        required=True,
        index=True,
    )
    remote_contact = fields.Char(string="Contacto", required=True, index=True)
    remote_message_id = fields.Char(
        string="ID mensaje remoto",
        index=True,
        help="Identificador enviado por Evolution/WhatsApp para correlación externa.",
    )
    message_type = fields.Selection(
        [
            ("text", "Texto"),
            ("audio", "Audio"),
            ("image", "Imagen"),
            ("document", "Documento"),
            ("video", "Video"),
            ("sticker", "Sticker"),
            ("unknown", "Desconocido"),
        ],
        string="Tipo de mensaje",
        default="text",
        required=True,
        index=True,
    )
    body = fields.Text(
        string="Texto procesado",
        help="Texto recibido o transcrito por un módulo heredado.",
    )
    response_text = fields.Text(string="Respuesta enviada")
    attachment_id = fields.Many2one(
        "ir.attachment",
        string="Adjunto",
        ondelete="set null",
    )
    media_mimetype = fields.Char(string="MIME del adjunto")
    media_filename = fields.Char(string="Nombre del adjunto")
    media_url = fields.Char(string="URL del adjunto")
    media_transcription_state = fields.Selection(
        [
            ("not_applicable", "No aplica"),
            ("pending", "Pendiente"),
            ("done", "Transcrito"),
            ("error", "Error"),
        ],
        string="Estado de transcripción",
        default="not_applicable",
        index=True,
    )
    state = fields.Selection(
        [
            ("received", "Recibido"),
            ("answered", "Respondido"),
            ("skipped", "Omitido"),
            ("error", "Error"),
        ],
        string="Estado",
        default="received",
        index=True,
    )
    error_detail = fields.Text(string="Detalle de error")
    trace_id = fields.Char(
        string="ID de traza",
        index=True,
    )
    delivered_at = fields.Datetime(
        string="Entregado al cliente",
        help=(
            "Cuándo WhatsApp marcó el mensaje saliente como entregado al "
            "celular del cliente (DELIVERED ack). Vacío = pendiente o "
            "evento MESSAGES_UPDATE no llegó."
        ),
    )
    read_at = fields.Datetime(
        string="Leído por el cliente",
        help=(
            "Cuándo el cliente abrió el mensaje (READ ack, doble tilde "
            "azul). Solo se setea si el cliente tiene activadas las "
            "confirmaciones de lectura en WhatsApp."
        ),
    )
