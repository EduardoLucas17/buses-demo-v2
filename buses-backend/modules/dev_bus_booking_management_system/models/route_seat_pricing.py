# -*- coding: utf-8 -*-
from odoo import _, api, fields, models
from odoo.exceptions import UserError, ValidationError


class RouteSeatFare(models.Model):
    """Excepción: precio final para un asiento en un tramo (sustituye la base del piso en ese piso)."""

    _name = "route.seat.fare"
    _description = "Precio de asiento en tramo de ruta"
    _order = "route_line_id, seat_id"

    _sql_constraints = [
        (
            "route_seat_fare_seat_uniq",
            "UNIQUE(route_line_id, seat_id)",
            "Cada asiento solo puede tener una excepción de precio por tramo de ruta.",
        )
    ]

    route_line_id = fields.Many2one("route.line", string="Tramo de ruta", required=True, ondelete="cascade", index=True)
    route_id = fields.Many2one(
        "route.route",
        string="Ruta",
        related="route_line_id.route_id",
        store=True,
    )
    seat_id = fields.Many2one("bus.seat.layout", string="Asiento", required=True, ondelete="cascade", index=True)
    amount = fields.Float(
        string="Precio final",
        required=True,
        help="Reemplaza el precio base del piso al que pertenece el asiento, para este tramo.",
    )
    name = fields.Char(compute="_compute_name", string="Descripción", store=True)

    @api.depends("route_line_id", "seat_id")
    def _compute_name(self):
        for rec in self:
            p = rec.route_line_id
            s = rec.seat_id
            if p and s:
                rec.name = f"{p.display_name} / {s.name or s.id}"
            else:
                rec.name = ""

    @api.constrains("seat_id", "route_line_id")
    def _check_seat_belongs_to_route_bus(self):
        for rec in self:
            route = rec.route_line_id.route_id
            bus = route.bus_id if route else False
            if not bus or not rec.seat_id:
                continue
            if rec.seat_id.bus_type_id != bus:
                raise ValidationError("El asiento no pertenece al tipo de bus de esta ruta.")


