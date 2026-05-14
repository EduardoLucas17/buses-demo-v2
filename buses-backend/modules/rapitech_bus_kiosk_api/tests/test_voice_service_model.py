# -*- coding: utf-8 -*-
"""Smoke del modelo abstracto del voice planner del kiosco."""

from odoo.tests.common import TransactionCase


class TestKioskVoiceServiceModel(TransactionCase):
    def test_model_registered(self):
        self.assertIn(
            "rapitech.kiosk.voice.service",
            self.env.registry,
        )

    def test_is_abstract(self):
        model = self.env["rapitech.kiosk.voice.service"]
        self.assertTrue(model._abstract)

    def test_plan_voice_turn_exists(self):
        # Entry point público que el kiosco llama vía HTTP.
        model = self.env["rapitech.kiosk.voice.service"]
        self.assertTrue(hasattr(model, "plan_voice_turn"))


class TestKioskApiController(TransactionCase):
    def test_controller_importable(self):
        # El import del controller del kiosco no debe romper — si
        # `rapitech.kiosk.service` no existiera (dep faltante) esto
        # truena en el arranque y ningún endpoint responde.
        from odoo.addons.rapitech_bus_kiosk_api.controllers import (
            rapitech_kiosk_controller,
        )

        self.assertTrue(
            hasattr(
                rapitech_kiosk_controller,
                "RapitechBusKioskController",
            )
        )
