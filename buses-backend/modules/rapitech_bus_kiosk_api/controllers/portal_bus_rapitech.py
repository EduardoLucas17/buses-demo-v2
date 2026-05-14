# -*- coding: utf-8 -*-

from datetime import datetime, time, timedelta

from odoo import http
from odoo.addons.dev_bus_booking_management_system.controller.bus_portal import CustomerBusBook
from odoo.http import request


def _portal_layout_bus(env, route_rec):
    """Registro `bus.type` para plantilla Rapitech/malla (nunca categoría Fleet)."""
    BusType = env["bus.type"].sudo()
    if not route_rec or not route_rec.exists():
        return BusType.browse()
    row = route_rec.read(["bus_id"])[0]
    m2o = row.get("bus_id")
    if not m2o:
        return BusType.browse()
    rec_id = m2o[0] if isinstance(m2o, (list, tuple)) else m2o
    layout = BusType.browse(rec_id)
    if not layout.exists():
        return BusType.browse()
    # Si otro addon redefiniera el Many2one (caso patológico), no llamar métodos de portal.
    if layout._name != "bus.type":
        return BusType.browse()
    return layout


class RapitechCustomerBusBook(CustomerBusBook):
    @http.route(
        ["/my/bus/<int:route_id>"],
        type="http",
        auth="public",
        methods=["POST"],
        website=True,
    )
    def my_bus_details(self, route_id, access_token=None, **post):
        # `route.route` — no confundir con `bus.type` (layout del bus asignado a la ruta).
        route = request.env["route.route"].sudo().browse(route_id)
        journey_date = post["journey_date"]
        select_from_id = post["select_from_id"]
        select_to_id = post["select_to_id"]
        route_name = post["route_name"]
        bus_type_id = post["bus_type_id"]
        start_time = post["start_time"]
        end_time = post["end_time"]
        from_point = post["from_point"]
        to_point = post["to_point"]
        total_price = post["total_price"]

        def float_to_time_str(float_time):
            float_time = float(float_time)
            hours = int(float_time)
            minutes = int(round((float_time - hours) * 60))
            return f"{hours:02d}:{minutes:02d}"

        journey_date_obj = datetime.strptime(journey_date, "%Y-%m-%d").date()

        def float_to_time(float_time):
            hours = int(float_time)
            minutes = int(round((float_time - hours) * 60))
            hours = hours % 24
            return time(hour=hours, minute=minutes)

        start_time_obj = float_to_time(route.start_time)
        end_time_obj = float_to_time(route.end_time)

        start_state_time = datetime.combine(journey_date_obj, start_time_obj)
        end_date_time = datetime.combine(journey_date_obj, end_time_obj) + timedelta(days=route.trip_days)

        trip = request.env["trip.information"].search(
            [
                ("route_id", "=", route_id),
                ("journey_date", "=", journey_date),
            ],
            limit=1,
        )

        if not trip:
            trip = request.env["trip.information"].create(
                {
                    "route_id": route_id,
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
        # Misma forma que `CustomerBusBook.my_bus_details`: enteros para `seat_number in booked_seats` en QWeb.
        booked_seats = [
            int(seat.seat_id.name)
            for seat in trip_line_id.filtered(lambda line: line.booked)
            if seat.seat_id and seat.seat_id.name and str(seat.seat_id.name).isdigit()
        ]

        layout_bus = _portal_layout_bus(request.env, route)

        if layout_bus:
            rapitech_payload = layout_bus.rapitech_portal_floor_tabs_data(booked_seat_names)
            portal_malla_payload = layout_bus.portal_malla_booking_payload(booked_seat_names)
        else:
            rapitech_payload = {}
            portal_malla_payload = {"has_template": False, "floors": []}

        values = {
            "bus_id": route,
            "float_to_time_str": float_to_time_str,
            "booked_seats": booked_seats,
            "trip_line_id": trip_line_id,
            "trip_id": trip,
            "select_from": select_from_id,
            "select_to": select_to_id,
            "route_name": route_name,
            "bus_type_id": bus_type_id,
            "start_time": float_to_time_str(start_time),
            "end_time": float_to_time_str(end_time),
            "from_point": from_point,
            "to_point": to_point,
            "total_price": total_price,
            "journey_date": journey_date,
            "rapitech_portal": rapitech_payload,
            "portal_malla": portal_malla_payload,
        }

        return request.render("dev_bus_booking_management_system.bus_seat_template_id", values)
