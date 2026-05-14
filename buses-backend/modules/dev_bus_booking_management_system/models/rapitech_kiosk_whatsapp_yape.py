# -*- coding: utf-8 -*-

import logging
import re

from odoo import _, api, fields, models
from odoo.exceptions import ValidationError

_logger = logging.getLogger(__name__)


class RapitechKioskService(models.AbstractModel):
    _inherit = "rapitech.kiosk.service"

    @api.model
    def whatsapp_yape_register_collected_payment(
        self,
        amount,
        route_id,
        mercado_pago_payment_identifier,
        booking_reference,
        payer_email,
        trip_id=None,
    ):
        """Registra en Odoo el cobro Yape aprobado (WhatsApp), alineado a ``_create_kiosk_payment`` del kiosco.

        Crea ``account.payment`` con ruta y cliente (correo); el memo incluye referencia de reserva / MP.
        Si ya se llamó a ``bus_sell`` desde WhatsApp, usar ``booking_reference`` = número de ticket.
        """
        if amount is None or float(amount) <= 0:
            return self.env["account.payment"]
        route = self.env["route.route"].sudo().browse(int(route_id)) if route_id else self.env["route.route"]
        if route_id and not route.exists():
            _logger.warning(
                "whatsapp_yape_register_collected_payment: ruta %s no existe; se omite route_id",
                route_id,
            )
            route = self.env["route.route"]
        trip = self.env["trip.information"].sudo().browse(int(trip_id)) if trip_id else self.env["trip.information"]
        if trip_id and not trip.exists():
            _logger.warning(
                "whatsapp_yape_register_collected_payment: viaje %s no existe; se omite trip_id",
                trip_id,
            )
            trip = self.env["trip.information"]
        journal = self.env["account.journal"].sudo().search([("type", "=", "bank")], limit=1)
        if not journal:
            _logger.warning("No hay diario de banco; no se registró pago contable Yape WhatsApp.")
            return self.env["account.payment"]
        method_line = journal.inbound_payment_method_line_ids[:1]
        if not method_line:
            _logger.warning("El diario de banco no tiene línea de método de pago entrante (Yape WhatsApp).")
            return self.env["account.payment"]
        email = (payer_email or "").strip()
        partner = self.env["res.partner"].sudo()
        if email:
            partner = partner.search([("email", "=", email)], limit=1)
        if not partner and email:
            local = email.split("@")[0].replace(".", " ").strip() or "WhatsApp"
            partner = (
                self.env["res.partner"]
                .sudo()
                .create(
                    {
                        "name": local[:128],
                        "email": email,
                        "company_type": "person",
                    }
                )
            )
        if not partner:
            partner = self.env.company.partner_id
        ref = (booking_reference or "")[:200]
        memo = "Mercado Pago Yape (WhatsApp) — MP #%s — %s" % (
            mercado_pago_payment_identifier or "-",
            ref,
        )
        if trip and trip.exists():
            memo = "%s | Viaje #%s" % (memo, trip.id)
        payment = (
            self.env["account.payment"]
            .sudo()
            .create(
                {
                    "payment_type": "inbound",
                    "partner_type": "customer",
                    "partner_id": partner.id,
                    "passenger": ref,
                    "amount": float(amount),
                    "currency_id": self.env.company.currency_id.id,
                    "payment_method_line_id": method_line.id,
                    "journal_id": journal.id,
                    "date": fields.Date.context_today(self),
                    "memo": memo[:400],
                    "route_id": route.id if route else False,
                }
            )
        )
        payment.action_post()
        return payment

    @api.model
    def whatsapp_parse_seat_list(self, conversation_text):
        """Asientos: línea ``ASIENTOS:…`` o frases ``46 y 47`` / ``46 y 47 y 48`` (mismo criterio que el kiosco).

        Fallback adicional: si el thread no contiene asientos parseables y
        el contexto trae `rapitech_wa_remote_jid`, intenta leerlos del slot
        `seats` del estado persistente del contacto. Esto cubre el flujo
        nuevo donde el bot envía el plano y el cliente responde "5 y 7" —
        el extractor regex ya guardó [5,7] en el state, pero el thread del
        kiosco no usa formato `ASIENTOS:`.
        """
        text = conversation_text or ""
        block = re.search(
            r"(?:^|\n)\s*ASIENTOS\s*:\s*([^\n]+)",
            text,
            re.IGNORECASE | re.MULTILINE,
        )
        parts = []
        if block:
            raw = block.group(1)
            for chunk in raw.replace(" y ", ",").replace(" Y ", ",").split(","):
                chunk = chunk.strip()
                if chunk:
                    parts.append(chunk)
        if not parts:
            chain = re.search(
                r"\b((?:[0-9]{1,3}[A-Za-z]?\s*(?:y|Y)\s*)+[0-9]{1,3}[A-Za-z]?)\b",
                text,
                re.IGNORECASE,
            )
            if chain:
                for chunk in re.split(r"\s+(?:y|Y)\s+", chain.group(1).strip()):
                    chunk = chunk.strip()
                    if chunk:
                        parts.append(chunk)
        if not parts:
            remote_jid = self.env.context.get("rapitech_wa_remote_jid")
            if remote_jid and "rapitech.whatsapp.conversation.state" in self.env:
                State = self.env["rapitech.whatsapp.conversation.state"].sudo()
                state = State.search(
                    [
                        ("company_id", "=", self.env.company.id),
                        ("remote_jid", "=", remote_jid),
                    ],
                    limit=1,
                )
                if state:
                    state_seats = (state._read_slots() or {}).get("seats") or []
                    parts = [str(s) for s in state_seats if str(s).strip()]
        return parts

    @api.model
    def whatsapp_hold_total_amount(self, hold):
        """Total tarifa del hold (suma por asiento en el viaje)."""
        hold.ensure_one()
        trip = hold.trip_id
        total = 0.0
        for line in hold.seat_line_ids:
            total += self._price_for_seat_on_trip(trip, line.seat_id)
        return round(total, 2)

    @api.model
    def whatsapp_get_or_create_hold_for_payment(
        self,
        remote_jid,
        trip_id,
        seat_names,
        ttl_minutes=15,
    ):
        """Reserva temporal bloqueando asientos (misma lógica que ``bus_hold_create`` / kiosco)."""
        if not remote_jid or not trip_id or not seat_names:
            raise ValidationError(_("Faltan chat, viaje o lista de asientos para la reserva temporal."))
        Hold = self.env["rapitech.kiosk.seat.hold"].sudo()
        now = fields.Datetime.now()
        trip = self.env["trip.information"].sudo().browse(int(trip_id))
        if not trip.exists():
            raise ValidationError(_("El servicio (viaje) indicado no existe."))
        Hold.search(
            [
                ("whatsapp_remote_jid", "=", remote_jid),
                ("trip_id", "!=", int(trip_id)),
            ]
        ).unlink()
        seat_set = set(str(s).strip() for s in seat_names)
        active = Hold.search(
            [
                ("whatsapp_remote_jid", "=", remote_jid),
                ("trip_id", "=", int(trip_id)),
                ("expiration", ">", now),
            ]
        )
        for hold in active:
            names = set(hold.seat_line_ids.mapped("seat_id.name"))
            if names == seat_set:
                return hold.id, self.whatsapp_hold_total_amount(hold)
        active.unlink()
        result = self.bus_hold_create(
            int(trip_id),
            list(seat_names),
            ttl_minutes=ttl_minutes,
            whatsapp_remote_jid=remote_jid,
        )
        return int(result["hold_id"]), float(result["total_amount"])

    @api.model
    def whatsapp_build_passenger_payloads(
        self,
        conversation_text,
        seat_count,
        payer_email=None,
        payer_phone=None,
    ):

        text = conversation_text or ""
        dnids = re.findall(r"\b\d{8}\b", text)
        if len(dnids) < seat_count:
            raise ValidationError(
                _("Se requieren %s DNI de 8 dígitos en el chat (uno por cada asiento reservado).") % seat_count
            )
        email = (payer_email or "").strip()
        phone = (payer_phone or "").strip()
        passengers = []
        for index in range(seat_count):
            dni = dnids[index]
            partner = self._lookup_partner_dni_odoo(dni)
            lookup = None
            if not partner:
                lookup = self.bus_passenger_lookup("DNI", dni)
                if lookup.get("found"):
                    partner = self._lookup_partner_dni_odoo(dni)
            if partner:
                nombre, apellido = self._split_name_nombre_apellido(partner.name or "")
                passengers.append(
                    {
                        "document_type": "DNI",
                        "document_number": dni,
                        "first_name": nombre or (partner.name or "")[:64],
                        "paternal_surname": apellido or "-",
                        "maternal_surname": "",
                        "email": email or (partner.email or "")[:256],
                        "mobile": phone or (partner.phone or partner.mobile or "")[:32],
                    }
                )
                continue
            if lookup and lookup.get("found"):
                n = (lookup.get("nombre") or "").strip()
                a = (lookup.get("apellido") or "").strip()
                passengers.append(
                    {
                        "document_type": "DNI",
                        "document_number": dni,
                        "first_name": (n or "Pasajero")[:64],
                        "paternal_surname": (a or "-")[:64],
                        "maternal_surname": "",
                        "email": email,
                        "mobile": phone,
                    }
                )
                continue
            passengers.append(
                {
                    "document_type": "DNI",
                    "document_number": dni,
                    "first_name": "Pasajero",
                    "paternal_surname": "DNI %s" % dni,
                    "maternal_surname": "",
                    "email": email,
                    "mobile": phone,
                }
            )
        return passengers
