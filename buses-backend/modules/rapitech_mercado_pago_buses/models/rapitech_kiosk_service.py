# -*- coding: utf-8 -*-

import re
import uuid

from odoo import _, api, models
from odoo.addons.rapitech_mercado_pago import const
from odoo.exceptions import ValidationError

# Mercado Pago rechaza dominios ficticios (.local) y formatos inválidos.
_MP_PAYER_EMAIL_RE = re.compile(r"^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$")


def _validate_mp_payer_email(email):
    s = (email or "").strip()
    if not s or len(s) > 254:
        return False
    if s.lower().endswith(".local"):
        return False
    return bool(_MP_PAYER_EMAIL_RE.match(s))


class RapitechKioskService(models.AbstractModel):
    _inherit = "rapitech.kiosk.service"

    @api.model
    def _kiosk_mercado_pago_provider(self):
        return (
            self.env["payment.provider"]
            .sudo()
            .search(
                [("code", "=", "rapitech_mercado_pago"), ("state", "!=", "disabled")],
                limit=1,
            )
        )

    @api.model
    def kiosk_mercado_pago_public_config(self):
        """Solo clave pública y bandera de pruebas — nunca el access token."""
        provider = self._kiosk_mercado_pago_provider()
        if not provider:
            raise ValidationError(_("Mercado Pago no está configurado o está deshabilitado."))
        public_key = (provider.mercado_pago_public_key or "").strip()
        if not public_key:
            raise ValidationError(_("Configure la Public Key en el proveedor de pago Mercado Pago (Rapitech)."))
        return {
            "public_key": public_key,
            "test_mode": provider.state == "test",
            "use_bricks_checkout": bool(provider.mercado_pago_use_bricks_checkout),
        }

    @api.model
    def kiosk_mercado_pago_process_payment(
        self,
        token,
        payment_method_id,
        transaction_amount,
        payer_email,
        description=None,
        idempotency_key=None,
        external_reference=None,
    ):
        """
        Crea el cobro en Mercado Pago con el token generado en el cliente (Brick / Yape SDK).
        El access_token solo se usa aquí en el servidor.
        """
        if not token or not payment_method_id:
            raise ValidationError(_("Faltan token o payment_method_id."))
        provider = self._kiosk_mercado_pago_provider()
        if not provider:
            raise ValidationError(_("Mercado Pago no está configurado o está deshabilitado."))
        try:
            amount = float(transaction_amount)
        except (TypeError, ValueError):
            raise ValidationError(_("Monto inválido."))
        if amount <= 0:
            raise ValidationError(_("El monto debe ser mayor que cero."))

        idem = idempotency_key or str(uuid.uuid4())
        email = (payer_email or "").strip()
        if not _validate_mp_payer_email(email):
            raise ValidationError(
                _(
                    "Indique un correo electrónico válido para el pagador. "
                    "Mercado Pago no acepta direcciones ficticias (p. ej. terminadas en .local)."
                )
            )
        ext_ref = (external_reference or "").strip() or f"KIOSK-{uuid.uuid4().hex}"
        # external_reference como en process_brick / pay_yape (reconciliación en MP).
        # No notification_url aquí: no hay payment.transaction Odoo con ref KIOSK-… y el webhook fallaría.
        body = {
            "token": token,
            "transaction_amount": amount,
            "installments": 1,
            "payment_method_id": payment_method_id,
            "payer": {"email": email},
            "description": (description or _("Pago kiosco buses"))[:255],
            "external_reference": ext_ref[:255],
        }
        extra = {"X-Idempotency-Key": idem}
        result = provider._mercado_pago_make_request(
            "/v1/payments",
            payload=body,
            method="POST",
            extra_headers=extra,
        )
        status = result.get("status") or ""
        approved = status in const.TRANSACTION_STATUS_MAPPING["done"]
        pending = status in const.TRANSACTION_STATUS_MAPPING["pending"]
        return {
            "approved": approved,
            "pending": pending,
            "status": status,
            "status_detail": result.get("status_detail"),
            "payment_id": result.get("id"),
        }
