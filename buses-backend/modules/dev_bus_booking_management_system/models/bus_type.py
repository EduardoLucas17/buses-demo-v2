# -*- coding: utf-8 -*-
##############################################################################
#
#    OpenERP, Open Source Management Solution
#    Copyright (C) 2015 DevIntelle Consulting Service Pvt.Ltd (<http://www.devintellecs.com>).
#
#    For Module Support : devintelle@gmail.com  or Skype : devintelle
#
##############################################################################

from odoo import api, fields, models
from odoo.exceptions import ValidationError


class BusType(models.Model):
    _name = "bus.type"
    _description = "Bus Type"
    _inherit = ["mail.thread", "mail.activity.mixin"]
    _rec_name = "fleet_vehicle_id"

    fleet_vehicle_id = fields.Many2one("fleet.vehicle", string="Name", tracking=True)
    bus_type = fields.Many2one("fleet.vehicle.model.category", string="Bus Type")
    # name = fields.Char(string='Name', required=True)
    row_layout = fields.Selection(
        [
            ("2-2", "2-2"),
            ("1-1", "1-1"),
            ("2-1", "2-1"),
            ("1-2", "1-2"),
        ],
        string="Diseño filas (legado)",
        default="2-2",
        help="Solo referencia interna/API; no se configura en la ficha. Use plantilla de malla.",
    )
    total_row = fields.Integer(
        string="Total filas (legado)",
        default=0,
        help="Legado para integraciones; el mapa real viene de la plantilla.",
    )
    maximum = fields.Integer(string="Maximum Seats", compute="_compute_maximum", store=True, tracking=True)

    state = fields.Selection(
        [("draft", "Draft"), ("confirm", "Confirm")], default="draft", string="Status", tracking=True
    )
    company_id = fields.Many2one("res.company", string="Company", default=lambda self: self.env.user.company_id.id)
    user_id = fields.Many2one("res.users", string="User", default=lambda self: self.env.user.id)
    seatmap_template_id = fields.Many2one(
        "bus.seatmap.template",
        string="Plantilla de mapa de asientos",
        ondelete="set null",
        domain="[('state', '=', 'published')]",
        help="Malla lógica del bus; varias unidades pueden reutilizar la misma plantilla. Solo plantillas publicadas.",
    )

    @api.constrains("seatmap_template_id", "company_id")
    def _check_seatmap_template_company(self):
        for rec in self:
            template = rec.seatmap_template_id
            if not template or not rec.company_id:
                continue
            if template.company_id and rec.company_id and template.company_id != rec.company_id:
                raise ValidationError("La plantilla de mapa debe ser de la misma compañía que el tipo de bus.")

    @api.depends(
        "row_layout",
        "total_row",
        "seatmap_template_id",
        "seatmap_template_id.cell_ids",
        "seatmap_template_id.cell_ids.cell_type",
    )
    def _compute_maximum(self):
        layout_map = {
            "2-2": 4,
            "1-1": 2,
            "2-1": 3,
            "1-2": 3,
        }
        for rec in self:
            if rec.seatmap_template_id:
                rec.maximum = len(rec.seatmap_template_id.cell_ids.filtered(lambda c: c.cell_type == "seat"))
                continue
            layout_value = layout_map.get(rec.row_layout or "2-2", 0)
            rec.maximum = layout_value * (rec.total_row or 0)

    @api.onchange("fleet_vehicle_id")
    def _onchange_fleet_vehicle_id(self):
        if self.fleet_vehicle_id:
            self.bus_type = self.fleet_vehicle_id.category_id
        else:
            self.bus_type = False

    seat_layout_ids = fields.One2many("bus.seat.layout", "bus_type_id", string="Seat Layout")
    layout_row_count = fields.Integer(
        string="Filas en layout",
        compute="_compute_layout_row_count",
        help="Cantidad de filas distintas según los asientos generados (plantilla); para portal/dashboard.",
    )

    @api.depends("seat_layout_ids", "seat_layout_ids.row", "total_row")
    def _compute_layout_row_count(self):
        for rec in self:
            rows = rec.seat_layout_ids.mapped("row")
            if rows:
                rec.layout_row_count = max(rows) - min(rows) + 1
            else:
                rec.layout_row_count = rec.total_row or 0

    def _apply_seatmap_from_template(self):
        """Rellena `bus.seat.layout` a partir de celdas de tipo asiento (plantilla publicada)."""
        self.ensure_one()
        template = self.seatmap_template_id
        if not template:
            return
        seat_cells = template.cell_ids.filtered(lambda c: c.cell_type == "seat")
        if not seat_cells:
            raise ValidationError("La plantilla no tiene celdas de tipo asiento.")
        ordered = seat_cells.sorted(
            key=lambda c: (
                -(c.floor or 1),
                c.row_index,
                c.column_index,
            )
        )
        letter_table = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
        order_map = template._get_seat_order_map()
        seat_commands = []
        for cell in ordered:
            if cell.label_override:
                label = cell.label_override
            else:
                label = template._cell_label_plain(cell, order_map)
            c_idx = (cell.column_index or 0) % 26
            col_letter = letter_table[c_idx]
            seat_commands.append(
                (
                    0,
                    0,
                    {
                        "name": label,
                        "row": cell.row_index,
                        "column": col_letter,
                        "layout_floor": int(cell.floor or 1),
                        "seatmap_template_cell_id": cell.id,
                    },
                )
            )
        self.seat_layout_ids = [(5, 0, 0)] + seat_commands

    def action_move_confirm(self):
        for data in self:
            if not data.seatmap_template_id:
                raise ValidationError("Debe asignar una plantilla de mapa de asientos publicada antes de confirmar.")
            data._apply_seatmap_from_template()
            data.write({"state": "confirm"})

    def kiosk_two_floors(self):
        """Hay más de un piso físico según asientos generados o celdas de plantilla."""
        self.ensure_one()
        seats = self.seat_layout_ids
        if seats:
            return max(int(s.layout_floor or 1) for s in seats) >= 2
        tpl = self.seatmap_template_id
        if tpl and tpl.cell_ids:
            floors = tpl.cell_ids.mapped("floor")
            return bool(floors) and max(floors) >= 2
        return False

    def _kiosk_parse_row_layout_sectors(self, row_layout):
        layout = row_layout or "2-2"
        parts = str(layout).split("-")
        try:
            left = int(parts[0])
            right = int(parts[1]) if len(parts) > 1 else 0
        except (ValueError, IndexError):
            left, right = 2, 2
        return left, right

    def kiosk_layout_meta_payload(self):
        """Resumen de plano para JSON del kiosco (misma fuente que la malla: plantilla + asientos)."""
        self.ensure_one()
        aisle = "between_left_and_right_blocks"
        code = self.row_layout or "2-2"
        left_n, right_n = self._kiosk_parse_row_layout_sectors(code)
        seats = self.seat_layout_ids
        tpl = self.seatmap_template_id
        row_ids = set(seats.mapped("row")) if seats else set()
        total_rows = len(row_ids) if row_ids else int(self.total_row or 0)
        fc = 1
        if seats:
            fc = max(max(int(s.layout_floor or 1) for s in seats), 1)
        elif tpl and tpl.cell_ids:
            fc = max(tpl.cell_ids.mapped("floor") or [1])
            rows_ix = tpl.cell_ids.mapped("row_index")
            total_rows = (max(rows_ix) + 1) if rows_ix else total_rows
        return {
            "floorCount": fc,
            "rowLayout": code,
            "totalRows": total_rows,
            "seatsPerRowLeft": left_n,
            "seatsPerRowRight": right_n,
            "aisle": aisle,
        }


class BusSeatLayout(models.Model):
    _name = "bus.seat.layout"
    _description = "Bus Seat Layout"

    name = fields.Char(string="Seat Name")
    row = fields.Integer(string="Row")
    column = fields.Char(string="Column")
    bus_type_id = fields.Many2one("bus.type", string="Bus Type")
