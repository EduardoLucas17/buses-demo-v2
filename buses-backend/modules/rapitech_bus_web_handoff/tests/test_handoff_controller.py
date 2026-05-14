# -*- coding: utf-8 -*-
"""El módulo registra un controller que consume el token firmado en
`rapitech_whatsapp_memory`. Sin HTTP real acá solo verificamos que la
pieza cargue y los hooks se registren — la vuelta completa se prueba
manualmente con un token real."""

from odoo.tests.common import TransactionCase


class TestHandoffControllerImport(TransactionCase):
    def test_controller_importable(self):
        from odoo.addons.rapitech_bus_web_handoff.controllers import (
            handoff_controller,
        )

        self.assertTrue(hasattr(handoff_controller, "RapitechBusWebHandoff"))

    def test_template_inherit_exists(self):
        view = self.env.ref(
            "rapitech_bus_web_handoff.bus_seat_template_handoff_inherit",
            raise_if_not_found=False,
        )
        self.assertTrue(view)

    def test_error_page_exists(self):
        view = self.env.ref(
            "rapitech_bus_web_handoff.handoff_error_page",
            raise_if_not_found=False,
        )
        self.assertTrue(view)
