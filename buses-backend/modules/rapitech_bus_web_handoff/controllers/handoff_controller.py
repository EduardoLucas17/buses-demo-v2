# -*- coding: utf-8 -*-
"""Entry point público para el handoff WhatsApp → portal Odoo.

El cliente recibe en WhatsApp una URL `/my/bus/resume?token=…` con un
token firmado por whatsapp_memory. Este controller:

1. Valida la firma y la expiración del token contra la configuración
   WhatsApp de la compañía.
2. Resuelve la `route.route`, `trip.information`, puntos de embarque
   y el layout del bus.
3. Renderiza el mismo template que `POST /my/bus/<id>` (página de
   selección de asientos) e inyecta los datos del chat como
   `window.__waHandoff` para el auto-rellenado de inputs.
"""

from __future__ import annotations

import json
import logging
from datetime import datetime, time, timedelta

from odoo import http
from odoo.http import request

_logger = logging.getLogger(__name__)


class RapitechBusWebHandoff(http.Controller):
    @http.route(
        ["/my/bus/resume"],
        type="http",
        auth="public",
        methods=["GET"],
        website=True,
        csrf=False,
    )
    def resume_from_whatsapp(self, token=None, **kw):
        if not token:
            return self._render_error(
                "Enlace inválido",
                "Este enlace no trae la información necesaria. Pedile a Moqi otro link.",
            )

        # Buscamos el primer config con web handoff activo que valide
        # el token. Un token válido para una compañía no lo será para
        # otra porque el secret es distinto.
        WapModel = request.env["rapitech.whatsapp.configuration"].sudo()
        TokenModel = request.env["rapitech.whatsapp.handoff.token"].sudo()
        candidates = WapModel.search(
            [
                ("enable_web_handoff", "=", True),
                ("web_handoff_secret", "!=", False),
            ]
        )
        payload = None
        for wap in candidates:
            ok, data = TokenModel.verify(token, wap.web_handoff_secret)
            if ok:
                payload = data
                payload["_wap_id"] = wap.id
                payload["_company_id"] = wap.company_id.id
                break
        if not payload:
            return self._render_error(
                "Enlace caducado",
                "El link ya expiró o no es válido. Volvé al chat y pedile a Moqi uno nuevo.",
            )

        route_id = payload.get("route_id")
        journey_date = payload.get("journey_date")
        if not route_id or not journey_date:
            return self._render_error(
                "Datos incompletos",
                "Falta información para recuperar el viaje. Pedile a Moqi otro link.",
            )

        values = self._build_seat_values(route_id, journey_date, payload)
        if values is None:
            return self._render_error(
                "Viaje no encontrado",
                "No pudimos ubicar el viaje. Puede que ya haya salido o no tenga asientos libres.",
            )

        handoff_data = {
            "remote_jid": payload.get("remote_jid") or "",
            "pax": int(payload.get("pax") or 1),
            "dni": payload.get("dni") or "",
            "email": payload.get("email") or "",
            "cellphone": payload.get("cellphone") or "",
            "trip_ref": payload.get("trip_ref") or "",
        }
        values["wa_handoff"] = handoff_data
        values["wa_handoff_json"] = json.dumps(handoff_data, ensure_ascii=False)
        return request.render(
            "dev_bus_booking_management_system.bus_seat_template_id",
            values,
        )

    # ------------------------------------------------------------------
    # Helpers internos
    # ------------------------------------------------------------------

    def _build_seat_values(self, route_id, journey_date_str, payload):
        """Replica la preparación que hace `POST /my/bus/<id>` pero a
        partir de los datos del token (no de un form POST)."""
        env = request.env
        try:
            journey_date = datetime.strptime(journey_date_str, "%Y-%m-%d").date()
        except (TypeError, ValueError):
            _logger.warning("handoff: journey_date inválido %r", journey_date_str)
            return None

        route = env["route.route"].sudo().browse(int(route_id))
        if not route.exists():
            return None

        def float_to_time_str(value):
            value = float(value or 0.0)
            hours = int(value)
            minutes = int(round((value - hours) * 60))
            return f"{hours:02d}:{minutes:02d}"

        def float_to_time(value):
            value = float(value or 0.0)
            hours = int(value)
            minutes = int(round((value - hours) * 60))
            return time(hour=hours % 24, minute=minutes)

        start_time_obj = float_to_time(route.start_time)
        end_time_obj = float_to_time(route.end_time)
        start_state_time = datetime.combine(journey_date, start_time_obj)
        end_date_time = datetime.combine(journey_date, end_time_obj) + timedelta(
            days=route.trip_days or 0,
        )

        Trip = env["trip.information"].sudo()
        trip = Trip.search(
            [
                ("route_id", "=", route.id),
                ("journey_date", "=", journey_date),
            ],
            limit=1,
        )
        if not trip:
            trip = Trip.create(
                {
                    "route_id": route.id,
                    "journey_date": journey_date,
                    "start_state_time": start_state_time,
                    "end_date_time": end_date_time,
                    "bus_id": route.bus_id.id,
                    "start_point": route.boarding_point.id,
                    "end_point": route.drop_point.id,
                    "bus_type": route.bus_type_id.id,
                }
            )

        trip_line_id = trip.trip_booking_line
        booked_seat_names = [
            str(seat.seat_id.name).strip()
            for seat in trip_line_id.filtered(lambda line: line.booked)
            if seat.seat_id and seat.seat_id.name
        ]
        booked_seats = [
            int(seat.seat_id.name)
            for seat in trip_line_id.filtered(lambda line: line.booked)
            if seat.seat_id and seat.seat_id.name and str(seat.seat_id.name).isdigit()
        ]
        layout_bus = env["bus.type"].sudo().browse(route.bus_id.id) if route.bus_id else env["bus.type"].browse([])
        if layout_bus:
            portal_malla = layout_bus.portal_malla_booking_payload(booked_seat_names)
            rapitech_payload = layout_bus.rapitech_portal_floor_tabs_data(booked_seat_names)
        else:
            portal_malla = {"has_template": False, "floors": []}
            rapitech_payload = {}

        return {
            "bus_id": route,
            "float_to_time_str": float_to_time_str,
            "booked_seats": booked_seats,
            "trip_line_id": trip_line_id,
            "trip_id": trip,
            "select_from": route.boarding_point.id if route.boarding_point else "",
            "select_to": route.drop_point.id if route.drop_point else "",
            "route_name": route.name or "",
            "bus_type_id": route.bus_type_id.id if route.bus_type_id else "",
            "start_time": float_to_time_str(route.start_time),
            "end_time": float_to_time_str(route.end_time),
            "from_point": route.boarding_point.name if route.boarding_point else "",
            "to_point": route.drop_point.name if route.drop_point else "",
            "total_price": "",
            "journey_date": journey_date.strftime("%Y-%m-%d"),
            "portal_malla": portal_malla,
            "rapitech_portal": rapitech_payload,
        }

    def _render_error(self, title, body):
        return request.render(
            "rapitech_bus_web_handoff.handoff_error_page",
            {"title": title, "body": body},
        )
