# -*- coding: utf-8 -*-
"""
Endpoint HTTP para el *voice planner* del kiosco.

Usa la misma convención que los demás `/rapitech/kiosk/*` — `type='json'`,
`auth='user'` y chequeo del grupo del kiosco. El bulk de la lógica vive
en el modelo `rapitech.kiosk.voice.service`; acá solo desempaquetamos
`params`, validamos acceso y delegamos.
"""

import logging

from odoo import http
from odoo.exceptions import AccessError
from odoo.http import request

_logger = logging.getLogger(__name__)


class RapitechKioskVoiceController(http.Controller):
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
        "/rapitech/kiosk/voice_plan",
        type="json",
        auth="user",
        methods=["POST"],
        csrf=False,
    )
    def voice_plan(self, **kwargs):
        """Recibe la transcripción + contexto y devuelve el plan del
        asistente. La API key de Gemini la guarda el servidor — nunca
        sale del contenedor."""
        self._ensure_kiosk_access()
        params = self._kiosk_json_rpc_params(**kwargs)
        transcript = params.get("transcript") or ""
        context_json = params.get("context_json") or ""
        voice_profile_id = params.get("voice_profile_id") or "seller-pe"
        planner_style_hint = params.get("planner_style_hint") or ""
        return request.env["rapitech.kiosk.voice.service"].plan_voice_turn(
            transcript=transcript,
            context_json=context_json,
            voice_profile_id=voice_profile_id,
            planner_style_hint=planner_style_hint,
        )
