# -*- coding: utf-8 -*-
"""Endpoint público ``GET /kiosk/api/brand``.

Sin auth, cacheable 60s. El frontend kiosk lo fetchea al boot
Electron y monta los tokens visuales como CSS custom properties.

Si la compañía no tiene record de ``rapitech.kiosk.brand``, retorna
defaults bundleados (Rumi/amarillo/violeta) — el frontend también
trae fallback offline en caso de fetch fail.
"""

from __future__ import annotations

import logging

from odoo import http
from odoo.http import request

_logger = logging.getLogger(__name__)


class RapitechKioskBrandController(http.Controller):
    @http.route(
        "/kiosk/api/brand",
        type="http",
        auth="public",
        methods=["GET"],
        csrf=False,
        cors="*",
    )
    def get_brand(self, **_kwargs):
        """Retorna la identidad visual del kiosk como JSON."""
        Brand = request.env["rapitech.kiosk.brand"].sudo()
        company = request.env.company
        brand = Brand.get_for_company(company)
        if brand:
            base_url = request.env["ir.config_parameter"].sudo().get_param("web.base.url") or ""
            payload = brand.to_api_dict(base_url=base_url)
        else:
            _logger.info(
                "rapitech_kiosk_brand: sin record para company_id=%s, retornando defaults.",
                company.id,
            )
            payload = Brand.default_api_dict()

        response = request.make_json_response(payload)
        # NO cache. El push real-time vía bus.bus avisa cambios al
        # frontend; cache HTTP de 60s estaba causando latency
        # 30-90s percibida (cache TTL + poll). Sin cache + push =
        # cambio admin se ve en <2s en el kiosk.
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
        response.headers["Pragma"] = "no-cache"
        response.headers["Expires"] = "0"
        return response
