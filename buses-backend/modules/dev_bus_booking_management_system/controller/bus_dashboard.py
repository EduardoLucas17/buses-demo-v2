from collections import defaultdict
from datetime import date

from odoo import http
from odoo.http import request


class ProjectFilter(http.Controller):
    """The ProjectFilter class provides the filter option to the js.
    When applying the filter returns the corresponding data."""

    @http.route("/bus/all_filter", auth="public", type="json")
    def all_filter(self):
        bus_start_point = []
        bus_end_point = []
        bus_type_list = []
        bus_type_ids = request.env["bus.type"].search([])
        for bus_type in bus_type_ids:
            dic = {"name": bus_type.bus_type.name, "id": bus_type.id}
            bus_type_list.append(dic)
        bus_point_ids = request.env["bus.droping.point"].search([])
        for bus_point in bus_point_ids:
            dic = {"name": bus_point.name, "id": bus_point.id}
            bus_start_point.append(dic)
            bus_end_point.append(dic)
        return [bus_type_list, bus_start_point, bus_end_point]

    @http.route("/get/user_detail", auth="public", type="json")
    def get_user_detail_data(self, **kw):
        user_name = request.env.user.name
        user_img = request.env.user.image_1920
        return {
            "user_img": user_img,
            "user_name": user_name,
        }

    @http.route("/bus_route/line/list/data", auth="public", type="json")
    def get_bus_route_line_list_data(self, **kw):
        data = kw["data"]
        route_line_domain = [("state", "=", "confirm")]
        start_point = 0
        end_point = 0
        if data:
            print("data['start_point']===========", data["start_point"])
            print("data['end_point']===========", data["end_point"])

            if data["bus_type"]:
                if data["bus_type"] != "all":
                    bus_type = int(data["bus_type"])
                    route_line_domain += [("bus_type_id", "=", bus_type)]

            if data["start_point"] and data["end_point"] and data["journey_date"]:
                if data["start_point"] != "all" and data["end_point"] != "all":
                    start_point = int(data["start_point"])
                    end_point = int(data["end_point"])
                    route_line_domain += [
                        ("route_ids.from_point.dropping_point.id", "=", start_point),
                        ("route_ids.to_point.dropping_point.id", "=", end_point),
                    ]

        route_data = []
        print("route_line_domain=============", route_line_domain)
        if route_line_domain:
            matched_routes = request.env["route.route"].search([])
            print("matched_routes===========", matched_routes)
            for route in matched_routes:
                route_lines = route.route_ids.sorted(key=lambda r: r.start_time)
                journey_lines = []
                journey_started = False
                total_price = 0.0
                journey_start_time = False
                journey_end_time = False
                start_dp_ids = {start_point}
                end_dp_ids = {end_point}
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
                        "route_name": route.name,
                        "from_point": journey_lines[0].from_point.name,
                        "to_point": journey_lines[-1].to_point.name,
                        "start_time": self.convert_float_to_time(journey_start_time),
                        "end_time": self.convert_float_to_time(journey_end_time),
                        "total_price": total_price,
                    }
                    route_data.append(route_info)
        print("route_data===============", route_data)
        return {
            "route_line_lst": route_data,
        }

    def convert_float_to_time(self, float_hour):
        if not float_hour:
            return "00:00:00"
        hours = int(float_hour)
        minutes = int((float_hour - hours) * 60)
        seconds = int(((float_hour - hours) * 60 - minutes) * 60)
        return f"{hours:02d}:{minutes:02d}:{seconds:02d}"

    @http.route("/bus/layout", auth="public", type="json")
    def get_bus_layout_data(self, **kw):
        data = kw["data"]
        route_id = int(data.get("route_id", 0))
        start_point = int(data.get("start_point", 0)) if data.get("start_point") else None
        end_point = int(data.get("end_point", 0)) if data.get("end_point") else None
        journey_date = data.get("journey_date") or date.today()

        route = request.env["route.route"].sudo().browse(route_id)
        # Asientos y plantilla malla: `bus.type` (`route.bus_id`). El campo `route.bus_type_id`
        # es categoría Fleet (`fleet.vehicle.model.category`), no tiene `seatmap_template_id`.
        seat_layout_id = route.bus_id
        if not seat_layout_id:
            return {"error": "No bus type found for this route"}

        seat_recs = seat_layout_id.seat_layout_ids
        seats = [
            {
                "seat_id": seat.id,
                "seat_number": seat.name,
                "floor": max(1, int(seat.layout_floor or 1)),
                "row": seat.row or 0,
            }
            for seat in seat_recs
        ]
        # Precio por asiento = misma regla que malla OWL / kiosco (`get_seat_fare` por tramo).
        journey_lines = []
        if start_point and end_point:
            offer_bundle = (
                request.env["rapitech.kiosk.service"].sudo()._build_route_offer(route, int(start_point), int(end_point))
            )
            if offer_bundle:
                journey_lines = offer_bundle["lines"]
        RouteLine = request.env["route.line"]
        for s in seats:
            seat_rec = seat_layout_id.seat_layout_ids.filtered(lambda r, s=s: r.id == s["seat_id"])
            if seat_rec and journey_lines:
                fare = RouteLine.kiosk_sum_journey_fare_for_seat(journey_lines, seat_rec[0])
                s["fare"] = fare
                s["fare_label"] = f"{fare:.2f}"
            else:
                s["fare"] = None
                s["fare_label"] = None

        # Misma geometría que el editor OWL (`bus.seatmap.template`): dashboard web.
        malla_payload = {"has_template": False, "template_id": None, "floors": []}
        tpl = seat_layout_id.seatmap_template_id if seat_layout_id else False
        if tpl:
            editor = tpl.get_seatmap_editor_data()
            raw_cells = editor.get("cells") or []
            if raw_cells:
                seat_dict_by_id = {s["seat_id"]: s for s in seats}
                seat_by_cell_id = {}
                for seat_rec in seat_recs:
                    cid = seat_rec.seatmap_template_cell_id.id if seat_rec.seatmap_template_cell_id else False
                    if cid:
                        seat_by_cell_id[cid] = seat_dict_by_id.get(seat_rec.id)

                enriched_cells = []
                for c in raw_cells:
                    cd = dict(c)
                    if c.get("type") == "seat" and not c.get("stair_continuation"):
                        cd["dashboard_seat"] = seat_by_cell_id.get(c["id"])
                    enriched_cells.append(cd)

                by_floor_cells = defaultdict(list)
                for c in enriched_cells:
                    by_floor_cells[int(c["floor"])].append(c)

                # Pisos que aparecen en la plantilla o en los asientos (p. ej. 2.º piso solo en asientos).
                seat_floor_nums = {max(1, int(s["floor"])) for s in seats} if seats else set()
                template_floor_nums = set(by_floor_cells.keys())
                all_floor_nums = sorted(seat_floor_nums | template_floor_nums)

                floors_malla = []
                row_layout_bus = seat_layout_id.row_layout or "2-2"
                for fn in all_floor_nums:
                    cells = list(by_floor_cells.get(fn, []))
                    payload = tpl.build_dashboard_floor_payload(cells, fn)
                    seats_fn = [s for s in seats if max(1, int(s["floor"])) == fn]
                    if not cells and seats_fn:
                        row_set = {x["row"] for x in seats_fn}
                        total_r = len(row_set) if row_set else int(seat_layout_id.total_row or 1)
                        seats_sorted = sorted(
                            seats_fn,
                            key=lambda x: (x["row"], str(x["seat_number"] or "")),
                        )
                        payload["legacy"] = {
                            "total_row": total_r,
                            "row_layout": row_layout_bus,
                            "seats": seats_sorted,
                        }
                    floors_malla.append(payload)
                malla_payload = {
                    "has_template": True,
                    "template_id": tpl.id,
                    "floors": floors_malla,
                }

        floor_nums_set = {s["floor"] for s in seats} if seats else {1}
        max_floor = max(floor_nums_set) if floor_nums_set else 1
        floors_payload = None
        if seats and len(floor_nums_set) >= 2:
            by_floor = defaultdict(list)
            for s in seats:
                by_floor[s["floor"]].append(s)
            floors_payload = []
            for fn in sorted(by_floor.keys()):
                fl = sorted(by_floor[fn], key=lambda x: (x["row"], str(x["seat_number"] or "")))
                row_set = {x["row"] for x in fl}
                floors_payload.append(
                    {
                        "floor": fn,
                        "row_layout": seat_layout_id.row_layout or "2-2",
                        "total_row": len(row_set) if row_set else int(seat_layout_id.total_row or 1),
                        "seats": fl,
                    }
                )

        # Booked seats
        booked_seat_ids = (
            request.env["trip.booking.line"]
            .search(
                [
                    ("trip_id.route_id", "=", route.id),
                    ("trip_id.journey_date", "=", journey_date),
                    ("booked", "=", True),
                ]
            )
            .mapped("seat_id.id")
        )
        # Calculate fare
        route_line_ids = request.env["route.line"].sudo().search([("route_id", "=", route.id)], order="id asc")

        start_found = False
        route_price = 0.0
        dept_time = 0.0

        for line in route_line_ids:
            from_ids = line.from_point.dropping_point.ids
            to_ids = line.to_point.dropping_point.ids

            if start_point in from_ids:
                start_found = True
                dept_time = line.start_time

            if start_found:
                route_price += line.price

            if end_point in to_ids and start_found:
                break

        rows_vals = seat_layout_id.seat_layout_ids.mapped("row")
        if rows_vals:
            mn, mx = min(rows_vals), max(rows_vals)
            total_row_payload = mx - mn + 1
        else:
            total_row_payload = seat_layout_id.total_row or 1

        return {
            "seats": seats,
            "total_row": total_row_payload,
            "row_layout": seat_layout_id.row_layout or "2-2",
            "booked_seat_ids": booked_seat_ids,
            "start_point": route.boarding_point.name if route.boarding_point else "",
            "end_point": route.drop_point.name if route.drop_point else "",
            "route_price": route_price,
            "service_class": route.bus_type_id.name if route.bus_type_id else "",
            "dept_time": self.convert_float_to_time(dept_time),
            "floor_count": max_floor,
            "floors": floors_payload,
            "malla": malla_payload,
            "currency": request.env.company.currency_id.name,
        }
