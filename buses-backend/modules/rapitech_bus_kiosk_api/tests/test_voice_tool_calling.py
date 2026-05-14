# -*- coding: utf-8 -*-
"""Tests del voice planner refactorizado a tool-calling."""

import unittest
from unittest.mock import patch

from odoo.tests import tagged
from odoo.tests.common import TransactionCase

ADAPTER_MODEL = "rapitech.kiosk.voice.langgraph.adapter"


class TestKioskVoiceTools(TransactionCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.Registry = cls.env["rapitech.ai.tool.registry"]
        from odoo.addons.rapitech_bus_kiosk_api.models.rapitech_kiosk_voice_tools import (
            register_kiosk_voice_tools,
        )

        register_kiosk_voice_tools(cls.env)

    def test_frontend_tools_registered(self):
        names = {t["name"] for t in self.Registry.schemas_for("kiosk_voice")}
        for required in (
            "set_screen",
            "set_origin",
            "set_destination",
            "set_departure_date",
            "select_first_available_seats",
            "confirm_seats_with_hold",
            "go_to_payment",
        ):
            self.assertIn(required, names)

    def test_frontend_tool_dispatch_acks_without_handler(self):
        result = self.Registry.dispatch("set_screen", {"screen": "BUS_LISTING"})
        self.assertTrue(result["ok"])
        self.assertTrue(result.get("frontend"))
        self.assertEqual(result["result"]["name"], "set_screen")
        self.assertEqual(result["result"]["arguments"], {"screen": "BUS_LISTING"})

    def test_backend_aliased_tools_present(self):
        names = {t["name"] for t in self.Registry.schemas_for("kiosk_voice")}
        self.assertIn("kiosk_search_trips", names)
        self.assertIn("kiosk_get_seat_map", names)
        self.assertIn("kiosk_lookup_passenger", names)

    def test_kiosk_consumer_isolated_from_whatsapp(self):
        """Una tool registrada con consumer 'whatsapp_buses' NO debe
        aparecer cuando pedimos schemas_for('kiosk_voice'). Aislamiento
        multi-vertical."""
        from odoo.addons.rapitech_bot_bus_booking.models.rapitech_kiosk_tools import (
            register_kiosk_tools,
        )

        register_kiosk_tools(self.env)
        kiosk_names = {t["name"] for t in self.Registry.schemas_for("kiosk_voice")}
        whatsapp_names = {t["name"] for t in self.Registry.schemas_for("whatsapp_buses")}
        # search_trips (sin prefijo) es del canal WhatsApp
        self.assertIn("search_trips", whatsapp_names)
        self.assertNotIn("search_trips", kiosk_names)
        # set_screen es del kiosko
        self.assertIn("set_screen", kiosk_names)
        self.assertNotIn("set_screen", whatsapp_names)


@tagged("post_install", "-at_install")
class TestPlanVoiceTurnIntegration(TransactionCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        # plan_voice_turn delega al adapter de rapitech_kiosk_bot_bus.
        # @tagged("post_install") asegura que TODOS los módulos están cargados
        # antes de correr este test. Si por algún motivo no está, skip.
        if ADAPTER_MODEL not in cls.env:
            raise unittest.SkipTest(f"{ADAPTER_MODEL} no instalado (requiere rapitech_kiosk_bot_bus)")
        cls.VoiceService = cls.env["rapitech.kiosk.voice.service"]
        AI = cls.env["rapitech.ai.configuration"]
        existing = AI.sudo().search([("company_id", "=", cls.env.company.id)], limit=1)
        cls.ai = existing or AI.sudo().create(
            {
                "company_id": cls.env.company.id,
                "provider": "gemini",
                "api_key": "test",
            }
        )

    def _mock_llm(self, *responses):
        """Mockea generate_with_tools devolviendo los responses en orden."""
        # `side_effect` con iterable: Mock devuelve cada item por llamada;
        # tras agotar, levanta StopIteration. Para tests de loop infinito
        # repetimos el último con `itertools.cycle`.
        import itertools

        return patch.object(
            type(self.ai),
            "generate_with_tools",
            side_effect=itertools.chain(responses, itertools.repeat(responses[-1])),
        )

    def test_plan_returns_message_and_actions_from_frontend_tools(self):
        responses = [
            {
                "text": "Te llevo a la pantalla de búsqueda.",
                "tool_calls": [
                    {"id": "c1", "name": "set_screen", "arguments": {"screen": "TERMINAL_SELECT"}},
                ],
                "stop_reason": "tool_use",
                "raw": {},
            },
            {
                "text": "Listo, ya estás en TERMINAL_SELECT.",
                "tool_calls": [],
                "stop_reason": "end_turn",
                "raw": {},
            },
        ]
        with self._mock_llm(*responses):
            result = self.VoiceService.plan_voice_turn(
                transcript="quiero buscar un viaje",
                context_json="{}",
            )
        self.assertEqual(len(result["actions"]), 1)
        self.assertEqual(result["actions"][0]["type"], "set_screen")
        self.assertEqual(result["actions"][0]["screen"], "TERMINAL_SELECT")
        self.assertIn("TERMINAL_SELECT", result["message"])

    def test_plan_caps_iterations(self):
        """Si el LLM entra en loop infinito de tool_calls, plan_voice_turn
        cierra a las 5 iteraciones y devuelve el último mensaje."""
        looping = {
            "text": "pensando…",
            "tool_calls": [{"id": "c1", "name": "set_screen", "arguments": {"screen": "WELCOME"}}],
            "stop_reason": "tool_use",
            "raw": {},
        }
        with self._mock_llm(looping):
            result = self.VoiceService.plan_voice_turn(
                transcript="loop",
                context_json="{}",
            )
        self.assertLessEqual(len(result["actions"]), 5)
        self.assertTrue(result["message"])

    def test_plan_handles_provider_error_gracefully(self):
        with patch.object(
            type(self.ai),
            "generate_with_tools",
            side_effect=Exception("network"),
        ):
            result = self.VoiceService.plan_voice_turn(
                transcript="hola",
                context_json="{}",
            )
        self.assertIn("repit", result["message"].lower())
        self.assertEqual(result["actions"], [])
