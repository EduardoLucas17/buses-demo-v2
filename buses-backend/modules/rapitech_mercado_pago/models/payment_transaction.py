# -*- coding: utf-8 -*-
"""
Transacción de pago: preferencia Checkout Pro de Mercado Pago.

Construye el payload para `POST /checkout/preferences`, redirige al
cliente al `init_point` de MP y procesa el retorno via
`_handle_notification_data`.
"""

import logging
from urllib.parse import parse_qs, urlparse
from urllib.parse import quote as url_quote

from odoo import _, fields, models
from odoo.addons.rapitech_mercado_pago import const
from odoo.addons.rapitech_mercado_pago.controllers.mercado_pago import MercadoPagoController
from odoo.exceptions import ValidationError
from odoo.tools import float_round
from werkzeug import urls

_logger = logging.getLogger(__name__)


class PaymentTransaction(models.Model):
    _inherit = "payment.transaction"

    def _get_specific_rendering_values(self, processing_values):
        res = super()._get_specific_rendering_values(processing_values)
        if self.provider_code != "rapitech_mercado_pago":
            return res

        # Página propia con Bricks + Yape; el GET va a /payment/mercado_pago/checkout.
        # reference va en url_params (hidden inputs), no en la query del action: con method="get"
        # el navegador suele reemplazar la query del action si url_params está vacío y se pierde reference.
        if self.provider_id.mercado_pago_use_bricks_checkout:
            base = self.provider_id._get_mercado_pago_public_base_url().rstrip("/")
            checkout_url = f"{base}/payment/mercado_pago/checkout"
            is_test = self.provider_id.state == "test"
            res.update(
                {
                    "api_url": checkout_url,
                    "url_params": {"reference": self.reference},
                    "is_test": is_test,
                    "tx_reference": self.reference,
                }
            )
            return res

        payload = self._mercado_pago_prepare_preference_payload()
        _logger.info(
            "Mercado Pago: enviando /checkout/preferences ref=%s amount=%s",
            self.reference,
            payload.get("items", [{}])[0].get("unit_price"),
        )
        response = self.provider_id._mercado_pago_make_request("/checkout/preferences", payload=payload)
        # init_point primero; en sandbox MP devuelve sandbox_init_point.
        api_url = response.get("init_point") or response.get("sandbox_init_point") or ""
        parsed = urlparse(api_url)
        url_params = {k: (v[0] if v else "") for k, v in parse_qs(parsed.query).items()}
        is_test = self.provider_id.state == "test" or bool(response.get("sandbox_init_point"))
        res.update(
            {
                "api_url": api_url,
                "url_params": url_params,
                "is_test": is_test,
                "tx_reference": self.reference,
            }
        )
        return res

    def _mercado_pago_get_amount_and_currency(self):
        """Devuelve el monto y la moneda final: moneda del pricelist, o conversión a la moneda de la compañía, o MONEDA_FALLBACK."""
        self.ensure_one()
        currency = self.currency_id
        amount = self.amount
        if currency.name in const.MONEDAS_PRINCIPALES:
            return amount, currency
        fecha = self.create_date or fields.Datetime.now()
        company_currency = self.company_id.currency_id
        if company_currency.name in const.MONEDAS_PRINCIPALES:
            return currency._convert(amount, company_currency, self.company_id, fecha), company_currency
        fallback_currency = self.env.ref("base.%s" % const.MONEDA_FALLBACK, raise_if_not_found=False)
        if fallback_currency:
            return currency._convert(amount, fallback_currency, self.company_id, fecha), fallback_currency
        return amount, currency

    def _mercado_pago_prepare_preference_payload(self):
        """
        Payload para `POST /checkout/preferences` de Mercado Pago.
        Doc MP: https://www.mercadopago.com.pe/developers/es/reference/online-payments/checkout-pro/preferences/create-preference/post
        """
        base = self.provider_id._get_mercado_pago_public_base_url()
        return_url = urls.url_join(base, MercadoPagoController._return_url.lstrip("/"))
        ref_safe = url_quote(self.reference)
        webhook_url = "%s/%s/%s" % (
            base.rstrip("/"),
            MercadoPagoController._webhook_url.strip("/"),
            ref_safe,
        )

        unit_price, currency = self._mercado_pago_get_amount_and_currency()
        decimals = const.CURRENCY_DECIMALS.get(currency.name)
        unit_price = float_round(
            unit_price,
            decimals if decimals is not None else 2,
            rounding_method="DOWN",
        )

        # Total único en un ítem (sin desglose por línea).
        return {
            "back_urls": {
                "success": "%s?outcome=success&reference=%s" % (return_url, ref_safe),
                "pending": "%s?outcome=pending&reference=%s" % (return_url, ref_safe),
                "failure": "%s?outcome=failure&reference=%s" % (return_url, ref_safe),
            },
            "auto_return": "all",
            "external_reference": self.reference,
            "items": [
                {
                    "title": self.reference,
                    "quantity": 1,
                    "currency_id": currency.name,
                    "unit_price": float(unit_price),
                }
            ],
            "notification_url": webhook_url,
            "payer": {
                "name": self.partner_name or "",
                "email": self.partner_email or "",
            },
            "payment_methods": {
                "installments": 1,
                "excluded_payment_methods": [],
                "excluded_payment_types": [],
            },
        }

    def _mercado_pago_confirm_sale_orders_if_needed(self):
        """Tras pago aprobado: confirmar los pedidos en borrador asociados a la transacción."""
        self.ensure_one()
        orders = getattr(self, "sale_order_ids", None)
        if not orders:
            ref = self.reference or ""
            order_name = ref.rsplit("-", 1)[0] if ref and "-" in ref else ref
            if order_name and "sale.order" in self.env:
                orders = self.env["sale.order"].sudo().search([("name", "=", order_name)])
        if not orders:
            _logger.warning("Mercado Pago: tx %s sin pedido vinculado", self.reference)
            return
        for order in orders:
            if order.state in ("draft", "sent"):
                try:
                    order.action_confirm()
                except Exception as e:
                    _logger.warning("Mercado Pago: confirmar orden %s | %s", order.name, e)

    def _get_tx_from_notification_data(self, provider_code, notification_data):
        tx = super()._get_tx_from_notification_data(provider_code, notification_data)
        if provider_code != "rapitech_mercado_pago" or len(tx) == 1:
            return tx

        reference = notification_data.get("external_reference")
        if not reference:
            raise ValidationError(_("Mercado Pago: falta external_reference en la notificación."))

        tx = self.search(
            [
                ("reference", "=", reference),
                ("provider_code", "=", "rapitech_mercado_pago"),
            ],
            limit=1,
        )
        if not tx:
            raise ValidationError(_("Mercado Pago: no se encontró transacción con referencia %s.", reference))
        return tx

    def _process_notification_data(self, notification_data):
        super()._process_notification_data(notification_data)
        if self.provider_code != "rapitech_mercado_pago":
            return

        payment_id = notification_data.get("payment_id")
        if not payment_id:
            raise ValidationError(_("Mercado Pago: falta payment_id en la notificación."))

        self.provider_reference = payment_id

        verified = self.provider_id._mercado_pago_make_request(f"/v1/payments/{payment_id}", method="GET")
        status = verified.get("status")
        if not status:
            raise ValidationError(_("Mercado Pago: respuesta sin status."))

        if status in const.TRANSACTION_STATUS_MAPPING["pending"]:
            self._set_pending()
        elif status in const.TRANSACTION_STATUS_MAPPING["done"]:
            self._set_done()
            self._mercado_pago_confirm_sale_orders_if_needed()
        elif status in const.TRANSACTION_STATUS_MAPPING["canceled"]:
            self._set_canceled()
        elif status in const.TRANSACTION_STATUS_MAPPING["error"]:
            detail = verified.get("status_detail") or "cc_rejected_other_reason"
            msg = const.ERROR_MESSAGE_MAPPING.get(detail, const.ERROR_MESSAGE_MAPPING["cc_rejected_other_reason"])
            self._set_error("Mercado Pago: " + msg)
        else:
            self._set_error(_("Mercado Pago: estado no soportado: %s", status))
