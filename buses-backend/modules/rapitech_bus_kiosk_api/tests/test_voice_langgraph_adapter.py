# -*- coding: utf-8 -*-
"""F4.5 — adapter LangGraph para voice planner del kiosko.

Verifica:
- Flag `rapitech.kiosk_voice.use_langgraph` controla activación.
- Plan voice turn devuelve `{message, actions[]}`.
- Mapping state delta → VoiceAction[] (set_screen, set_origin_search,
  mark_seat, etc).

NOTA: el modelo `rapitech.kiosk.voice.langgraph.adapter` está definido en
`rapitech_kiosk_bot_bus`, NO en este módulo. Cuando CI instala solo
`rapitech_bus_kiosk_api` (sin el bot), el modelo no existe → tests skipean.
Bug arquitectural conocido: el código de producción
(`rapitech_kiosk_voice_service.py:189`) también usa este adapter desde acá.
La solución correcta es mover el adapter a este módulo o invertir las
dependencias. Por ahora, skip si no está cargado.
"""

import unittest

from odoo.tests import tagged
from odoo.tests.common import TransactionCase

ADAPTER_MODEL = "rapitech.kiosk.voice.langgraph.adapter"


@tagged("post_install", "-at_install")
class TestAdapterFlag(TransactionCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        if ADAPTER_MODEL not in cls.env:
            raise unittest.SkipTest(f"{ADAPTER_MODEL} no instalado (requiere rapitech_kiosk_bot_bus)")

    def test_default_disabled(self):
        Adapter = self.env[ADAPTER_MODEL]
        self.assertFalse(Adapter.is_enabled())

    def test_enabled_via_param(self):
        self.env["ir.config_parameter"].sudo().set_param(
            "rapitech.kiosk_voice.use_langgraph",
            "true",
        )
        Adapter = self.env[ADAPTER_MODEL]
        self.assertTrue(Adapter.is_enabled())
        self.env["ir.config_parameter"].sudo().set_param(
            "rapitech.kiosk_voice.use_langgraph",
            "false",
        )


@tagged("post_install", "-at_install")
class TestComputeActions(TransactionCase):
    """Diff state → actions, sin invocar grafo."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        if ADAPTER_MODEL not in cls.env:
            raise unittest.SkipTest(f"{ADAPTER_MODEL} no instalado (requiere rapitech_kiosk_bot_bus)")

    def setUp(self):
        super().setUp()
        self.Adapter = self.env[ADAPTER_MODEL]

    def test_origin_city_set_emits_search_action(self):
        actions = self.Adapter._compute_actions(
            before={"origin_city": None},
            after={"origin_city": "Lima"},
        )
        types = [a["type"] for a in actions]
        self.assertIn("set_origin_search", types)
        oa = next(a for a in actions if a["type"] == "set_origin_search")
        self.assertEqual(oa["value"], "Lima")

    def test_step_change_emits_set_screen(self):
        actions = self.Adapter._compute_actions(
            before={"current_step": "COLLECT_ORIGIN_CITY"},
            after={"current_step": "COLLECT_DATE"},
        )
        types = [a["type"] for a in actions]
        self.assertIn("set_screen", types)
        screen = next(a for a in actions if a["type"] == "set_screen")
        self.assertEqual(screen["value"], "date-picker")

    def test_seat_change_emits_mark_seat(self):
        actions = self.Adapter._compute_actions(
            before={"passengers": [{"seq": 1, "seat_code": None}]},
            after={"passengers": [{"seq": 1, "seat_code": "11"}]},
        )
        ms = [a for a in actions if a["type"] == "mark_seat"]
        self.assertEqual(len(ms), 1)
        self.assertEqual(ms[0]["value"], "11")
        self.assertEqual(ms[0]["pax_seq"], 1)

    def test_two_seats_two_actions(self):
        actions = self.Adapter._compute_actions(
            before={"passengers": []},
            after={
                "passengers": [
                    {"seq": 1, "seat_code": "11"},
                    {"seq": 2, "seat_code": "12"},
                ]
            },
        )
        ms = [a for a in actions if a["type"] == "mark_seat"]
        self.assertEqual(len(ms), 2)
        self.assertEqual({a["value"] for a in ms}, {"11", "12"})

    def test_booking_complete_emits_confirmation(self):
        actions = self.Adapter._compute_actions(
            before={"booking_code": None},
            after={"booking_code": "BK001"},
        )
        types = [a["type"] for a in actions]
        self.assertIn("show_booking_confirmation", types)

    def test_unchanged_slot_no_action(self):
        actions = self.Adapter._compute_actions(
            before={"origin_city": "Lima"},
            after={"origin_city": "Lima"},
        )
        self.assertFalse([a for a in actions if a["type"] == "set_origin_search"])

    def test_floor_change_emits_action(self):
        actions = self.Adapter._compute_actions(
            before={"floor_preference": None},
            after={"floor_preference": 2},
        )
        types = [a["type"] for a in actions]
        self.assertIn("set_floor_preference", types)
        fa = next(a for a in actions if a["type"] == "set_floor_preference")
        self.assertEqual(fa["value"], 2)


@tagged("post_install", "-at_install")
class TestPlanVoiceTurnIntegration(TransactionCase):
    """Smoke con grafo real. Skipea si Gemini no configurado."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        if ADAPTER_MODEL not in cls.env:
            raise unittest.SkipTest(f"{ADAPTER_MODEL} no instalado (requiere rapitech_kiosk_bot_bus)")
        ai = cls.env["rapitech.ai.configuration"].sudo().get_for_company(cls.env.company)
        cls._has_ai = bool(ai and (ai.api_key or "").strip())

    def setUp(self):
        super().setUp()
        if not self._has_ai:
            self.skipTest("IA no configurada")

    def test_plan_voice_first_turn_returns_shape(self):
        Adapter = self.env["rapitech.kiosk.voice.langgraph.adapter"]
        import time

        out = Adapter.plan_voice_turn(
            transcript="hola quiero ir de lima a tacna",
            context_json="{}",
            session_id=f"test-voice-{int(time.time())}",
        )
        self.assertIsInstance(out, dict)
        self.assertIn("message", out)
        self.assertIn("actions", out)
        # Al menos debe haber emitido un set_screen (transición de step).
        types = [a["type"] for a in out["actions"]]
        self.assertIn("set_screen", types)
