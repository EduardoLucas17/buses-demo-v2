# -*- coding: utf-8 -*-

import logging
from urllib.parse import quote as url_quote

import requests
from odoo import _, fields, models
from odoo.addons.rapitech_mercado_pago import const
from odoo.addons.rapitech_mercado_pago.controllers.mercado_pago import MercadoPagoController
from odoo.exceptions import ValidationError
from odoo.tools import float_round
from werkzeug import urls

_logger = logging.getLogger(__name__)


class PaymentProvider(models.Model):
    _inherit = "payment.provider"

    code = fields.Selection(
        selection_add=[("rapitech_mercado_pago", "Mercado Pago (Rapitech)")],
        ondelete={"rapitech_mercado_pago": "set default"},
    )
    mercado_pago_access_token = fields.Char(
        string="Access Token",
        help="Token de acceso a la API de Mercado Pago.",
        groups="base.group_system",
    )
    mercado_pago_public_key = fields.Char(
        string="Public Key",
        help="Clave pública (Payment Brick / SDK en el kiosco; no es secreta).",
        groups="base.group_system",
    )
    mercado_pago_base_url = fields.Char(
        string="URL pública (callbacks)",
        help="URL base pública para return y webhook (p. ej. https://tu-dominio.com o ngrok). Si está vacío, se usa la URL base del sitio.",
        groups="base.group_system",
    )
    mercado_pago_use_bricks_checkout = fields.Boolean(
        string="Checkout en el sitio (Bricks + Yape)",
        help="Si está activo, el cliente paga en una página propia con Payment Brick y formulario Yape (API). "
        "Si está desactivado, se usa Checkout Pro (redirección a Mercado Pago).",
        groups="base.group_system",
    )

    def _get_mercado_pago_public_base_url(self):
        """Devuelve mercado_pago_base_url o, si vacío, la URL base pública del sitio (sin barra final)."""
        self.ensure_one()
        return (self.mercado_pago_base_url or "").strip().rstrip("/") or self.get_base_url().rstrip("/")

    def _get_mercado_pago_access_token(self):
        self.ensure_one()
        if self.code == "rapitech_mercado_pago" and self.mercado_pago_access_token:
            return self.mercado_pago_access_token.strip()
        return ""

    def _get_supported_currencies(self):
        supported = super()._get_supported_currencies()
        if self.code == "rapitech_mercado_pago":
            supported = supported.filtered(lambda c: c.name in const.SUPPORTED_CURRENCIES)
        return supported

    def _get_default_payment_method_codes(self):
        default_codes = super()._get_default_payment_method_codes()
        if self.code != "rapitech_mercado_pago":
            return default_codes
        return const.DEFAULT_PAYMENT_METHOD_CODES

    def _mercado_pago_make_request(self, endpoint, payload=None, method="POST", extra_headers=None):
        self.ensure_one()
        access_token = self._get_mercado_pago_access_token()
        if not access_token:
            raise ValidationError(
                _(
                    "Mercado Pago: Access Token no configurado. "
                    "Configúrelo en el proveedor de pago (Ajustes → Pagos → Mercado Pago Rapitech)."
                )
            )
        base = "https://api.mercadopago.com"
        url = urls.url_join(base, endpoint) if not endpoint.startswith("http") else endpoint
        headers = {
            "Authorization": f"Bearer {access_token}",
            "Content-Type": "application/json",
        }
        if extra_headers:
            headers.update(extra_headers)
        try:
            if method == "GET":
                resp = requests.get(url, params=payload, headers=headers, timeout=15)
            else:
                resp = requests.post(url, json=payload, headers=headers, timeout=15)
            if not resp.ok:
                _logger.warning("Mercado Pago API error: %s %s", resp.status_code, resp.text)
                try:
                    data = resp.json()
                    msg = data.get("message", resp.text)
                except Exception:
                    msg = resp.text
                raise ValidationError(_("Mercado Pago: %s", msg))
            return resp.json()
        except requests.exceptions.RequestException:
            raise ValidationError(_("Mercado Pago: no se pudo conectar con la API."))

    def mercado_pago_whatsapp_checkout_pro_url(
        self,
        amount,
        currency_name,
        external_reference,
        item_title,
        payer_email="",
        payer_name="",
    ):
        """Crea una preferencia Checkout Pro y devuelve init_point (enlace de pago con tarjeta u otros medios MP).

        Uso desde WhatsApp u otros canales sin payment.transaction previo. La referencia debe ser única.
        """
        self.ensure_one()
        if self.code != "rapitech_mercado_pago":
            raise ValidationError(_("El proveedor no es Mercado Pago (Rapitech)."))
        try:
            unit_price = float(amount)
        except (TypeError, ValueError):
            raise ValidationError(_("Monto inválido."))
        if unit_price <= 0:
            raise ValidationError(_("El monto debe ser mayor que cero."))
        currency_name = (currency_name or const.MONEDA_FALLBACK).strip().upper()
        if currency_name not in const.SUPPORTED_CURRENCIES:
            raise ValidationError(_("Moneda no soportada para Mercado Pago Rapitech: %s", currency_name))
        currency = self.env["res.currency"].sudo().search([("name", "=", currency_name)], limit=1)
        if not currency:
            raise ValidationError(_("Moneda %s no encontrada en Odoo.", currency_name))
        decimals = const.CURRENCY_DECIMALS.get(currency_name)
        unit_price = float_round(
            unit_price,
            decimals if decimals is not None else 2,
            rounding_method="DOWN",
        )
        ref = (external_reference or "").strip()
        if not ref or len(ref) > 200:
            raise ValidationError(_("Referencia externa inválida o demasiado larga."))
        base = self._get_mercado_pago_public_base_url()
        return_url = urls.url_join(base, MercadoPagoController._return_url.lstrip("/"))
        ref_safe = url_quote(ref)
        webhook_url = "%s/%s/%s" % (
            base.rstrip("/"),
            MercadoPagoController._webhook_url.strip("/"),
            ref_safe,
        )
        email = (payer_email or "").strip()
        if not email or len(email) > 200:
            email = "notificaciones@mercadopago.com"
        name = (payer_name or "").strip()[:256]
        payload = {
            "back_urls": {
                "success": "%s?outcome=success&reference=%s" % (return_url, ref_safe),
                "pending": "%s?outcome=pending&reference=%s" % (return_url, ref_safe),
                "failure": "%s?outcome=failure&reference=%s" % (return_url, ref_safe),
            },
            "auto_return": "all",
            "external_reference": ref,
            "items": [
                {
                    "title": (item_title or ref)[:255],
                    "quantity": 1,
                    "currency_id": currency_name,
                    "unit_price": float(unit_price),
                }
            ],
            "notification_url": webhook_url,
            "payer": {
                "name": name,
                "email": email[:256],
            },
            "payment_methods": {
                "installments": 1,
                "excluded_payment_methods": [],
                "excluded_payment_types": [],
            },
        }
        response = self._mercado_pago_make_request("/checkout/preferences", payload=payload)
        api_url = response.get("init_point") or response.get("sandbox_init_point") or ""
        if not api_url:
            raise ValidationError(_("Mercado Pago no devolvió enlace de pago (init_point)."))
        return api_url
