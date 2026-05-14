# -*- coding: utf-8 -*-
"""Puente MP ↔ kiosco de buses: verificamos que los métodos y el
controller estén cargados tras el rename del módulo."""

from odoo.tests.common import TransactionCase


class TestKioskMpExtension(TransactionCase):
    def test_kiosk_service_has_mp_methods(self):
        service = self.env["rapitech.kiosk.service"]
        self.assertTrue(hasattr(service, "kiosk_mercado_pago_public_config"))
        self.assertTrue(hasattr(service, "kiosk_mercado_pago_process_payment"))

    def test_controller_importable(self):
        from odoo.addons.rapitech_mercado_pago_buses.controllers import (
            rapitech_kiosk_mercado_pago,
        )

        self.assertTrue(
            hasattr(
                rapitech_kiosk_mercado_pago,
                "RapitechKioskMercadoPagoController",
            )
        )

    def test_module_declares_bus_dependency(self):
        module = self.env["ir.module.module"].search(
            [
                ("name", "=", "rapitech_mercado_pago_buses"),
            ],
            limit=1,
        )
        dep_names = module.dependencies_id.mapped("name")
        self.assertIn("rapitech_mercado_pago", dep_names)
        self.assertIn("dev_bus_booking_management_system", dep_names)
