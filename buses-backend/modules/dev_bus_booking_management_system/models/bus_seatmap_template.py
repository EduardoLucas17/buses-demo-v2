# -*- coding: utf-8 -*-
from markupsafe import Markup, escape
from odoo import _, api, fields, models
from odoo.exceptions import UserError, ValidationError

SEATMAP_TEMPLATE_PUBLISHED_BLOCKED_KEYS = frozenset(
    {"name", "numbering_mode", "company_id", "cell_ids", "malla_interactiva"}
)


CELL_TYPE_SELECTION = [
    ("seat", "Asiento"),
    ("aisle", "Pasillo"),
    ("bathroom", "Servicio higiénico"),
    ("stairs", "Escalera"),
    ("television", "Televisión / pantalla"),
    ("empty", "Vacío / hueco"),
    ("blocked", "Bloqueado"),
]


class BusSeatmapTemplate(models.Model):
    _name = "bus.seatmap.template"
    _description = "Plantilla de mapa de asientos del bus"
    _order = "name, id"
    _inherit = ["mail.thread", "mail.activity.mixin"]

    name = fields.Char(
        string="Nombre",
        required=True,
        tracking=True,
    )
    company_id = fields.Many2one(
        "res.company",
        string="Compañía",
        default=lambda s: s.env.company,
        required=True,
    )
    state = fields.Selection(
        [
            ("draft", "Borrador"),
            ("published", "Publicada"),
        ],
        string="Estado",
        default="draft",
        required=True,
        tracking=True,
    )
    numbering_mode = fields.Selection(
        [
            ("numeric", "1, 2, 3… (orden global)"),
            ("padded_numeric", "01, 02, 03… (ceros a la izquierda)"),
            ("alphanumeric", "A1, A2… (letra de fila + nº columna)"),
            ("floor_numeric", "Piso + nº (ej. 2-1, 2-2 por piso)"),
            ("grid_position", "Fila-columna en malla (ej. 3-2)"),
            ("letters_only", "A, B, C… (solo letras en orden)"),
        ],
        string="Numeración",
        default="numeric",
        required=True,
        help="Etiqueta mostrada en la malla y al confirmar el tipo de bus con plantilla.",
    )
    cell_ids = fields.One2many("bus.seatmap.template.cell", "template_id", string="Celdas de la malla", copy=True)
    bus_type_ids = fields.One2many("bus.type", "seatmap_template_id", string="Tipos de bus que usan esta plantilla")
    cell_line_count = fields.Integer(compute="_compute_cell_line_count")
    malla_interactiva = fields.Char(
        string="Editor malla (técnico)",
        default="",
        help="Reservado para el widget de colocación visual (arrastrar servicios).",
    )

    @api.depends("cell_ids")
    def _compute_cell_line_count(self):
        for rec in self:
            rec.cell_line_count = len(rec.cell_ids)

    def write(self, vals):
        for rec in self:
            if rec.state == "published" and SEATMAP_TEMPLATE_PUBLISHED_BLOCKED_KEYS.intersection(vals):
                raise ValidationError(
                    "Las plantillas publicadas no se pueden editar. "
                    "Pulse «Pasar a borrador» para modificar nombre, numeración o malla."
                )
        return super().write(vals)

    def copy(self, default=None):
        default = dict(default or {})
        default.setdefault("state", "draft")
        return super().copy(default)

    layout_preview_html = fields.Html(
        string="Vista previa de la malla",
        compute="_compute_layout_preview_html",
        sanitize=False,
    )

    @api.depends(
        "cell_ids",
        "cell_ids.floor",
        "cell_ids.row_index",
        "cell_ids.column_index",
        "cell_ids.cell_type",
        "cell_ids.label_override",
        "numbering_mode",
    )
    def _compute_layout_preview_html(self):
        for rec in self:
            rec.layout_preview_html = rec._build_layout_preview_html()

    def _build_layout_preview_html(self):
        self.ensure_one()
        cells = self.cell_ids
        if not cells:
            return Markup(
                '<div class="o_bus_seatmap_preview_empty">'
                '<p class="text-muted mb-0">Sin celdas. Use <strong>Asistente de malla</strong> para generar el dibujo o añada filas a mano.</p></div>'
            )
        seat_cells = cells.filtered(lambda c: c.cell_type == "seat")
        ordered = seat_cells.sorted(key=lambda c: (-(c.floor or 1), c.row_index, c.column_index))
        order_map = {c: i for i, c in enumerate(ordered, start=1)}
        floors = sorted(set(cells.mapped("floor")), reverse=True)
        parts = [
            '<div class="o_bus_seatmap_preview p-2 border rounded-3 bg-light">',
        ]
        for fl in floors:
            fl_cells = cells.filtered(lambda c, f=fl: c.floor == f)
            if not fl_cells:
                continue
            max_r = max(fl_cells.mapped("row_index"), default=0)
            max_c = max(fl_cells.mapped("column_index"), default=0)
            parts.append(
                f'<div class="o_bus_seatmap_floor_title fw-bold text-primary mb-1">Piso {escape(str(fl))}</div>'
            )
            parts.append(
                '<table class="o_bus_seatmap_grid table table-bordered table-sm text-center align-middle" style="table-layout:fixed;">'
            )
            for r in range(max_r + 1):
                row_cells = {c.column_index: c for c in fl_cells if c.row_index == r}
                parts.append('<tr style="min-height:38px;">')
                for c in range(max_c + 1):
                    cell = row_cells.get(c)
                    if not cell:
                        parts.append('<td class="o_bus_seatmap_empty"></td>')
                    else:
                        parts.append(
                            f'<td class="o_bus_seatmap_cell {self._cell_css_class(cell)}">'
                            f"{self._cell_label_html(cell, order_map)}</td>"
                        )
                parts.append("</tr>")
            parts.append("</table>")
        parts.append("</div>")
        return Markup("".join(parts))  # nosec B704 — HTML construido a partir de datos internos del seatmap

    def _get_seat_order_map(self):
        self.ensure_one()
        seat_cells = self.cell_ids.filtered(lambda c: c.cell_type == "seat")
        ordered = seat_cells.sorted(key=lambda c: (-(c.floor or 1), c.row_index, c.column_index))
        return {c: i for i, c in enumerate(ordered, start=1)}

    @staticmethod
    def _index_to_letters(n):
        """Índice global 1→A, 26→Z, 27→AA (estilo columnas Excel)."""
        if n is None or n < 1:
            return "?"
        s = ""
        k = n
        while k > 0:
            k, r = divmod(k - 1, 26)
            s = chr(65 + r) + s
        return s or "A"

    def _seat_index_within_floor(self, cell):
        """Orden 1..N entre asientos del mismo piso (fila, columna)."""
        self.ensure_one()
        fl = cell.floor or 1
        seats = self.cell_ids.filtered(lambda c, f=fl: c.cell_type == "seat" and (c.floor or 1) == f).sorted(
            key=lambda c: (c.row_index or 0, c.column_index or 0)
        )
        for i, c in enumerate(seats, start=1):
            if c.id == cell.id:
                return i
        return None

    def _cell_label_plain(self, cell, order_map):
        """Texto de etiqueta (misma lógica que al confirmar tipo de bus y que la vista previa HTML)."""
        letter_table = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
        t = cell.cell_type or "seat"
        if t == "seat":
            if cell.label_override:
                return str(cell.label_override)[:6]
            n = order_map.get(cell)
            mode = self.numbering_mode or "numeric"
            if mode == "numeric":
                return str(n) if n is not None else "○"
            if mode == "padded_numeric":
                if n is None:
                    return "○"
                max_n = max(order_map.values()) if order_map else n
                w = max(2, len(str(max_n)))
                return str(n).zfill(w)
            if mode == "alphanumeric":
                r = (cell.row_index or 0) % 26
                col = (cell.column_index or 0) + 1
                return f"{letter_table[r]}{col}"[:8]
            if mode == "floor_numeric":
                idx = self._seat_index_within_floor(cell)
                fl = cell.floor or 1
                return f"{fl}-{idx}" if idx is not None else "○"
            if mode == "grid_position":
                return f"{(cell.row_index or 0) + 1}-{(cell.column_index or 0) + 1}"
            if mode == "letters_only":
                if n is None:
                    return "○"
                return self._index_to_letters(n)[:6]
            return str(n) if n is not None else "○"
        if t == "aisle":
            return "·"
        if t == "television":
            return "▣"
        if t == "bathroom":
            return "WC"
        if t == "stairs":
            return "▲"
        if t == "blocked":
            return "✕"
        if t == "empty":
            return ""
        return (t or "")[:4]

    def _cell_css_class(self, cell):
        t = cell.cell_type or "seat"
        m = {
            "seat": "o_bus_c_seat",
            "aisle": "o_bus_c_aisle",
            "bathroom": "o_bus_c_bath",
            "stairs": "o_bus_c_stairs",
            "television": "o_bus_c_tv",
            "empty": "o_bus_c_empty",
            "blocked": "o_bus_c_blocked",
        }
        return m.get(t, "o_bus_c_seat")

    def _cell_label_html(self, cell, order_map=None):
        """Misma lógica que `bus.type._apply_seatmap_from_template` para nombres mostrados."""
        order_map = order_map or {}
        plain = self._cell_label_plain(cell, order_map)
        t = cell.cell_type or "seat"
        if t in ("aisle", "television", "bathroom", "stairs", "blocked", "empty"):
            if t == "empty" and not plain:
                return Markup(" ")
            if plain in ("·", "▣", "▲", "✕") or (t == "bathroom" and plain == "WC"):
                return Markup(plain)  # nosec B704 — `plain` es un símbolo hardcoded del whitelist anterior
        return escape(plain)

    def get_seatmap_editor_data(self):
        """JSON para el editor de malla (arrastrar). Llamar con orm.call(template_id, ...)."""
        self.ensure_one()
        order_map = self._get_seat_order_map()
        cells = []
        for c in self.cell_ids:
            cells.append(
                {
                    "id": c.id,
                    "floor": c.floor,
                    "row": c.row_index,
                    "col": c.column_index,
                    "type": c.cell_type,
                    "label": self._cell_label_plain(c, order_map),
                    "stair_continuation": self._cell_is_stair_continuation(c),
                }
            )
        return {
            "template_id": self.id,
            "cells": cells,
            "numbering_mode": self.numbering_mode,
        }

    _DASHBOARD_CELL_TYPE_CLASS = {
        "seat": "o_m_type_seat",
        "aisle": "o_m_type_aisle",
        "bathroom": "o_m_type_bath",
        "stairs": "o_m_type_stairs",
        "television": "o_m_type_television",
        "empty": "o_m_type_empty",
        "blocked": "o_m_type_blocked",
    }

    def build_dashboard_floor_payload(self, cells_on_floor, floor_num):
        """Replica de `BusSeatmapMallaField._buildTable` para el dashboard web portal."""
        self.ensure_one()
        floor = int(floor_num or 1)
        if not cells_on_floor:
            return {
                "floorKey": floor,
                "floorTitle": _("Piso %s") % floor,
                "tableRows": [],
            }
        max_r = max(int(c["row"]) for c in cells_on_floor)
        max_c = max(int(c["col"]) for c in cells_on_floor)
        grid = [[None] * (max_c + 1) for _ in range(max_r + 1)]
        for c in cells_on_floor:
            grid[int(c["row"])][int(c["col"])] = c

        table_rows = []
        tc = self._DASHBOARD_CELL_TYPE_CLASS
        for r, row in enumerate(grid):
            row_cells = []
            for col_idx, data in enumerate(row):
                if not data:
                    row_cells.append(
                        {
                            "f": floor,
                            "r": r,
                            "c": col_idx,
                            "data": None,
                            "wkey": "h{}{}{}".format(floor, r, col_idx),
                            "isHole": True,
                        }
                    )
                    continue
                t = data["type"]
                stair_cont = bool(data.get("stair_continuation"))
                is_seat = t == "seat" and not stair_cont
                seat_num = ""
                if is_seat:
                    seat_num = str(data.get("label") or "").strip()
                row_cells.append(
                    {
                        "f": floor,
                        "r": r,
                        "c": col_idx,
                        "data": data,
                        "wkey": "c{}{}{}".format(floor, r, col_idx),
                        "isHole": False,
                        "stairContinuation": stair_cont,
                        "isSeat": is_seat,
                        "seatNum": seat_num,
                        "cellType": t,
                        "typeClass": tc.get(t, "o_m_type_seat"),
                    }
                )
            table_rows.append({"key": "r-{}-{}".format(floor, r), "cells": row_cells})
        return {
            "floorKey": floor,
            "floorTitle": _("Piso %s") % floor,
            "tableRows": table_rows,
        }

    @api.model
    def malla_load_data(self, template_id):
        """Entrada segura para el widget ORM: un solo `template_id` (int)."""
        rec = self.browse(int(template_id))
        if not rec.exists():
            return {"template_id": None, "cells": [], "numbering_mode": "numeric"}
        return rec.get_seatmap_editor_data()

    def _aisle_column_in_row(self, floor, row):
        self.ensure_one()
        row_cells = self.cell_ids.filtered(lambda c, f=floor, r=row: c.floor == f and c.row_index == r)
        aisles = row_cells.filtered(lambda c: c.cell_type == "aisle")
        if not aisles:
            return None
        return min(aisles.mapped("column_index"))

    def _resolved_aisle_column(self, floor, row):
        """Columna del pasillo: por fila; si falta (p. ej. piso 2 sin fila `aisle`), usa moda del piso o columna central."""
        self.ensure_one()
        a = self._aisle_column_in_row(floor, row)
        if a is not None:
            return a
        fl_cells = self.cell_ids.filtered(lambda c, f=floor: c.floor == f)
        aisles = fl_cells.filtered(lambda c: c.cell_type == "aisle")
        if aisles:
            counts = {}
            for col in aisles.mapped("column_index"):
                counts[col] = counts.get(col, 0) + 1
            return max(counts.items(), key=lambda x: (x[1], -x[0]))[0]
        cols = sorted(set(fl_cells.mapped("column_index")))
        if len(cols) >= 3:
            return cols[len(cols) // 2]
        return None

    def _cell_at(self, floor, row, col):
        self.ensure_one()
        return self.cell_ids.filtered(
            lambda c, f=floor, r=row, co=col: c.floor == f and c.row_index == r and c.column_index == co
        )[:1]

    def _get_stair_anchor(self):
        self.ensure_one()
        return self.cell_ids.filtered(lambda c: c.cell_type == "stairs")

    def _stair_2x2_positions(self, floor, row, col):
        """
        Celdas 2x2 (máx. 2 columnas + pasillo) que delimitan un bloque con escalera.
        En 2+1, el lado con una sola columna se reduce a 2 celdas (1 col × 2 filas).
        """
        self.ensure_one()
        a = self._resolved_aisle_column(floor, row)
        if a is None or col == a:
            return []
        cols = sorted({c.column_index for c in self.cell_ids if c.floor == floor and c.row_index == row})
        if col not in cols:
            return []
        left = [x for x in cols if x < a]
        right = [x for x in cols if x > a]
        if col in left:
            side = left
        elif col in right:
            side = right
        else:
            return []
        if not side:
            return []
        c0, c1 = (side[0], side[1] if len(side) >= 2 else side[0])
        r_cells = self.cell_ids.filtered(lambda c, f=floor: c.floor == f)
        all_rows = sorted(set(r_cells.mapped("row_index")))

        def has_side_in_row(r_lo):
            for cc in (c0, c1) if c0 != c1 else (c0,):
                if not self._cell_at(floor, r_lo, cc):
                    return False
            return True

        # Varios pares (R, R+1) pueden contener al ancla; fijar el 2+2 mín. (R más bajo),
        # p. ej. 5,6,9,10: ancla 9 o 5 → (fila0, fila1), nunca (fila1, fila2) con más hacia atrás.
        candidates = []
        for r_lo in all_rows:
            r_hi = r_lo + 1
            if r_hi not in all_rows:
                continue
            if not (has_side_in_row(r_lo) and has_side_in_row(r_hi)):
                continue
            if row in (r_lo, r_hi):
                candidates.append((r_lo, r_hi))
        if candidates:
            r0, r1 = min(candidates, key=lambda p: p[0])
        elif row in all_rows and (row + 1) in all_rows and has_side_in_row(row) and has_side_in_row(row + 1):
            r0, r1 = row, row + 1
        elif (row - 1) in all_rows and has_side_in_row(row - 1) and has_side_in_row(row):
            r0, r1 = row - 1, row
        else:
            r0, r1 = row, row
        out = []
        seen = set()
        col_list = (c0, c1) if c0 != c1 else (c0,)
        for rr in (r0, r1):
            for cc in col_list:
                t = (floor, rr, cc)
                if t not in seen:
                    seen.add(t)
                    out.append(t)
        return out

    def _check_cell_type_against_stair_landing(self, floor, row, col, new_type):
        """Bloque 2x2: solo TV, vacío o bloq.; no asiento, pasillo, WC o segunda escalera."""
        self.ensure_one()
        if self.env.context.get("bus_cell_no_recurse"):
            return
        if new_type in ("empty", "blocked", "television"):
            return
        anchor = self._get_stair_anchor()[:1]
        if not anchor:
            return
        a = anchor[0]
        a_pos = (a.floor, a.row_index, a.column_index)
        c_pos = (floor, row, col)
        if c_pos == a_pos:
            return
        bset = {(f, r, c) for f, r, c in self._stair_2x2_positions(a.floor, a.row_index, a.column_index)}
        if c_pos not in bset:
            return
        raise ValidationError(
            "Las celdas del bloque 2x2 alrededor de la escalera solo pueden quedar "
            "vacías, bloqueadas o con televisión. No asientos, pasillo, baño ni una segunda escalera."
        )

    def _cell_is_stair_continuation(self, cell):
        """Celdas linderoas (bloqueo/vacío) que comparten con la escalera el patrón visual 2x2."""
        self.ensure_one()
        anchor = self._get_stair_anchor()[:1]
        if not anchor or not cell or cell.cell_type in ("television",):
            return False
        if cell.cell_type not in ("blocked", "empty"):
            return False
        a = anchor[0]
        a_pos = (a.floor, a.row_index, a.column_index)
        c_pos = (cell.floor, cell.row_index, cell.column_index)
        if c_pos == a_pos:
            return False
        bset = {(f, r, c) for f, r, c in self._stair_2x2_positions(a.floor, a.row_index, a.column_index)}
        return c_pos in bset

    def _clear_stair_2x2_others(self, floor, row, col):
        """Limpia las celdas anejas (no la de escalera) al quitar o mover la escalera."""
        self.ensure_one()
        for f, r, c in self._stair_2x2_positions(floor, row, col):
            if (f, r, c) == (floor, row, col):
                continue
            crec = self._cell_at(f, r, c)
            if crec:
                crec.with_context(bus_cell_no_recurse=True).write(
                    {
                        "cell_type": "empty",
                        "is_window_side": False,
                        "is_aisle_side": False,
                    }
                )

    def _apply_stair_2x2_block(self, anchor):
        """Bloquea 2x2: la escalera ancla; el resto en bloq. salvo celdas TV."""
        self.ensure_one()
        if not anchor or anchor.template_id.id != self.id or anchor.cell_type != "stairs":
            return
        f, r, c = anchor.floor, anchor.row_index, anchor.column_index
        for ff, rr, cc in self._stair_2x2_positions(f, r, c):
            if (ff, rr, cc) == (f, r, c):
                continue
            crec = self._cell_at(ff, rr, cc)
            if not crec:
                self.env["bus.seatmap.template.cell"].with_context(bus_cell_no_recurse=True).create(
                    {
                        "template_id": self.id,
                        "floor": ff,
                        "row_index": rr,
                        "column_index": cc,
                        "cell_type": "blocked",
                        "is_window_side": False,
                        "is_aisle_side": False,
                    }
                )
            elif crec.cell_type == "television":
                continue
            else:
                crec.with_context(bus_cell_no_recurse=True).write(
                    {
                        "cell_type": "blocked",
                        "is_window_side": False,
                        "is_aisle_side": False,
                    }
                )

    def action_open_layout_wizard(self):
        self.ensure_one()
        if self.state != "draft":
            raise UserError(
                "El asistente de malla solo está disponible en borrador. "
                "Pase la plantilla a borrador para poder usarlo."
            )
        return {
            "name": "Asistente de malla",
            "type": "ir.actions.act_window",
            "res_model": "bus.seatmap.layout.wizard",
            "view_mode": "form",
            "target": "new",
            "context": {
                "default_template_id": self.id,
            },
        }

    def action_publish(self):
        self.write({"state": "published"})

    def action_set_draft(self):
        self.write({"state": "draft"})

    def _validate_staircase_uniqueness(self):
        for rec in self:
            stairs = rec.cell_ids.filtered(lambda c: c.cell_type == "stairs")
            if len(stairs) > 1:
                raise ValidationError("Solo puede haber una celda de tipo escalera en la plantilla.")


class BusSeatmapTemplateCell(models.Model):
    _name = "bus.seatmap.template.cell"
    _description = "Celda en plantilla de mapa de bus (asiento, pasillo, servicios, etc.)"
    _order = "floor, row_index, column_index, id"

    def _raise_if_template_published(self):
        for rec in self:
            if rec.template_id.state == "published":
                raise ValidationError(
                    "No se pueden cambiar celdas de una plantilla publicada. "
                    "Use «Pasar a borrador» en la plantilla para editar."
                )

    _sql_constraints = [
        (
            "template_cell_unique_pos",
            "UNIQUE(template_id, floor, row_index, column_index)",
            "Solo puede existir una celda por piso, fila y columna en la plantilla.",
        )
    ]

    template_id = fields.Many2one(
        "bus.seatmap.template",
        string="Plantilla",
        required=True,
        ondelete="cascade",
        index=True,
    )
    company_id = fields.Many2one(
        related="template_id.company_id",
        string="Compañía",
        store=True,
    )
    floor = fields.Integer(string="Piso", default=1, required=True)
    row_index = fields.Integer(string="Fila", default=0, required=True)
    column_index = fields.Integer(string="Columna", default=0, required=True)
    cell_type = fields.Selection(
        CELL_TYPE_SELECTION,
        string="Tipo de celda",
        default="seat",
        required=True,
    )
    label_override = fields.Char(
        string="Etiqueta especial",
        help="Si se informa, sustituye la numeración generada al mostrar el asiento o elemento.",
    )
    is_window_side = fields.Boolean(
        string="Lado ventana",
        help="Aplicable principalmente a asientos.",
    )
    is_aisle_side = fields.Boolean(
        string="Lado pasillo",
        help="Aplicable principalmente a asientos.",
    )
    promotion_text = fields.Char(
        string="Texto de promoción (solo visual)",
    )
    display_label = fields.Char(
        string="Nº / etiqueta",
        compute="_compute_display_label",
    )

    @api.depends(
        "template_id",
        "template_id.numbering_mode",
        "template_id.cell_ids",
        "template_id.cell_ids.cell_type",
        "template_id.cell_ids.floor",
        "template_id.cell_ids.row_index",
        "template_id.cell_ids.column_index",
        "template_id.cell_ids.label_override",
        "cell_type",
        "floor",
        "row_index",
        "column_index",
        "label_override",
    )
    def _compute_display_label(self):
        for cell in self:
            t = cell.template_id
            if not t:
                cell.display_label = ""
            else:
                order_map = t._get_seat_order_map()
                cell.display_label = t._cell_label_plain(cell, order_map)

    @api.constrains("is_window_side", "is_aisle_side", "cell_type")
    def _check_window_aisle(self):
        for rec in self:
            if rec.cell_type != "seat":
                continue
            if rec.is_window_side and rec.is_aisle_side:
                raise ValidationError("Un asiento no puede ser a la vez ventana y pasillo en la misma celda.")

    @api.constrains("floor", "cell_type", "row_index", "column_index", "template_id")
    def _check_stair_rules(self):
        for rec in self:
            if rec.cell_type == "stairs" and rec.floor != 2:
                raise ValidationError("La escalera solo puede definirse en el segundo piso (piso 2).")

    @api.model_create_multi
    def create(self, vals_list):
        for vals in vals_list:
            template_id = vals.get("template_id")
            if template_id:
                tpl = self.env["bus.seatmap.template"].browse(template_id)
                if tpl.exists():
                    if tpl.state == "published":
                        raise ValidationError(
                            "No se pueden añadir celdas a una plantilla publicada. "
                            "Use «Pasar a borrador» en la plantilla."
                        )
                    ct = vals.get("cell_type") or "seat"
                    tpl._check_cell_type_against_stair_landing(
                        vals.get("floor", 0),
                        vals.get("row_index", 0),
                        vals.get("column_index", 0),
                        ct,
                    )
        cells = super().create(vals_list)
        for tpl in cells.mapped("template_id"):
            tpl._validate_staircase_uniqueness()
        for c in cells.filtered(lambda x: x.cell_type == "stairs"):
            c.template_id._apply_stair_2x2_block(c)
        return cells

    def write(self, vals):
        self._raise_if_template_published()
        if self.env.context.get("bus_cell_no_recurse"):
            return super().write(vals)
        for rec in self:
            if rec.cell_type == "stairs" and vals.get("cell_type") is not None and vals.get("cell_type") != "stairs":
                rec.template_id._clear_stair_2x2_others(rec.floor, rec.row_index, rec.column_index)
        if "cell_type" in vals and vals.get("cell_type") is not None:
            nxt = vals["cell_type"]
            for rec in self:
                rec.template_id._check_cell_type_against_stair_landing(rec.floor, rec.row_index, rec.column_index, nxt)
        parents_before = self.mapped("template_id")
        res = super().write(vals)
        to_clear = self.filtered(lambda c: c.cell_type != "seat" and (c.is_window_side or c.is_aisle_side))
        if to_clear:
            to_clear.with_context(bus_cell_no_recurse=True).write({"is_window_side": False, "is_aisle_side": False})
        parents = parents_before | self.mapped("template_id")
        parents._validate_staircase_uniqueness()
        for rec in self:
            if rec.cell_type == "stairs":
                rec.template_id._apply_stair_2x2_block(rec)
        return res

    def unlink(self):
        """Por defecto no borrar filas: vaciar la celda para que la malla siga editable."""
        if not self.env.context.get("bus_force_cell_unlink"):
            self._raise_if_template_published()
        if self.env.context.get("bus_force_cell_unlink"):
            for rec in self.filtered(lambda c: c.cell_type == "stairs"):
                rec.template_id._clear_stair_2x2_others(rec.floor, rec.row_index, rec.column_index)
            parents = self.mapped("template_id")
            res = super().unlink()
            parents._validate_staircase_uniqueness()
            return res
        parents = self.mapped("template_id")
        for rec in self.filtered(lambda c: c.cell_type == "stairs"):
            rec.template_id._clear_stair_2x2_others(rec.floor, rec.row_index, rec.column_index)
        self.with_context(bus_cell_no_recurse=True).write(
            {
                "cell_type": "empty",
                "is_window_side": False,
                "is_aisle_side": False,
            }
        )
        parents._validate_staircase_uniqueness()
        return True


def kiosk_split_row_seats(template, floor_num, row_num, row_seats):
    """Divide `bus.seat.layout` en bloques izquierda/derecha del pasillo.

    Usa la misma regla que la malla OWL (`_resolved_aisle_column`). Si no hay plantilla o
    no hay pasillo en la fila, parte por la mitad por orden de columna.

    :param template: ``bus.seatmap.template`` o recordset vacío.
    """
    ordered = sorted(
        row_seats,
        key=lambda s: (
            s.seatmap_template_cell_id.column_index if s.seatmap_template_cell_id else ord((s.column or "A")[:1])
        ),
    )
    if template and template.exists():
        aisle_col = template._resolved_aisle_column(floor_num, row_num)
        if aisle_col is not None:
            left, right = [], []
            for s in ordered:
                cell = s.seatmap_template_cell_id
                ix = cell.column_index if cell else None
                if ix is None:
                    left.append(s)
                elif ix < aisle_col:
                    left.append(s)
                elif ix > aisle_col:
                    right.append(s)
            if left or right:
                return left, right
    mid = (len(ordered) + 1) // 2
    return ordered[:mid], ordered[mid:]
