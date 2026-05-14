# -*- coding: utf-8 -*-
from odoo import api, fields, models


class BusSeatLayout(models.Model):
    _inherit = "bus.seat.layout"

    rapitech_display_floor = fields.Integer(
        string="Planta",
        compute="_compute_rapitech_display_floor",
        help="Coincide con layout_floor de la plantilla (1 = baja, 2 = superior).",
    )

    @api.depends("layout_floor")
    def _compute_rapitech_display_floor(self):
        for seat in self:
            lf = int(seat.layout_floor or 1)
            seat.rapitech_display_floor = max(1, lf)

    layout_floor = fields.Integer(
        string="Piso",
        default=1,
        help="1 = planta baja, 2 = piso superior. Usada para la tarifa por piso de la ruta.",
    )
    seatmap_template_cell_id = fields.Many2one(
        "bus.seatmap.template.cell",
        string="Celda de plantilla",
        ondelete="set null",
        help="Celda origen al generar el bus desde la plantilla.",
    )
