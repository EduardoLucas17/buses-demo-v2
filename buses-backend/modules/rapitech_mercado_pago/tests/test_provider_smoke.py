# -*- coding: utf-8 -*-
"""Smoke genérico del payment provider: data cargada, código registrado."""

from odoo.tests.common import TransactionCase


class TestMercadoPagoProvider(TransactionCase):
    def test_provider_record_exists(self):
        provider = self.env.ref(
            "rapitech_mercado_pago.payment_provider_rapitech_mercado_pago",
            raise_if_not_found=False,
        )
        # Si la data XML no se cargó, no hay provider registrado.
        self.assertTrue(
            provider,
            "El provider data no se cargó — revisar data/payment_provider_data.xml",
        )
        self.assertEqual(provider.code, "rapitech_mercado_pago")

    def test_code_selection_has_rapitech_mercado_pago(self):
        Provider = self.env["payment.provider"]
        codes = dict(Provider._fields["code"].selection)
        self.assertIn("rapitech_mercado_pago", codes)

    def test_module_does_not_depend_on_buses(self):
        module = self.env["ir.module.module"].search(
            [
                ("name", "=", "rapitech_mercado_pago"),
            ],
            limit=1,
        )
        self.assertTrue(module)
        dep_names = module.dependencies_id.mapped("name")
        self.assertNotIn("dev_bus_booking_management_system", dep_names)