class RouteLine(models.Model):
    _inherit = "route.line"

    price_first_floor = fields.Float(
        string="Precio 1.er piso",
        default=0.0,
        required=True,
        help="Tarifa piso 1.",
    )
    price_second_floor = fields.Float(
        string="Precio 2.º piso",
        default=0.0,
        required=True,
        help="Tarifa piso 2.",
    )
    route_bus_id = fields.Many2one(
        "bus.type",
        string="Bus (ruta)",
        related="route_id.bus_id",
        store=False,
    )
    route_seat_fare_line_ids = fields.One2many(
        "route.seat.fare", "route_line_id", string="Excepciones de precio por asiento"
    )
    route_tariff_malla_interactiva = fields.Char(
        string="Malla de asientos y tarifas",
        default="",
        help="Campo técnico para el widget de malla con tarifas.",
    )
    route_has_seatmap_template = fields.Boolean(
        string="Tiene plantilla de malla en el bus de la ruta",
        compute="_compute_route_has_seatmap_template",
        help="Técnico: evita expresiones invisible con cadena route_id.bus_id en el cliente.",
    )

    @api.depends("route_id", "route_id.bus_id", "route_id.bus_id.seatmap_template_id")
    def _compute_route_has_seatmap_template(self):
        for line in self:
            bus = line.route_id.bus_id if line.route_id else False
            tpl = bus.seatmap_template_id if bus else False
            line.route_has_seatmap_template = bool(tpl)

    @api.model
    def malla_tariffs_load_data(self, route_line_id):
        """JSON para el widget OWL: mismas celdas que la plantilla + fare_label en asientos."""
        line = self.browse(int(route_line_id))
        if not line.exists():
            return {"template_id": None, "cells": [], "numbering_mode": "numeric"}
        route = line.route_id
        bus = route.bus_id if route else False
        tpl = bus.seatmap_template_id if bus else False
        if not tpl:
            return {"template_id": None, "cells": [], "numbering_mode": "numeric"}
        data = dict(tpl.get_seatmap_editor_data())
        seat_by_cell = {}
        if bus:
            for seat in bus.seat_layout_ids:
                cid = seat.seatmap_template_cell_id.id if seat.seatmap_template_cell_id else False
                if cid:
                    seat_by_cell[cid] = seat
        cells_out = []
        for cell in data.get("cells") or []:
            cell = dict(cell)
            if cell.get("type") == "seat" and not cell.get("stair_continuation"):
                cid = cell.get("id")
                seat = seat_by_cell.get(cid) if cid else None
                if seat:
                    cell["fare_label"] = f"{line.get_seat_fare(seat):.2f}"
                else:
                    fl = int(cell.get("floor") or 1)
                    price = line.price_second_floor if fl >= 2 else line.price_first_floor
                    cell["fare_label"] = f"{float(price or 0.0):.2f}"
            cells_out.append(cell)
        data["cells"] = cells_out
        data["route_line_id"] = line.id
        return data

    def set_seat_fare_for_template_cell(self, template_cell_id=None, amount=None):
        """Crea o actualiza route.seat.fare para el asiento que corresponde a una celda de plantilla."""
        self.ensure_one()
        if template_cell_id is None or amount is None:
            raise UserError(_("Faltan datos para guardar la tarifa del asiento."))
        if self.route_id.state in ("confirm", "cancel"):
            raise UserError(_("No puede cambiar tarifas por asiento cuando la ruta está confirmada o cancelada."))
        cid = int(template_cell_id)
        amount = float(amount)
        if amount < 0:
            raise UserError(_("El precio debe ser mayor o igual que 0."))
        route = self.route_id
        bus = route.bus_id if route else False
        if not bus:
            raise UserError(_("La ruta debe tener un tipo de bus asignado."))
        seat = self.env["bus.seat.layout"].search(
            [
                ("bus_type_id", "=", bus.id),
                ("seatmap_template_cell_id", "=", cid),
            ],
            limit=1,
        )
        if not seat:
            raise UserError(
                _(
                    "No hay asiento generado para esa celda. Confirme el tipo de bus con la plantilla para crear los asientos."
                )
            )
        Fare = self.env["route.seat.fare"]
        fare = Fare.search(
            [
                ("route_line_id", "=", self.id),
                ("seat_id", "=", seat.id),
            ],
            limit=1,
        )
        if fare:
            fare.amount = amount
        else:
            Fare.create(
                {
                    "route_line_id": self.id,
                    "seat_id": seat.id,
                    "amount": amount,
                }
            )
        return True

    @api.model_create_multi
    def create(self, vals_list):
        norm = []
        for vals in vals_list:
            v = self._normalise_pricing_values(vals)
            a = float(v.get("price_first_floor", 0) or 0.0)
            b = float(v.get("price_second_floor", 0) or 0.0)
            v["price"] = (a + b) / 2.0
            norm.append(v)
        return super().create(norm)

    def write(self, vals):
        if self.env.context.get("skip_route_line_price_rebalance"):
            return super().write(vals)
        merged = self._normalise_pricing_values(dict(vals))
        res = super().write(merged)
        if any(k in merged for k in ("price_first_floor", "price_second_floor", "price")):
            self._rebalance_legacy_price()
        return res

    @api.model
    def _normalise_pricing_values(self, vals):
        vals = dict(vals)
        p, f1, f2 = vals.get("price"), vals.get("price_first_floor"), vals.get("price_second_floor")
        if p is not None and f1 is None and f2 is None:
            p0 = float(p or 0.0)
            vals["price_first_floor"] = p0
            vals["price_second_floor"] = p0
        return vals

    def _rebalance_legacy_price(self):
        for line in self:
            mid = (line.price_first_floor + line.price_second_floor) / 2.0
            if abs((line.price or 0) - mid) < 0.00001:
                continue
            line.with_context(
                skip_route_line_price_rebalance=True,
            ).write({"price": mid})

    def get_seat_fare(self, seat):
        self.ensure_one()
        if seat in (False, None):
            return 0.0
        seat_model = self.env["bus.seat.layout"]
        if isinstance(seat, int):
            seat_rec = seat_model.browse(seat)
        elif not seat:
            return 0.0
        else:
            seat_rec = seat[0] if len(seat) == 1 else False
        if not seat_rec:
            return 0.0
        override = self.env["route.seat.fare"].search(
            [
                ("route_line_id", "=", self.id),
                ("seat_id", "=", seat_rec.id),
            ],
            limit=1,
        )
        if override:
            return float(override.amount)
        fl = int(seat_rec.layout_floor or 1)
        if fl < 1:
            fl = 1
        if fl >= 2:
            return float(self.price_second_floor)
        return float(self.price_first_floor)

    @api.model
    def kiosk_sum_journey_fare_for_seat(self, journey_route_lines, seat):
        """Suma tarifas por tramo para un asiento (API kiosco / mismo criterio que la malla por tramo)."""
        Seat = self.env["bus.seat.layout"]
        seat_rec = seat if getattr(seat, "_name", None) == "bus.seat.layout" else Seat.browse(seat)
        if not journey_route_lines or not seat_rec:
            return 0.0
        lines = journey_route_lines
        if not hasattr(lines, "get_seat_fare"):
            lines = self.env["route.line"].browse([x.id for x in journey_route_lines if getattr(x, "id", False)])
        return round(
            sum(line.get_seat_fare(seat_rec) for line in lines),
            2,
        )
