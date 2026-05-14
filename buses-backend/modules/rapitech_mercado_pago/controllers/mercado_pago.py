# -*- coding: utf-8 -*-
import json
import logging
import uuid
from urllib.parse import quote as url_quote

import requests as http_requests
from odoo import http
from odoo.exceptions import ValidationError
from odoo.http import request

_logger = logging.getLogger(__name__)


class MercadoPagoController(http.Controller):
    _checkout_url = "/payment/mercado_pago/checkout"
    _return_url = "/payment/mercado_pago/return"
    _webhook_url = "/payment/mercado_pago/webhook"

    def _mp_json_rpc_params(self):
        data = request.get_json_data() or {}
        return data.get("params") or data

    def _mercado_pago_notification_url(self, provider, reference):
        base = provider._get_mercado_pago_public_base_url().rstrip("/")
        safe_ref = url_quote(reference, safe="")
        return f"{base}{self._webhook_url}/{safe_ref}"

    @http.route(
        [_checkout_url, f"/odoo{_checkout_url}"],
        type="http",
        methods=["GET"],
        auth="public",
    )
    def mercado_pago_checkout(self, reference=None, **kwargs):
        """Página con Payment Brick + Yape para procesar el pago."""
        if not reference:
            return request.redirect("/shop/payment")
        tx = (
            request.env["payment.transaction"]
            .sudo()
            .search(
                [
                    ("reference", "=", reference),
                    ("provider_code", "=", "rapitech_mercado_pago"),
                ],
                limit=1,
            )
        )
        if not tx or tx.state not in ("draft", "pending"):
            return request.redirect("/shop/payment")
        if not tx.provider_id.mercado_pago_use_bricks_checkout:
            return request.redirect("/shop/payment")
        try:
            payload = tx._mercado_pago_prepare_preference_payload()
            response = tx.provider_id._mercado_pago_make_request("/checkout/preferences", payload=payload)
        except ValidationError as e:
            _logger.exception("Mercado Pago checkout: %s", e)
            return request.redirect("/shop/payment")
        preference_id = response.get("id")
        if not preference_id:
            _logger.warning("Mercado Pago: respuesta sin id de preferencia: %s", response)
            return request.redirect("/shop/payment")
        base_url = tx.provider_id._get_mercado_pago_public_base_url().rstrip("/")
        return_url_full = f"{base_url}{self._return_url}"
        public_key = (tx.provider_id.mercado_pago_public_key or "").strip()
        if not public_key:
            _logger.warning("Mercado Pago: Public Key no configurada; Bricks/Yape pueden fallar.")
        amount = float(tx.amount)
        return request.render(
            "rapitech_mercado_pago.mercado_pago_checkout_page",
            {
                "tx": tx,
                "preference_id": preference_id,
                "preference_id_json": json.dumps(preference_id),
                "public_key": public_key,
                "public_key_json": json.dumps(public_key),
                "tx_reference_json": json.dumps(tx.reference),
                "return_url": return_url_full,
                "amount": amount,
            },
        )

    @http.route(
        "/payment/mercado_pago/process_brick",
        type="json",
        auth="public",
        methods=["POST"],
        csrf=False,
        save_session=False,
    )
    def mercado_pago_process_brick(self, **kwargs):
        params = self._mp_json_rpc_params()
        form_data = params.get("formData")
        reference = params.get("reference")
        # Loguear solo metadatos no sensibles — formData contiene token
        # de tarjeta + payer email + monto (PCI-DSS).
        _logger.info(
            "Mercado Pago process_brick | reference=%s | tiene_form=%s",
            reference,
            bool(form_data),
        )
        if not reference or not form_data:
            return {"error": "Datos incompletos", "redirect_url": "/shop/payment"}

        tx = (
            request.env["payment.transaction"]
            .sudo()
            .search(
                [
                    ("reference", "=", reference),
                    ("provider_code", "=", "rapitech_mercado_pago"),
                ],
                limit=1,
            )
        )
        if not tx or tx.state not in ("draft", "pending"):
            return {"error": "Transacción no válida", "redirect_url": "/shop/payment"}

        provider = tx.provider_id
        payment_payload = {
            "transaction_amount": float(form_data.get("transaction_amount") or tx.amount),
            "token": form_data.get("token"),
            "description": reference,
            "installments": int(form_data.get("installments") or 1),
            "payment_method_id": form_data.get("payment_method_id"),
            "issuer_id": form_data.get("issuer_id"),
            "external_reference": reference,
            "notification_url": self._mercado_pago_notification_url(provider, reference),
            "payer": form_data.get("payer") or {},
        }
        payment_payload = {k: v for k, v in payment_payload.items() if v is not None}

        try:
            access_token = provider._get_mercado_pago_access_token()
            mp_resp = http_requests.post(
                "https://api.mercadopago.com/v1/payments",
                json=payment_payload,
                headers={
                    "Authorization": f"Bearer {access_token}",
                    "Content-Type": "application/json",
                    "X-Idempotency-Key": str(uuid.uuid4()),
                },
                timeout=20,
            )
            mp_response = mp_resp.json()
            if not mp_resp.ok:
                msg = mp_response.get("message") or mp_resp.text
                return {"error": msg, "redirect_url": "/shop/payment"}
        except Exception as e:
            _logger.exception("Mercado Pago process_brick: error API | %s", e)
            return {"error": str(e), "redirect_url": "/shop/payment"}

        payment_id = mp_response.get("id")
        mp_status = mp_response.get("status")
        mp_detail = mp_response.get("status_detail", "")

        if payment_id:
            try:
                request.env["payment.transaction"].sudo()._handle_notification_data(
                    "rapitech_mercado_pago",
                    {"external_reference": reference, "payment_id": str(payment_id)},
                )
            except Exception as e:
                _logger.exception("Mercado Pago process_brick: _handle_notification_data | %s", e)

        if mp_status == "approved":
            redirect_url = (
                f"{self._return_url}?payment_id={payment_id}&reference={url_quote(reference, safe='')}&outcome=success"
            )
        elif mp_status in ("pending", "in_process"):
            redirect_url = (
                f"{self._return_url}?payment_id={payment_id}&reference={url_quote(reference, safe='')}&outcome=pending"
            )
        else:
            redirect_url = "/shop/payment"

        return {
            "payment_id": payment_id,
            "status": mp_status,
            "status_detail": mp_detail,
            "redirect_url": redirect_url,
        }

    @http.route(
        "/payment/mercado_pago/pay_yape",
        type="json",
        auth="public",
        methods=["POST"],
        csrf=False,
        save_session=False,
    )
    def mercado_pago_pay_yape(self, **kwargs):
        params = self._mp_json_rpc_params()
        token = params.get("token")
        reference = params.get("reference")
        _logger.info(
            "Mercado Pago pay_yape | reference=%s | token=%s",
            reference,
            token and "***" or None,
        )
        if not token or not reference:
            return {"error": "Faltan token o referencia", "redirect_url": "/shop/payment"}

        tx = (
            request.env["payment.transaction"]
            .sudo()
            .search(
                [
                    ("reference", "=", reference),
                    ("provider_code", "=", "rapitech_mercado_pago"),
                ],
                limit=1,
            )
        )
        if not tx or tx.state not in ("draft", "pending"):
            return {"error": "Transacción no válida", "redirect_url": "/shop/payment"}

        provider = tx.provider_id
        payer_email = (tx.partner_id.email if tx.partner_id else None) or tx.partner_email or ""
        if not payer_email:
            return {"error": "Falta email del pagador", "redirect_url": "/shop/payment"}

        payment_payload = {
            "token": token,
            "transaction_amount": float(tx.amount),
            "description": reference,
            "installments": 1,
            "payment_method_id": "yape",
            "payer": {"email": payer_email},
            "external_reference": reference,
            "notification_url": self._mercado_pago_notification_url(provider, reference),
        }

        try:
            access_token = provider._get_mercado_pago_access_token()
            mp_resp = http_requests.post(
                "https://api.mercadopago.com/v1/payments",
                json=payment_payload,
                headers={
                    "Authorization": f"Bearer {access_token}",
                    "Content-Type": "application/json",
                    "X-Idempotency-Key": str(uuid.uuid4()),
                },
                timeout=20,
            )
            mp_response = mp_resp.json()
            if not mp_resp.ok:
                msg = mp_response.get("message") or mp_response.get("error") or mp_resp.text
                return {"error": msg, "redirect_url": "/shop/payment"}
        except Exception as e:
            _logger.exception("Mercado Pago pay_yape: error API | %s", e)
            return {"error": str(e), "redirect_url": "/shop/payment"}

        payment_id = mp_response.get("id")
        mp_status = mp_response.get("status")
        mp_detail = mp_response.get("status_detail", "")

        if payment_id:
            try:
                request.env["payment.transaction"].sudo()._handle_notification_data(
                    "rapitech_mercado_pago",
                    {"external_reference": reference, "payment_id": str(payment_id)},
                )
            except Exception as e:
                _logger.exception("Mercado Pago pay_yape: _handle_notification_data | %s", e)

        if mp_status == "approved":
            redirect_url = (
                f"{self._return_url}?payment_id={payment_id}&reference={url_quote(reference, safe='')}&outcome=success"
            )
        elif mp_status in ("pending", "in_process"):
            redirect_url = (
                f"{self._return_url}?payment_id={payment_id}&reference={url_quote(reference, safe='')}&outcome=pending"
            )
        else:
            redirect_url = "/shop/payment"

        return {
            "payment_id": payment_id,
            "status": mp_status,
            "status_detail": mp_detail,
            "redirect_url": redirect_url,
        }

    @http.route(
        [_return_url, f"/odoo{_return_url}"],
        type="http",
        methods=["GET"],
        auth="public",
    )
    def mercado_pago_return(self, **data):
        """
        Retorno desde Mercado Pago: actualiza la transacción, redirige a confirmación
        con pedido o limpia carrito si el pago fue exitoso.
        """
        # Loguear solo claves no-PII — data puede traer email/payment_id.
        _logger.info(
            "Mercado Pago return: keys=%s payment_id=%s status=%s",
            list((data or {}).keys()),
            (data or {}).get("payment_id") or (data or {}).get("collection_id"),
            (data or {}).get("status") or (data or {}).get("collection_status"),
        )
        payment_id = data.get("payment_id")
        ref = data.get("reference") or data.get("external_reference")
        outcome = data.get("outcome")

        tx = None
        if ref:
            tx = (
                request.env["payment.transaction"]
                .sudo()
                .search(
                    [
                        ("reference", "=", ref),
                        ("provider_code", "=", "rapitech_mercado_pago"),
                    ],
                    limit=1,
                )
            )

            if tx:
                if payment_id and payment_id != "null":
                    try:
                        request.env["payment.transaction"].sudo()._handle_notification_data(
                            "rapitech_mercado_pago",
                            {"external_reference": ref, "payment_id": payment_id},
                        )
                    except ValidationError:
                        pass
                else:
                    if tx.state in ("draft", "pending"):
                        tx._set_canceled()

        if not payment_id or payment_id == "null":
            return request.redirect("/shop/payment")

        pago_exitoso = outcome == "success" or (tx and tx.state == "done")

        def _resolve_order(tx_env, reference):
            if not reference:
                return None
            sale_orders = getattr(tx_env, "sale_order_ids", None) if tx_env else None
            if sale_orders:
                return sale_orders[0]
            order_name = reference.rsplit("-", 1)[0] if "-" in reference else reference
            return (
                request.env["sale.order"]
                .sudo()
                .search(
                    [
                        ("name", "=", order_name),
                    ],
                    limit=1,
                )
            )

        if not pago_exitoso:
            order = _resolve_order(tx, ref)
            confirm_url = "/shop/confirmation"
            if order:
                confirm_url = "/shop/confirmation?order=%s" % order.id
            return request.redirect(confirm_url)

        order = _resolve_order(tx, ref)
        try:
            request.session.pop("sale_order_id", None)
            request.session.pop("website_sale_current_pl", None)
            website = getattr(request, "website", None)
            if website:
                request.session.pop("sale_order_%s" % website.id, None)
                if getattr(website, "sale_reset", None):
                    website.sale_reset()
            request.session.modified = True
        except Exception as e:
            _logger.warning("Mercado Pago return: no se pudo limpiar carrito | %s", e)

        confirm_url = "/shop/confirmation"
        if order:
            confirm_url = "/shop/confirmation?order=%s" % order.id
        return request.redirect(confirm_url)

    @http.route(
        "/payment/mercado_pago/cancel_draft",
        type="json",
        auth="public",
        methods=["POST"],
        csrf=False,
    )
    def mercado_pago_cancel_draft(self, reference=None, **kwargs):
        if not reference:
            return {"ok": False}
        tx = (
            request.env["payment.transaction"]
            .sudo()
            .search(
                [
                    ("reference", "=", reference),
                    ("provider_code", "=", "rapitech_mercado_pago"),
                    ("state", "in", ("draft", "pending")),
                ],
                limit=1,
            )
        )
        if tx:
            tx._set_canceled()
            _logger.info("Mercado Pago: tx %s cancelada por regreso del usuario", reference)
        return {"ok": True}

    def _mercado_pago_webhook_process(self, body, reference_from_path=None):
        provider = request.env["payment.provider"].sudo().search([("code", "=", "rapitech_mercado_pago")], limit=1)
        if not provider:
            return {}

        payment_id = None
        order_external_ref = None
        action = body.get("action")
        topic = body.get("topic") or request.httprequest.args.get("topic")

        if action in ("payment.created", "payment.updated"):
            data_obj = body.get("data", {})
            payment_id = data_obj.get("id")
        elif topic == "merchant_order":
            resource = (body.get("resource") or "").strip()
            if resource:
                try:
                    order_data = provider._mercado_pago_make_request(resource, method="GET")
                    order_external_ref = (order_data.get("external_reference") or "").strip() or None
                    payments = order_data.get("payments") or []
                    if payments:
                        last_p = payments[-1]
                        payment_id = last_p.get("id") if isinstance(last_p, dict) else last_p
                except Exception as e:
                    _logger.warning("Mercado Pago webhook merchant_order GET resource: %s", e)
        elif topic == "payment":
            # Notificación con topic payment (query o body).
            payment_id = (
                request.httprequest.args.get("id") or body.get("resource") or (body.get("data") or {}).get("id")
            )

        if not payment_id:
            return {}

        ref = (reference_from_path or "").strip() or None
        if not ref and order_external_ref:
            ref = order_external_ref
        if not ref and payment_id:
            try:
                pay = provider._mercado_pago_make_request(f"/v1/payments/{payment_id}", method="GET")
                ref = (pay.get("external_reference") or "").strip() or None
            except Exception as e:
                _logger.warning("Mercado Pago webhook: GET /v1/payments/%s: %s", payment_id, e)
                return {}
        if not ref:
            _logger.warning(
                "Mercado Pago webhook: no se pudo determinar external_reference (payment_id=%s)",
                payment_id,
            )
            return {}

        notification_data = {
            "external_reference": ref,
            "payment_id": str(payment_id),
        }
        try:
            request.env["payment.transaction"].sudo()._handle_notification_data(
                "rapitech_mercado_pago",
                notification_data,
            )
        except ValidationError as e:
            _logger.exception("Mercado Pago webhook: no se pudo procesar: %s", e)
        return {}

    @http.route(
        [f"{_webhook_url}", f"/odoo{_webhook_url}"],
        type="http",
        auth="public",
        methods=["GET", "HEAD"],
        csrf=False,
        save_session=False,
    )
    def mercado_pago_webhook_ping(self):
        return request.make_response(
            "" if request.httprequest.method == "HEAD" else "OK",
            headers=[("Content-Type", "text/plain; charset=utf-8")],
        )

    @http.route(
        [f"{_webhook_url}", f"/odoo{_webhook_url}"],
        type="json",
        auth="public",
        methods=["POST"],
        csrf=False,
        save_session=False,
    )
    def mercado_pago_webhook_no_reference(self):
        try:
            body = request.get_json_data() or {}
        except Exception as error:
            _logger.warning("Mercado Pago webhook (sin ref): JSON inválido: %s", error)
            return {}
        # Loguear solo metadatos — body puede traer email/tokens.
        _logger.info(
            "Mercado Pago webhook (sin ref) topic=%s action=%s data_keys=%s",
            (body or {}).get("topic") or (body or {}).get("type"),
            (body or {}).get("action"),
            list(((body or {}).get("data") or {}).keys()),
        )
        return self._mercado_pago_webhook_process(body, reference_from_path=None)

    @http.route(
        [
            f"{_webhook_url}/<string:reference>",
            f"/odoo{_webhook_url}/<string:reference>",
        ],
        type="json",
        auth="public",
        methods=["POST"],
        csrf=False,
        save_session=False,
    )
    def mercado_pago_webhook(self, reference):
        try:
            body = request.get_json_data() or {}
        except Exception as error:
            _logger.warning(
                "Mercado Pago webhook ref=%s JSON inválido: %s",
                reference,
                error,
            )
            return {}
        _logger.info(
            "Mercado Pago webhook reference=%s topic=%s action=%s data_keys=%s",
            reference,
            (body or {}).get("topic") or (body or {}).get("type"),
            (body or {}).get("action"),
            list(((body or {}).get("data") or {}).keys()),
        )
        return self._mercado_pago_webhook_process(body, reference_from_path=reference)
