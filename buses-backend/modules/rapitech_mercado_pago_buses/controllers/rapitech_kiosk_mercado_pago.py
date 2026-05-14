# -*- coding: utf-8 -*-
"""Rutas kiosco para Payment Brick / Yape: solo public key al cliente; cobro con access token en servidor."""

from odoo import http
from odoo.exceptions import AccessError
from odoo.http import request


class RapitechKioskMercadoPagoController(http.Controller):
    def _ensure_kiosk_access(self):
        if not request.env.user.has_group("dev_bus_booking_management_system.group_rapitech_kiosk_api"):
            raise AccessError("No tiene permisos para la API kiosco.")

    def _kiosk_json_rpc_params(self, **route_kwargs):
        """
        JSON-RPC 2.0 manda el cuerpo en `params`; en rutas `type='json'` eso no siempre
        llega en **kwargs. Igual que `mercado_pago._mp_json_rpc_params`.
        """
        data = request.get_json_data() or {}
        inner = data.get("params")
        if isinstance(inner, dict):
            merged = dict(route_kwargs)
            merged.update(inner)
            return merged
        return dict(route_kwargs)

    @http.route(
        "/rapitech/kiosk/mercado_pago/config",
        type="json",
        auth="user",
        methods=["POST"],
        csrf=False,
    )
    def kiosk_mercado_pago_config(self, **kwargs):
        self._ensure_kiosk_access()
        return request.env["rapitech.kiosk.service"].kiosk_mercado_pago_public_config()

    @http.route(
        "/rapitech/kiosk/mercado_pago/payment",
        type="json",
        auth="user",
        methods=["POST"],
        csrf=False,
    )
    def kiosk_mercado_pago_payment(self, **kwargs):
        self._ensure_kiosk_access()
        p = self._kiosk_json_rpc_params(**kwargs)
        return request.env["rapitech.kiosk.service"].kiosk_mercado_pago_process_payment(
            p.get("token"),
            p.get("payment_method_id"),
            p.get("transaction_amount"),
            p.get("payer_email"),
            description=p.get("description"),
            idempotency_key=p.get("idempotency_key"),
            external_reference=p.get("external_reference"),
        )
