# -*- coding: utf-8 -*-
from odoo import fields, models
from odoo.exceptions import UserError

ROW_LAYOUT_WIZ = [
    ("2-2", "2 + 2 "),
    ("2-1", "2 + 1 "),
    ("1-2", "1 + 2 "),
    ("1-1", "1 + 1 "),
]


def _left_right_seats(code):
    parts = (code or "2-2").split("-")
    if len(parts) < 2:
        return 2, 2
    try:
        return int(parts[0]), int(parts[1])
    except (ValueError, IndexError):
        return 2, 2


def _build_row_commands(floor, row, left, right, use_tv_in_passage):
    width = left + 1 + right
    out = []
    for col in range(width):
        if col == left:
            if use_tv_in_passage:
                out.append(
                    (
                        0,
                        0,
                        {
                            "floor": floor,
                            "row_index": row,
                            "column_index": col,
                            "cell_type": "television",
                        },
                    )
                )
            else:
                out.append(
                    (
                        0,
                        0,
                        {
                            "floor": floor,
                            "row_index": row,
                            "column_index": col,
                            "cell_type": "aisle",
                        },
                    )
                )
            continue
        is_left_block = col < left
        is_right_block = col > left
        is_window = (is_left_block and col == 0) or (is_right_block and col == width - 1)
        is_aisle = (is_left_block and col == left - 1) or (is_right_block and col == left + 1)
        if is_window and is_aisle:
            # 2+1, 1+2, 1+1, etc.: un solo asiento en un bloque no puede ser ventana y
            # pasillo a la vez; priorizamos marcar ventana (lado cristal) para el precio/UI.
            is_aisle = False
        out.append(
            (
                0,
                0,
                {
                    "floor": floor,
                    "row_index": row,
                    "column_index": col,
                    "cell_type": "seat",
                    "is_window_side": is_window,
                    "is_aisle_side": is_aisle,
                },
            )
        )
    return out


def _build_floor(floor, n_rows, layout_code, television_first_row_passage):
    left, right = _left_right_seats(layout_code)
    if left < 1 or right < 1:
        raise UserError("El diseño de fila debe tener al menos un asiento a cada lado del pasillo.")
    all_cmds = []
    for row in range(n_rows):
        tv = bool(television_first_row_passage and floor == 2 and row == 0)
        all_cmds += _build_row_commands(floor, row, left, right, tv)
    return all_cmds


class BusSeatmapLayoutWizard(models.TransientModel):
    _name = "bus.seatmap.layout.wizard"
    _description = "Asistente de malla de plantilla de asientos"

    template_id = fields.Many2one("bus.seatmap.template", string="Plantilla", required=True)
    floor_mode = fields.Selection(
        [("1", "Una sola planta"), ("2", "Dos plantas")],
        string="Planta",
        default="2",
        required=True,
    )
    clear_existing = fields.Boolean(
        string="Borrar celdas actuales y sustituir",
        default=True,
    )
    rows_single = fields.Integer(string="Número de filas (una sola planta)", default=6)
    row_layout_single = fields.Selection(ROW_LAYOUT_WIZ, string="Diseño (una planta)", default="2-2")
    rows_floor1 = fields.Integer(string="Filas 1.º piso", default=4)
    rows_floor2 = fields.Integer(string="Filas 2.º piso", default=3)
    row_layout_floor1 = fields.Selection(ROW_LAYOUT_WIZ, string="Diseño 1.º piso", default="2-1")
    row_layout_floor2 = fields.Selection(ROW_LAYOUT_WIZ, string="Diseño 2.º piso", default="2-2")
    television_in_passage = fields.Boolean(
        string="Monitor en pasillo (1.ª fila 2.º piso)",
        default=True,
        help="Sustituye el pasillo central de la fila delantera del 2.º piso por una celda de tipo pantalla, similar al kiosco.",
    )

    def action_apply(self):
        self.ensure_one()
        t = self.template_id
        if not t:
            raise UserError("Falta la plantilla.")
        if t.state != "draft":
            raise UserError(
                "Solo puede generar la malla cuando la plantilla está en borrador. "
                "Pásela a borrador desde la ficha de la plantilla."
            )
        if self.clear_existing:
            t.cell_ids.unlink()
        if self.floor_mode == "1":
            if (self.rows_single or 0) < 1:
                raise UserError("Indique al menos una fila.")
            cmds = _build_floor(1, self.rows_single, self.row_layout_single, False)
        else:
            if (self.rows_floor1 or 0) < 1 or (self.rows_floor2 or 0) < 1:
                raise UserError("Con dos plantas indique al menos una fila en cada piso.")
            cmds = []
            cmds += _build_floor(2, self.rows_floor2, self.row_layout_floor2, self.television_in_passage)
            cmds += _build_floor(1, self.rows_floor1, self.row_layout_floor1, False)
        for _op, _z, v in cmds:
            v["template_id"] = t.id
        t.write({"cell_ids": cmds})
        return {
            "type": "ir.actions.act_window",
            "res_model": "bus.seatmap.template",
            "res_id": t.id,
            "view_mode": "form",
            "target": "current",
        }
