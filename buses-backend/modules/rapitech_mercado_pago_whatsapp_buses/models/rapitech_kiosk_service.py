# -*- coding: utf-8 -*-
"""Kiosco: envío de enlace Checkout Pro (Mercado Pago) por WhatsApp (Evolution API).

FUTURE: el SPA del tótem no usa este flujo por ahora; el método y la ruta HTTP siguen
disponibles si se reactiva «pagar en el celular» (comentario en Payment.tsx del kiosco).
"""

import re
import uuid

from odoo import _, api, models
from odoo.exceptions import UserError, ValidationError

# Misma validación que en rapitech_mercado_pago (kiosk MP token).
_MP_PAYER_EMAIL_RE = re.compile(r"^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$")


def _validate_mp_payer_email(email):
    s = (email or "").strip()
    if not s or len(s) > 254:
        return False
    if s.lower().endswith(".local"):
        return False
    return bool(_MP_PAYER_EMAIL_RE.match(s))


def _normalize_pe_mobile_digits(raw):
    """Devuelve solo dígitos con prefijo 51 para Evolution (Perú)."""
    digits = re.sub(r"\D", "", raw or "")
    if len(digits) == 9 and digits.startswith("9"):
        return "51" + digits
    if len(digits) == 11 and digits.startswith("51") and digits[2] == "9":
        return digits
    raise ValidationError(_("Indique un celular de Perú (9 dígitos, por ejemplo 987654321)."))


class RapitechKioskService(models.AbstractModel):
    _inherit = "rapitech.kiosk.service"

    @api.model
    def kiosk_whatsapp_send_mercado_checkout_link(
        self,
        mobile_phone,
        transaction_amount,
        payer_email,
        item_title,
        external_reference,
    ):
        """Crea preferencia Checkout Pro y envía el init_point por WhatsApp (texto)."""
        digits = _normalize_pe_mobile_digits(mobile_phone)
        email = (payer_email or "").strip()
        if not _validate_mp_payer_email(email):
            raise ValidationError(_("Indique un correo electrónico válido para el pagador (como en el tótem)."))
        try:
            amount = float(transaction_amount)
        except (TypeError, ValueError):
            raise ValidationError(_("Monto inválido."))
        if amount <= 0:
            raise ValidationError(_("El monto debe ser mayor que cero."))

        wap = (
            self.env["rapitech.whatsapp.configuration"]
            .sudo()
            .search(
                [
                    ("company_id", "=", self.env.company.id),
                    ("active", "=", True),
                ],
                limit=1,
            )
        )
        if not wap:
            raise ValidationError(_("No hay configuración WhatsApp activa para esta compañía."))

        provider = self._kiosk_mercado_pago_provider()
        if not provider:
            raise ValidationError(_("Mercado Pago no está configurado o está deshabilitado."))

        currency_name = (self.env.company.currency_id.name or "PEN").strip().upper()
        ref = (external_reference or "").strip()
        if not ref:
            ref = "KIOSK-WA-%s" % uuid.uuid4().hex[:24]
        elif len(ref) > 180:
            raise ValidationError(_("Referencia externa demasiado larga."))

        title = (item_title or ref)[:255]
        payment_url = provider.mercado_pago_whatsapp_checkout_pro_url(
            amount=amount,
            currency_name=currency_name,
            external_reference=ref,
            item_title=title,
            payer_email=email,
            payer_name="",
        )

        body = (
            _(
                "Pago de pasaje — enlace Mercado Pago (Checkout Pro):\n%s\n\n"
                "Si pediste este enlace en el tótem, podés pagar aquí y luego volver al quiosco."
            )
            % payment_url
        )

        try:
            self.env["rapitech.whatsapp.evolution.api"].sudo().send_text(wap, digits, body)
        except UserError as error:
            raise ValidationError(error.args[0]) from error

        masked = "***%s" % digits[-3:] if len(digits) >= 3 else "***"
        return {
            "success": True,
            "external_reference": ref,
            "phone_masked": masked,
        }
