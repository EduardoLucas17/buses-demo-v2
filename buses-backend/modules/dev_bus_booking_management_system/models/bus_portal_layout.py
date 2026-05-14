# -*- coding: utf-8 -*-

from collections import defaultdict

from odoo import models

from .bus_seatmap_template import kiosk_split_row_seats


class BusTypePortalLayout(models.Model):
    _inherit = "bus.type"

    def rapitech_portal_floor_tabs_data(self, booked_seat_numbers):
        """Datos para la plantilla web: pestañas por `layout_floor` y pasillo de la plantilla."""
        self.ensure_one()
        booked = {str(x).strip() for x in (booked_seat_numbers or []) if x is not None and str(x).strip()}
        tpl = self.seatmap_template_id

        rows_by_floor = defaultdict(lambda: defaultdict(list))
        for seat in self.seat_layout_ids:
            fl = max(1, int(seat.layout_floor or 1))
            rows_by_floor[fl][seat.row or 0].append(seat)

        def build_floor_rows(floor_num, row_map):
            rows_out = []
            for row_num in sorted(row_map.keys()):
                seats = row_map[row_num]
                left_seats, right_seats = kiosk_split_row_seats(tpl, floor_num, row_num, seats)
                rows_out.append(
                    {
                        "row": row_num,
                        "left": [
                            {
                                "name": s.name,
                                "booked": (s.name or "").strip() in booked,
                            }
                            for s in left_seats
                        ],
                        "right": [
                            {
                                "name": s.name,
                                "booked": (s.name or "").strip() in booked,
                            }
                            for s in right_seats
                        ],
                    }
                )
            return rows_out

        if not self.kiosk_two_floors():
            merged = defaultdict(list)
            for _fl, rmap in rows_by_floor.items():
                for rn, seats in rmap.items():
                    merged[rn].extend(seats)
            floor_num = min(rows_by_floor.keys()) if rows_by_floor else 1
            return {
                "use_tabs": False,
                "single_floor_rows": build_floor_rows(floor_num, merged),
                "floor1_rows": [],
                "floor2_rows": [],
            }

        floors_sorted = sorted(rows_by_floor.keys())
        low_f, high_f = floors_sorted[0], floors_sorted[-1]
        return {
            "use_tabs": True,
            "single_floor_rows": [],
            "floor1_rows": build_floor_rows(low_f, rows_by_floor[low_f]),
            "floor2_rows": build_floor_rows(high_f, rows_by_floor[high_f]) if high_f != low_f else [],
        }

    def portal_malla_booking_payload(self, booked_seat_names):
        """Misma geometría que el dashboard backend (`/bus/layout` malla), para /my/bus."""
        self.ensure_one()
        tpl = self.seatmap_template_id
        if not tpl:
            return {"has_template": False, "floors": []}

        booked_set = {str(x).strip() for x in (booked_seat_names or []) if x is not None and str(x).strip()}

        seat_recs = self.seat_layout_ids
        seats = [
            {
                "seat_id": seat.id,
                "seat_number": seat.name,
                "floor": max(1, int(seat.layout_floor or 1)),
                "row": seat.row or 0,
            }
            for seat in seat_recs
        ]

        editor = tpl.get_seatmap_editor_data()
        raw_cells = editor.get("cells") or []
        if not raw_cells:
            return {"has_template": False, "floors": []}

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
                ds = seat_by_cell_id.get(c["id"])
                if ds:
                    ds = dict(ds)
                    sn = str(ds.get("seat_number") or "").strip()
                    ds["booked"] = sn in booked_set
                cd["dashboard_seat"] = ds
            enriched_cells.append(cd)

        by_floor_cells = defaultdict(list)
        for c in enriched_cells:
            by_floor_cells[int(c["floor"])].append(c)

        seat_floor_nums = {max(1, int(s["floor"])) for s in seats} if seats else set()
        template_floor_nums = set(by_floor_cells.keys())
        all_floor_nums = sorted(seat_floor_nums | template_floor_nums)

        floors_malla = []
        row_layout_bus = self.row_layout or "2-2"
        for fn in all_floor_nums:
            cells = list(by_floor_cells.get(fn, []))
            payload = tpl.build_dashboard_floor_payload(cells, fn)
            seats_fn = [s for s in seats if max(1, int(s["floor"])) == fn]
            if not cells and seats_fn:
                row_set = {x["row"] for x in seats_fn}
                total_r = len(row_set) if row_set else int(self.total_row or 1)
                seats_sorted = sorted(
                    seats_fn,
                    key=lambda x: (x["row"], str(x["seat_number"] or "")),
                )
                seats_enriched = []
                for s in seats_sorted:
                    sx = dict(s)
                    sx["booked"] = str(sx.get("seat_number") or "").strip() in booked_set
                    seats_enriched.append(sx)
                payload["legacy"] = {
                    "total_row": total_r,
                    "row_layout": row_layout_bus,
                    "seats": seats_enriched,
                }
            floors_malla.append(payload)

        return {
            "has_template": True,
            "template_id": tpl.id,
            "floors": floors_malla,
        }

    def kiosk_malla_map_payload(self, occupied_seat_ids, journey_lines):
        """Igual geometría que dashboard/portal (`build_dashboard_floor_payload`), con tarifa por trayecto.

        Para JSON del kiosco (`rapitech.kiosk.service.bus_seat_map`):

        - ``occupied_seat_ids``: iterable de ids int de ``bus.seat.layout`` ocupados/reservados.
        - ``journey_lines``: líneas ``route.line`` del trayecto elegido (precio igual que ``_seat_journey_fare``).
        """
        self.ensure_one()
        RouteLine = self.env["route.line"]
        tpl = self.seatmap_template_id
        if not tpl:
            return {"has_template": False, "floors": []}

        occ = {int(x) for x in (occupied_seat_ids or []) if x}
        jl = journey_lines or []

        seat_recs = self.seat_layout_ids
        fare_by_id = {}
        for seat in seat_recs:
            fare_by_id[seat.id] = round(float(RouteLine.kiosk_sum_journey_fare_for_seat(jl, seat) or 0.0), 2)

        seats = [
            {
                "seat_id": seat.id,
                "seat_number": seat.name,
                "floor": max(1, int(seat.layout_floor or 1)),
                "row": seat.row or 0,
            }
            for seat in seat_recs
        ]

        editor = tpl.get_seatmap_editor_data()
        raw_cells = editor.get("cells") or []
        if not raw_cells:
            return {"has_template": False, "floors": []}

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
                ds = seat_by_cell_id.get(c["id"])
                if ds:
                    ds = dict(ds)
                    sid = ds.get("seat_id")
                    ds["booked"] = sid in occ
                    ds["price"] = fare_by_id.get(sid, 0.0)
                cd["dashboard_seat"] = ds
            enriched_cells.append(cd)

        by_floor_cells = defaultdict(list)
        for c in enriched_cells:
            by_floor_cells[int(c["floor"])].append(c)

        seat_floor_nums = {max(1, int(s["floor"])) for s in seats} if seats else set()
        template_floor_nums = set(by_floor_cells.keys())
        all_floor_nums = sorted(seat_floor_nums | template_floor_nums)

        floors_malla = []
        row_layout_bus = self.row_layout or "2-2"
        for fn in all_floor_nums:
            cells = list(by_floor_cells.get(fn, []))
            payload = tpl.build_dashboard_floor_payload(cells, fn)
            seats_fn = [s for s in seats if max(1, int(s["floor"])) == fn]
            if not cells and seats_fn:
                row_set = {x["row"] for x in seats_fn}
                total_r = len(row_set) if row_set else int(self.total_row or 1)
                seats_sorted = sorted(
                    seats_fn,
                    key=lambda x: (x["row"], str(x["seat_number"] or "")),
                )
                seats_enriched = []
                for s in seats_sorted:
                    sx = dict(s)
                    sid = sx.get("seat_id")
                    sx["booked"] = sid in occ
                    sx["price"] = fare_by_id.get(sid, 0.0)
                    seats_enriched.append(sx)
                payload["legacy"] = {
                    "total_row": total_r,
                    "row_layout": row_layout_bus,
                    "seats": seats_enriched,
                }
            floors_malla.append(payload)

        return {
            "has_template": True,
            "template_id": tpl.id,
            "floors": floors_malla,
        }
