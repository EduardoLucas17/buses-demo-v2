# -*- coding: utf-8 -*-
##############################################################################
#
#    OpenERP, Open Source Management Solution
#    Copyright (C) 2015 DevIntelle Consulting Service Pvt.Ltd (<http://www.devintellecs.com>).
#
#    For Module Support : devintelle@gmail.com  or Skype : devintelle
#
##############################################################################

from odoo import _, api, fields, models
from odoo.exceptions import UserError


class RouteRoute(models.Model):
    _name = "route.route"
    _rec_name = "name"
    _description = "Route"
    _order = "id desc"
    _inherit = ["mail.thread", "mail.activity.mixin"]

    name = fields.Char(string="Name", tracking=True)
    bus_id = fields.Many2one(
        "bus.type", string="Bus", tracking=True, domain="[('id', 'not in', bus_ids_already_assigned)]"
    )
    seatmap_template_id = fields.Many2one(
        related="bus_id.seatmap_template_id",
        string="Plantilla de mapa del bus",
        readonly=True,
        help="La misma plantilla publicada asignada al tipo de bus de esta ruta.",
    )
    seatmap_geometry_preview_html = fields.Html(
        string="Vista previa de la malla del bus",
        related="seatmap_template_id.layout_preview_html",
        readonly=True,
        sanitize=False,
        help="Misma vista que en Configuración → Plantillas de mapa de asientos (solo geometría).",
    )
    boarding_point = fields.Many2one("bus.point", string="Boarding Point", tracking=True)
    drop_point = fields.Many2one("bus.point", string="Dropping Point", tracking=True)
    start_time = fields.Float(string="Start Time", tracking=True)
    end_time = fields.Float(string="End Time", tracking=True)
    route_ids = fields.One2many("route.line", "route_id", string="Route Lines")
    bus_type_id = fields.Many2one("fleet.vehicle.model.category", string="Bus Type")
    trip_days = fields.Integer(string="Trip Days", tracking=True)

    duration = fields.Char(string="Duration", compute="_compute_duration", store=True)

    state = fields.Selection(
        [("draft", "Draft"), ("confirm", "Confirm"), ("cancel", "Cancel")],
        default="draft",
        string="Status",
        tracking=True,
    )
    bus_ids_already_assigned = fields.Many2many(
        "bus.type", compute="_compute_assigned_buses", string="Already Assigned Buses"
    )

    @api.depends("bus_id")
    def _compute_assigned_buses(self):
        all_assigned = self.env["route.route"].search([]).mapped("bus_id.id")
        for rec in self:
            rec.bus_ids_already_assigned = [
                (6, 0, list(set(all_assigned) - set([rec.bus_id.id])) if rec.bus_id else all_assigned)
            ]

    def action_move_confirm(self):
        self.state = "confirm"

    def action_move_cancel(self):
        self.state = "cancel"

    def action_move_draft(self):
        self.state = "draft"

    #  when confirm the route then after not delete the route

    def unlink(self):
        for record in self:
            if record.state == "confirm":
                raise UserError("You cannot delete a route in Confirm state.")
        return super(RouteRoute, self).unlink()

    @api.onchange("bus_id")
    def _onchange_fleet_vehicle_id(self):
        if self.bus_id:
            self.bus_type_id = self.bus_id.bus_type.id
        else:
            self.bus_type_id = False

    @api.depends("start_time", "end_time", "trip_days")
    def _compute_duration(self):
        for rec in self:
            if rec.start_time is not None and rec.end_time is not None:
                start = rec.start_time
                end = rec.end_time
                days = rec.trip_days or 0

                # Adjust for overnight times
                if end < start:
                    end += 24

                # Total hours from start to end
                duration_hours = end - start

                # Add full days as 24 hours each (excluding the current day)
                if days > 0:
                    duration_hours += (days - 1) * 24

                total_minutes = round(duration_hours * 60)
                hours = total_minutes // 60
                minutes = total_minutes % 60

                rec.duration = f"{hours:02d}h,{minutes:02d}m"
            else:
                rec.duration = ""


class RouteLine(models.Model):
    _name = "route.line"
    _description = "Route Line"

    route_id = fields.Many2one("route.route", string="Route")
    from_point = fields.Many2one("bus.point", string="From")
    to_point = fields.Many2one("bus.point", string="To")
    start_time = fields.Float(string="Start Time")
    end_time = fields.Float(string="End Time")
    price = fields.Float(string="Price")

    def action_book_bus(self):
        return {
            "type": "ir.actions.act_window",
            "name": "Book Bus Ticket",
            "res_model": "bus.ticket.wizard",
            "view_mode": "form",
            "target": "new",
            "context": {
                "default_route_id": self.route_id.id,
                "bus_type": self.route_id.bus_type_id.id,
            },
        }

    def action_open_route_seatmap_tariffs(self):
        """Abre un cuadro de diálogo amplio con la malla de la plantilla y tarifas del tramo."""
        self.ensure_one()
        if not self.id:
            raise UserError(_("Guarde la ruta para que el tramo tenga identificador y pueda mostrarse el mapa."))
        view = self.env.ref("dev_bus_booking_management_system.view_route_line_seatmap_tariffs_form")
        return {
            "type": "ir.actions.act_window",
            "name": _("Mapa de asientos y tarifas del tramo"),
            "res_model": "route.line",
            "res_id": self.id,
            "view_mode": "form",
            "views": [(view.id, "form")],
            "target": "new",
            "context": dict(
                self.env.context,
                dialog_size="extra-large",
            ),
        }
