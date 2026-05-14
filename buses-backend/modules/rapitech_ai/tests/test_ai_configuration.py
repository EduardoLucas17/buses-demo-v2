# -*- coding: utf-8 -*-
"""Smoke del modelo `rapitech.ai.configuration`."""

from odoo.tests.common import TransactionCase


class TestAiConfiguration(TransactionCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.Config = cls.env["rapitech.ai.configuration"]

    def test_can_create_with_minimal_fields(self):
        existing = self.Config.sudo().search([("company_id", "=", self.env.company.id)], limit=1)
        record = existing or self.Config.sudo().create(
            {
                "company_id": self.env.company.id,
                "provider": "gemini",
                "api_key": "test-key",
            }
        )
        self.assertTrue(record.id)

    def test_provider_selection_limited_to_known_providers(self):
        self.assertEqual(
            set(dict(self.Config._fields["provider"].selection)),
            {"gemini", "openai_compatible", "anthropic"},
        )

    def test_default_temperature_is_sane(self):
        record = self.Config.sudo().search(
            [("company_id", "=", self.env.company.id)], limit=1
        ) or self.Config.sudo().create(
            {
                "company_id": self.env.company.id,
                "provider": "gemini",
                "api_key": "x",
            }
        )
        self.assertGreaterEqual(record.temperature, 0.0)
        self.assertLessEqual(record.temperature, 2.0)
