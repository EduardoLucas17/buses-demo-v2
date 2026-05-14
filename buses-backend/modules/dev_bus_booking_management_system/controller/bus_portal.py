import logging
import random
import string
from datetime import datetime, time, timedelta

from odoo import http
from odoo.addons.portal.controllers.portal import CustomerPortal
from odoo.http import request

_logger = logging.getLogger(__name__)


class CustomerBusBook(CustomerPortal):
    @http.route("/my/bus", type="http", auth="public", website=True)
    def portal_my_bus(self, page=1, date_begin=None, date_end=None, sortby=None, **kw):

        from_location_ids = request.env["bus.droping.point"].search([])
        to_location_ids = request.env["bus.droping.point"].search([])

        selected_from = kw.get("from_location_id")
        selected_to = kw.get("to_location_id")
        journey_date = kw.get("journey_date")
        formatted_journey_date = ""
        if journey_date:
            try:
                parsed_date = datetime.strptime(journey_date, "%Y-%m-%d")
                formatted_journey_date = parsed_date.strftime("%d %b")  # → "16 May"
            except ValueError:
                formatted_journey_date = journey_date
        cancellation_policy = request.env["bus.cancellation.policy"].search([])
        route_line_domain = []
        if selected_from and selected_to and journey_date:
            if selected_from != "all" and selected_to != "all":
                start_point = int(selected_from)
                end_point = int(selected_to)
                route_line_domain += [
                    ("route_ids.from_point.dropping_point", "=", start_point),
                    ("route_ids.to_point.dropping_point", "=", end_point),
                    ("state", "=", "confirm"),
                ]

        route_data = []
        search_origin_name = ""
        search_dest_name = ""
        if route_line_domain:
            Drop = request.env["bus.droping.point"].sudo()
            if selected_from and selected_from != "all":
                od = Drop.browse(int(selected_from))
                if od.exists():
                    search_origin_name = (od.name or "").strip()
            if selected_to and selected_to != "all":
                dd = Drop.browse(int(selected_to))
                if dd.exists():
                    search_dest_name = (dd.name or "").strip()
            matched_routes = request.env["route.route"].search(route_line_domain)
            for route in matched_routes:
                route_lines = route.route_ids.sorted(key=lambda r: r.start_time)
                journey_lines = []
                journey_started = False
                total_price = 0.0
                journey_start_time = False
                journey_end_time = False
                # bus.point.dropping_point es Many2many: no usar .id sobre un search() que
                # devuelve varios registros (Expected singleton).
                start_dp_ids = {start_point}
                end_dp_ids = {end_point}

                trip = request.env["trip.information"].search(
                    [
                        ("route_id", "=", route.id),
                        ("bus_type", "=", route.bus_type_id.id),
                        ("journey_date", "=", journey_date),
                    ],
                    limit=1,
                )

                remaining_seats = trip.remaining_seat
                reached_dest = False
                for line in route_lines:
                    if not journey_started:
                        if not start_dp_ids.intersection(line.from_point.dropping_point.ids):
                            continue
                        journey_started = True
                        journey_start_time = line.start_time
                        journey_lines.append(line)
                        total_price += line.price or 0.0
                        journey_end_time = line.end_time
                        if end_dp_ids.intersection(line.to_point.dropping_point.ids):
                            reached_dest = True
                            break
                        continue

                    if line.from_point.id != journey_lines[-1].to_point.id:
                        break
                    journey_lines.append(line)
                    total_price += line.price or 0.0
                    journey_end_time = line.end_time
                    if end_dp_ids.intersection(line.to_point.dropping_point.ids):
                        reached_dest = True
                        break

                if (
                    journey_lines
                    and reached_dest
                    and start_dp_ids.intersection(journey_lines[0].from_point.dropping_point.ids)
                    and end_dp_ids.intersection(journey_lines[-1].to_point.dropping_point.ids)
                ):
                    route_info = {
                        "route_id": route.id,
                        "trip_days": route.trip_days,
                        "start_times": route.start_time,
                        "end_times": route.end_time,
                        "duration": route.duration,
                        "bus_type_id": route.bus_id.fleet_vehicle_id.name,
                        "bus_id": route.bus_id.fleet_vehicle_id.id,
                        "bus_image": route.bus_id.fleet_vehicle_id.gallery_ids,
                        "bus_amenities": route.bus_id.fleet_vehicle_id.amenity_ids,
                        "row_layout": route.bus_id.row_layout,
                        "seat_total": route.bus_id.maximum,
                        "route_name": route.name,
                        # Título para el usuario: paradas elegidas en el buscador (no el nombre interno de route.route).
                        "journey_label": (
                            "%s – %s" % (search_origin_name, search_dest_name)
                            if search_origin_name and search_dest_name
                            else route.name
                        ),
                        "from_point": journey_lines[0].from_point.name,
                        "from_point_id": journey_lines[0].from_point.id,
                        "to_point_id": journey_lines[-1].to_point.id,
                        "to_point": journey_lines[-1].to_point.name,
                        "start_time": journey_start_time,
                        "end_time": journey_end_time,
                        "total_price": total_price,
                        "remaining_seats": remaining_seats,
                    }
                    route_data.append(route_info)

        def float_to_time_str(float_time):
            hours = int(float_time)
            minutes = int(round((float_time - hours) * 60))
            return f"{hours:02d}:{minutes:02d}"

        formatted_journey_end_date = ""
        if journey_date and route_data:
            try:
                parsed_date = datetime.strptime(journey_date, "%Y-%m-%d")
                trip_days = route_data[0].get("trip_days", 0) or 0  # Get from first route
                journey_end_date = parsed_date + timedelta(days=trip_days)
                formatted_journey_end_date = journey_end_date.strftime("%d %b")  # e.g. "18 May"
            except Exception:
                formatted_journey_end_date = journey_date  # fallback

        pick_up_point = drop_point = False

        if route_data:
            pick_up_point = request.env["bus.point"].search([("id", "=", route_data[0]["from_point_id"])])
            drop_point = request.env["bus.point"].search([("id", "=", route_data[0]["to_point_id"])])

        values = {
            "matched_routes": route_data,
            "from_ids": from_location_ids,
            "to_ids": to_location_ids,
            "selected_from": int(selected_from) if selected_from else None,
            "selected_to": int(selected_to) if selected_to else None,
            "journey_date": journey_date,
            "pick_up_point": pick_up_point,
            "drop_point": drop_point,
            "formatted_journey_date": formatted_journey_date,
            "formatted_journey_end_date": formatted_journey_end_date,
            "float_to_time_str": float_to_time_str,
            "currency_id": request.env.company.currency_id.symbol,
            "cancellation_policy": cancellation_policy,
        }

        return request.render("dev_bus_booking_management_system.bus_template_id", values)

    @http.route(["/my/bus/<int:route_id>"], type="http", auth="public", methods=["POST"], website=True)
    def my_bus_details(self, route_id, access_token=None, **post):

        bus_id = request.env["route.route"].browse(route_id)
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
            float_time = float(float_time)  # 🔧 Convert string to float first
            hours = int(float_time)
            minutes = int(round((float_time - hours) * 60))
            return f"{hours:02d}:{minutes:02d}"

        journey_date_obj = datetime.strptime(journey_date, "%Y-%m-%d").date()

        def float_to_time(float_time):
            hours = int(float_time)
            minutes = int(round((float_time - hours) * 60))
            hours = hours % 24
            return time(hour=hours, minute=minutes)

        start_time_obj = float_to_time(bus_id.start_time)
        end_time_obj = float_to_time(bus_id.end_time)

        # Combine date and time
        start_state_time = datetime.combine(journey_date_obj, start_time_obj)
        end_date_time = datetime.combine(journey_date_obj, end_time_obj) + timedelta(days=bus_id.trip_days)

        # Try to find existing trip.information
        trip = request.env["trip.information"].search(
            [("route_id", "=", route_id), ("journey_date", "=", journey_date)], limit=1
        )

        # If not found, create a new trip.information
        if not trip:
            trip = request.env["trip.information"].create(
                {
                    "route_id": route_id,
                    "journey_date": journey_date,
                    "start_state_time": start_state_time,
                    "end_date_time": end_date_time,
                    "bus_id": bus_id.bus_id.id,  # assuming route.route has bus_id (if not, update logic)
                    "start_point": bus_id.boarding_point.id,
                    "end_point": bus_id.drop_point.id,
                    "bus_type": bus_id.bus_type_id.id,
                }
            )

        # Get booking lines and booked seats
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
        layout_bus = (
            request.env["bus.type"].sudo().browse(bus_id.bus_id.id)
            if bus_id.bus_id
            else request.env["bus.type"].browse([])
        )
        if layout_bus:
            portal_malla = layout_bus.portal_malla_booking_payload(booked_seat_names)
            rapitech_payload = layout_bus.rapitech_portal_floor_tabs_data(booked_seat_names)
        else:
            portal_malla = {"has_template": False, "floors": []}
            rapitech_payload = {}
        values = {
            "bus_id": bus_id,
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
            "portal_malla": portal_malla,
            "rapitech_portal": rapitech_payload,
        }

        return request.render("dev_bus_booking_management_system.bus_seat_template_id", values)

    @http.route(["/bus/confirm/booking"], type="http", auth="public", website=True, csrf=True)
    def confirm_bus_booking(self, **post):
        trip_id = post.get("trip_id")
        # trip_id = request.params.get('trip_id')
        trip_route_id = request.env["trip.information"].sudo().browse(int(trip_id))
        selected_seats = post.get("selected_seats", "").split(",")
        bus_type = trip_route_id.route_id.bus_id
        select_from_id = post["select_from_id"]
        select_to_id = post["select_to_id"]
        select_from = request.env["bus.droping.point"].search([("id", "=", select_from_id)])
        select_to = request.env["bus.droping.point"].search([("id", "=", select_to_id)])
        select_from_ids = select_from.name
        select_to_ids = select_to.name
        start_time = post["start_time"]
        end_time = post["end_time"]
        total_amount = post.get("total_amount")
        perseat_price = post.get("seat_price")
        journey_date = post["journey_date"]
        currency_id = request.env.company.currency_id.symbol
        _logger.info("Selected seats: %s", selected_seats)
        _logger.info("bus_type: %s", bus_type)
        if isinstance(journey_date, str):
            journey_date_obj = datetime.strptime(journey_date, "%Y-%m-%d")
        else:
            journey_date_obj = journey_date

        formatted_date = journey_date_obj.strftime("%d %b %Y")
        logo = request.env.company.logo
        rotue_id = trip_route_id.route_id

        def float_to_time_str(float_time):
            hours = int(float_time)
            minutes = int(round((float_time - hours) * 60))
            return f"{hours:02d}:{minutes:02d}"

        all_values = []
        passenger_lines = []
        seat_ids = []
        ticket_number = "".join(random.choices(string.ascii_uppercase + string.digits, k=6))
        for seat_name in selected_seats:
            seat = (
                request.env["bus.seat.layout"]
                .sudo()
                .search([("name", "=", seat_name), ("bus_type_id", "=", bus_type.id)], limit=1)
            )
            if seat and seat.id:
                seat_ids.append(str(seat.id))
            _logger.info("Seat found: %s", seat)
            seat_name = seat_name.strip()
            if seat_name:
                passenger_name = post.get(f"passenger-{seat_name}-name")
                contact = post.get("contact")
                email = post.get("email")
                age = post.get(f"passenger-{seat_name}-age")
                gender = post.get(f"passenger-{seat_name}-gender")
                paternal_surname = post.get(f"passenger-{seat_name}-paternal_surname")
                maternal_surname = post.get(f"passenger-{seat_name}-maternal_surname")
                document_type = post.get(f"passenger-{seat_name}-document_type")
                document_number = post.get(f"passenger-{seat_name}-document_number")
                date_of_birth = post.get(f"passenger-{seat_name}-date_of_birth")
                mobile = post.get(f"passenger-{seat_name}-mobile")
                email = post.get(f"passenger-{seat_name}-email")

                passenger_lines.append(
                    (
                        0,
                        0,
                        {
                            "partner_id": passenger_name,  # still Char field
                            "paternal_surname": paternal_surname,
                            "maternal_surname": maternal_surname,
                            "document_type": document_type,
                            "document_number": document_number,
                            "date_of_birth": date_of_birth,
                            "mobile": mobile,
                            "email": email,
                            "gender": gender,
                        },
                    )
                )

                values = {
                    "seat_id": seat.name,
                    "customer": passenger_name,
                    "phone": contact,
                    "email": email,
                    "age": age,
                    "gender": gender,
                    "perseat_price": perseat_price,
                    "pickup": int(select_from_id) if select_from_id else False,
                    "drop": int(select_to_id) if select_to_id else False,
                }
                all_values.append(values)

        wizard_context = {
            "selected_seats": seat_ids,
            "start_point": select_from_id,
            "end_point": select_to_id,
            "route_id": trip_route_id.route_id.id,
            "journey_date": journey_date,
            "price": total_amount,
            #            'status':'in_process',
            "ticket_number": ticket_number,
        }
        print("wizard_context===========", wizard_context)
        _logger.info("POST selected_seats=%s", post.get("selected_seats"))
        _logger.info("seat_ids=%s", seat_ids)

        wizard = (
            request.env["passenger.detail"]
            .with_context(wizard_context)
            .sudo()
            .create({"passenger_ids": passenger_lines})
        )

        whatsapp_url = wizard.action_confirm_booking()

        values = {
            "all_tickets": all_values,
            "trip_id": int(trip_id),
            "route_id": rotue_id,
            "float_to_time_str": float_to_time_str,
            "journey_date": formatted_date,
            "total_amount": total_amount,
            "select_from": select_from_ids,
            "select_to": select_to_ids,
            "start_time": start_time,
            "end_time": end_time,
            "currency_id": currency_id,
            "ticket_number": ticket_number,
            "logo": logo,
            "whatsapp_url": whatsapp_url,
            "abc": "Confirm",
        }

        return request.render("dev_bus_booking_management_system.bus_ticket_template_id", values)
