# -*- coding: utf-8 -*-
"""Ruta kiosco: enlace Checkout Pro por WhatsApp.

FUTURE: respaldo para reactivar envío de init_point al móvil; el kiosco React actual no consume esta ruta.
"""

from odoo import http
from odoo.exceptions import AccessError
from odoo.http import request


class RapitechKioskWhatsappMpController(http.Controller):
    def _ensure_kiosk_access(self):
        if not request.env.user.has_group("dev_bus_booking_management_system.group_rapitech_kiosk_api"):
            raise AccessError("No tiene permisos para la API kiosco.")

    def _kiosk_json_rpc_params(self, **route_kwargs):
        data = request.get_json_data() or {}
        inner = data.get("params")
        if isinstance(inner, dict):
            merged = dict(route_kwargs)
            merged.update(inner)
            return merged
        return dict(route_kwargs)

    @http.route(
        "/rapitech/kiosk/whatsapp/mercado_checkout_link",
        type="json",
        auth="user",
        methods=["POST"],
        csrf=False,
    )
    def kiosk_whatsapp_mercado_checkout_link(self, **kwargs):
        self._ensure_kiosk_access()
        p = self._kiosk_json_rpc_params(**kwargs)
        return request.env["rapitech.kiosk.service"].kiosk_whatsapp_send_mercado_checkout_link(
            mobile_phone=p.get("mobile_phone"),
            transaction_amount=p.get("transaction_amount"),
            payer_email=p.get("payer_email"),
            item_title=p.get("item_title"),
            external_reference=p.get("external_reference"),
        )
