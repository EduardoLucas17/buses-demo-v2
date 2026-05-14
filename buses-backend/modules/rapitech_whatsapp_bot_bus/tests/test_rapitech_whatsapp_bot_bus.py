# -*- coding: utf-8 -*-
from odoo.tests import tagged
from odoo.tests.common import TransactionCase


@tagged("rapitech_whatsapp_bot_bus")
class TestRapitechWhatsappBotBus(TransactionCase):
    def test_smoke(self):
        """Placeholder smoke test. Replace with real tests of the module."""
        self.assertTrue(True)
