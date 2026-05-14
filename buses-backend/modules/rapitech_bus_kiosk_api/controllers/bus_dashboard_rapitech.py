# -*- coding: utf-8 -*-

"""La respuesta JSON de `/bus/layout` (pisos, `layout_floor`) vive en ``dev_bus``.

Aquí solo se reexpone la ruta por si este addon es el único instalado junto al core.
"""

from odoo import http
from odoo.addons.dev_bus_booking_management_system.controller.bus_dashboard import ProjectFilter


class RapitechBusDashboard(ProjectFilter):
    @http.route("/bus/layout", auth="public", type="json")
    def get_bus_layout_data(self, **kw):
        return super().get_bus_layout_data(**kw)
