# -*- coding: utf-8 -*-
"""
Rutas HTTP tipo JSON para el kiosco (navegador / SPA).

Delegan en rapitech.kiosk.service (misma lógica que execute_kw).
Autenticación: usuario de sesión con grupo «API kiosco Rapitech» (auth='user').
"""

import logging

from odoo import http

_logger = logging.getLogger(__name__)
from odoo.exceptions import AccessError
from odoo.http import request


class RapitechBusKioskController(http.Controller):
    """Controlador web para operaciones del kiosco."""

    def _kiosk_api(self):
        return request.env["rapitech.kiosk.service"]

    def _ensure_kiosk_access(self):
        if not request.env.user.has_group("dev_bus_booking_management_system.group_rapitech_kiosk_api"):
            raise AccessError("No tiene permisos para la API kiosco.")

    def _kiosk_json_rpc_params(self, **route_kwargs):
        """JSON-RPC 2.0 envía el payload en `params`; unir con kwargs por compatibilidad."""
        data = request.get_json_data() or {}
        inner = data.get("params")
        if isinstance(inner, dict):
            merged = dict(route_kwargs)
            merged.update(inner)
            return merged
        return dict(route_kwargs)

    @http.route(
        "/rapitech/kiosk/catalog",
        type="json",
        auth="user",
        methods=["POST"],
        csrf=False,
    )
    def kiosk_catalog(self, **kwargs):
        self._ensure_kiosk_access()
        return self._kiosk_api().bus_catalog()

    @http.route(
        "/rapitech/kiosk/catalog/rich",
        type="json",
        auth="user",
        methods=["POST"],
        csrf=False,
    )
    def kiosk_catalog_rich(self, **kwargs):
        """Catálogo base + anotaciones temáticas + rutas populares.

        El frontend llama a este endpoint al arrancar el kiosco para que el
        asistente de voz pueda recomendar destinos sin hacer round-trips
        adicionales. Si el cliente no lo conoce, `bus_catalog` sigue
        funcionando como antes.
        """
        self._ensure_kiosk_access()
        return self._kiosk_api().bus_catalog_rich()

    @http.route(
        "/rapitech/kiosk/service_search",
        type="json",
        auth="user",
        methods=["POST"],
        csrf=False,
    )
    def kiosk_service_search(self, **kwargs):
        self._ensure_kiosk_access()
        p = self._kiosk_json_rpc_params(**kwargs)
        return self._kiosk_api().bus_service_search(
            p.get("origin_id"),
            p.get("dest_id"),
            p.get("journey_date"),
            return_date=p.get("return_date"),
        )

    @http.route(
        "/rapitech/kiosk/seat_map",
        type="json",
        auth="user",
        methods=["POST"],
        csrf=False,
    )
    def kiosk_seat_map(self, **kwargs):
        self._ensure_kiosk_access()
        p = self._kiosk_json_rpc_params(**kwargs)

        result = self._kiosk_api().bus_seat_map(
            p.get("service_id"),
            origin_id=p.get("origin_id"),
            dest_id=p.get("dest_id"),
        )
        return result

    @http.route(
        "/rapitech/kiosk/hold_create",
        type="json",
        auth="user",
        methods=["POST"],
        csrf=False,
    )
    def kiosk_hold_create(self, **kwargs):
        self._ensure_kiosk_access()
        p = self._kiosk_json_rpc_params(**kwargs)
        return self._kiosk_api().bus_hold_create(
            p.get("service_id"),
            p.get("seat_ids"),
            ttl_seconds=p.get("ttl_seconds"),
            ttl_minutes=p.get("ttl_minutes"),
        )

    @http.route(
        "/rapitech/kiosk/hold_release",
        type="json",
        auth="user",
        methods=["POST"],
        csrf=False,
    )
    def kiosk_hold_release(self, **kwargs):
        self._ensure_kiosk_access()
        p = self._kiosk_json_rpc_params(**kwargs)
        return self._kiosk_api().bus_hold_release(p.get("hold_id"))

    @http.route(
        "/rapitech/kiosk/hold_extend",
        type="json",
        auth="user",
        methods=["POST"],
        csrf=False,
    )
    def kiosk_hold_extend(self, **kwargs):
        """Renueva la expiración de un hold activo (máx. 5 min extra).

        Usado por el dispatcher de WhatsApp cuando Mercado Pago demora
        el callback Yape y el TTL original iba a vencer (#4 del audit).
        """
        self._ensure_kiosk_access()
        p = self._kiosk_json_rpc_params(**kwargs)
        return self._kiosk_api().bus_hold_extend(
            p.get("hold_id"),
            additional_seconds=p.get("additional_seconds"),
            additional_minutes=p.get("additional_minutes"),
        )

    @http.route(
        "/rapitech/kiosk/sell",
        type="json",
        auth="user",
        methods=["POST"],
        csrf=False,
    )
    def kiosk_sell(self, **kwargs):
        self._ensure_kiosk_access()
        p = self._kiosk_json_rpc_params(**kwargs)
        return self._kiosk_api().bus_sell(
            p.get("hold_id"),
            p.get("passengers"),
            return_hold_id=p.get("return_hold_id"),
            return_passengers=p.get("return_passengers"),
        )

    @http.route(
        "/rapitech/kiosk/ticket_lookup",
        type="json",
        auth="user",
        methods=["POST"],
        csrf=False,
    )
    def kiosk_ticket_lookup(self, **kwargs):
        self._ensure_kiosk_access()
        p = self._kiosk_json_rpc_params(**kwargs)
        return self._kiosk_api().bus_ticket_lookup(
            document_type=p.get("document_type"),
            document_number=p.get("document_number"),
            booking_code=p.get("booking_code"),
        )

    @http.route(
        "/rapitech/kiosk/ticket_print",
        type="json",
        auth="user",
        methods=["POST"],
        csrf=False,
    )
    def kiosk_ticket_print(self, **kwargs):
        """Reimpresión de ticket por documento (kiosco)."""
        self._ensure_kiosk_access()
        p = self._kiosk_json_rpc_params(**kwargs)
        return self._kiosk_api().bus_ticket_print(
            document_type=p.get("document_type"),
            document_number=p.get("document_number"),
        )

    @http.route(
        "/rapitech/kiosk/passenger_lookup",
        type="json",
        auth="user",
        methods=["POST"],
        csrf=False,
    )
    def kiosk_passenger_lookup(self, **kwargs):

        self._ensure_kiosk_access()
        p = self._kiosk_json_rpc_params(**kwargs)
        return self._kiosk_api().bus_passenger_lookup(
            document_type=p.get("document_type"),
            document_number=p.get("document_number"),
        )

    @http.route(
        "/rapitech/kiosk/ruc_lookup",
        type="json",
        auth="user",
        methods=["POST"],
        csrf=False,
    )
    def kiosk_ruc_lookup(self, **kwargs):
        """RUC SUNAT: ``res.partner`` (vat) → MIGO POST /api/v1/ruc (token en servidor)."""
        self._ensure_kiosk_access()
        p = self._kiosk_json_rpc_params(**kwargs)
        return self._kiosk_api().bus_ruc_lookup(ruc=p.get("ruc"))
