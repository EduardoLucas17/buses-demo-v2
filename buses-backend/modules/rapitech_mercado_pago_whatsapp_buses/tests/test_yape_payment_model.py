# -*- coding: utf-8 -*-
"""Auditoría de intentos Yape por WhatsApp — smoke del modelo."""

from odoo.tests.common import TransactionCase


class TestWhatsappYapePayment(TransactionCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.Yape = cls.env["rapitech.whatsapp.yape.payment"]

    def test_create_minimal(self):
        record = self.Yape.sudo().create(
            {
                "company_id": self.env.company.id,
                "remote_contact": "51999@s.whatsapp.net",
                "fingerprint": "fp-smoke-1",
                "amount": 45.0,
                "currency_name": "PEN",
                "payment_state": "pending",
            }
        )
        self.assertTrue(record.id)
        self.assertEqual(record.payment_state, "pending")

    def test_payment_state_selection(self):
        codes = dict(self.Yape._fields["payment_state"].selection)
        for expected in ("pending", "approved", "rejected"):
            self.assertIn(expected, codes)

    def test_module_renamed_cleanly(self):
        legacy = self.env["ir.module.module"].search(
            [
                ("name", "=", "rapitech_mercado_pago_whatsapp"),
            ]
        )
        # El nombre viejo no debe seguir en la DB — si estuviera,
        # habría duplicados de registros.
        self.assertFalse(legacy)
