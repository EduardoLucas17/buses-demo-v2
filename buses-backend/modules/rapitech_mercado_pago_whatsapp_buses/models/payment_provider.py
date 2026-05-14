# -*- coding: utf-8 -*-

import logging
import uuid
from urllib.parse import quote as url_quote

import requests
from odoo import _, models
from odoo.addons.rapitech_mercado_pago import const
from odoo.exceptions import ValidationError
from odoo.tools import float_round

_logger = logging.getLogger(__name__)

PCI_YAPE_TOKEN_URL = "https://api.mercadopago.com/platforms/pci/yape/v1/payment"  # nosec B105 — URL de API, no password


class PaymentProvider(models.Model):
    _inherit = "payment.provider"

    def _mercado_pago_yape_token_from_pci(self, phone_number, otp):
        """Token de un solo uso vía API PCI (documentación Checkout API Yape, Perú)."""
        self.ensure_one()
        if self.code != "rapitech_mercado_pago":
            raise ValidationError(_("El proveedor no es Mercado Pago (Rapitech)."))
        public_key = (self.mercado_pago_public_key or "").strip()
        if not public_key:
            raise ValidationError(_("Configure la Public Key en el proveedor de pago Mercado Pago (Rapitech)."))
        phone = "".join(character for character in str(phone_number) if character.isdigit())
        otp_clean = "".join(character for character in str(otp) if character.isdigit())
        if len(phone) != 9:
            raise ValidationError(_("El celular debe tener 9 dígitos."))
        if len(otp_clean) != 6:
            raise ValidationError(_("El código OTP debe tener 6 dígitos."))
        payload = {
            "phoneNumber": phone,
            "otp": otp_clean,
            "requestId": str(uuid.uuid4()),
        }
        try:
            response = requests.post(
                PCI_YAPE_TOKEN_URL,
                params={"public_key": public_key},
                json=payload,
                headers={"Content-Type": "application/json"},
                timeout=25,
            )
        except requests.exceptions.RequestException as error:
            _logger.exception("Mercado Pago PCI Yape: %s", error)
            raise ValidationError(_("Mercado Pago: no se pudo conectar al generar el token de Yape."))
        try:
            data = response.json()
        except Exception:
            data = {}
        if not response.ok:
            message = data.get("message")
            if message is None and isinstance(data.get("cause"), list) and data.get("cause"):
                first = data["cause"][0]
                if isinstance(first, dict):
                    message = first.get("description") or first.get("code")
            if message is None:
                message = data.get("error") or response.text
            raise ValidationError(_("Mercado Pago (token Yape): %s", str(message)[:500]))
        token = data.get("id")
        if not token:
            raise ValidationError(_("Mercado Pago no devolvió token de Yape."))
        return str(token)

    def mercado_pago_whatsapp_yape_create_payment(
        self,
        transaction_amount,
        currency_name,
        payer_email,
        phone_number,
        otp,
        external_reference,
        description,
    ):
        """Crea el pago Yape en Mercado Pago usando token PCI + Access Token (servidor)."""
        self.ensure_one()
        if self.code != "rapitech_mercado_pago":
            raise ValidationError(_("El proveedor no es Mercado Pago (Rapitech)."))
        token = self._mercado_pago_yape_token_from_pci(phone_number, otp)
        currency_name = (currency_name or const.MONEDA_FALLBACK).strip().upper()
        if currency_name not in const.SUPPORTED_CURRENCIES:
            raise ValidationError(_("Moneda no soportada para Mercado Pago Rapitech: %s", currency_name))
        currency = self.env["res.currency"].sudo().search([("name", "=", currency_name)], limit=1)
        if not currency:
            raise ValidationError(_("Moneda %s no encontrada en Odoo.", currency_name))
        decimals = const.CURRENCY_DECIMALS.get(currency_name)
        amount = float_round(
            float(transaction_amount),
            decimals if decimals is not None else 2,
            rounding_method="DOWN",
        )
        if amount <= 0:
            raise ValidationError(_("El monto debe ser mayor que cero."))
        email = (payer_email or "").strip()
        if not email:
            raise ValidationError(_("Falta el correo del pagador."))
        reference = (external_reference or "").strip()
        if not reference or len(reference) > 255:
            raise ValidationError(_("Referencia externa inválida."))
        from odoo.addons.rapitech_mercado_pago.controllers.mercado_pago import MercadoPagoController

        base = self._get_mercado_pago_public_base_url().rstrip("/")
        notification_url = "%s/%s/%s" % (
            base,
            MercadoPagoController._webhook_url.strip("/"),
            url_quote(reference, safe=""),
        )
        payload = {
            "token": token,
            "transaction_amount": float(amount),
            "description": (description or reference)[:255],
            "installments": 1,
            "payment_method_id": "yape",
            "payer": {"email": email[:256]},
            "external_reference": reference[:255],
            "notification_url": notification_url,
        }
        extra_headers = {"X-Idempotency-Key": str(uuid.uuid4())}
        return self._mercado_pago_make_request(
            "/v1/payments",
            payload=payload,
            method="POST",
            extra_headers=extra_headers,
        )

    def mercado_pago_whatsapp_yape_refund(self, payment_id, amount=None):
        """Emite un refund sobre un pago Yape ya aprobado.

        Si `bus_sell` falla **después** de que Mercado Pago aprobó, el
        cliente pagó y no recibió pasaje. El dispatcher intenta el
        refund automático y solo escala a revisión manual si el refund
        también falla.

        Args:
          - payment_id: id numérico del pago MP (devuelto en
            create_payment).
          - amount: monto parcial opcional; si es None, MP refunde
            total el pago.

        Devuelve el JSON de MP (incluye `id` del refund y `status`).

        API: POST /v1/payments/{id}/refunds (se requiere
        `X-Idempotency-Key`).
        """
        self.ensure_one()
        if self.code != "rapitech_mercado_pago":
            raise ValidationError(_("El proveedor no es Mercado Pago (Rapitech)."))
        pid = str(payment_id or "").strip()
        if not pid:
            raise ValidationError(_("Falta el id del pago a refundir."))
        payload = {}
        if amount is not None:
            payload["amount"] = float_round(float(amount), 2, rounding_method="DOWN")
        extra_headers = {"X-Idempotency-Key": str(uuid.uuid4())}
        return self._mercado_pago_make_request(
            "/v1/payments/%s/refunds" % pid,
            payload=payload or None,
            method="POST",
            extra_headers=extra_headers,
        )
