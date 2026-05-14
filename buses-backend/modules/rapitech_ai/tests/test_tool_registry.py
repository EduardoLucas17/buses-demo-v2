# -*- coding: utf-8 -*-
"""Tests del registry de tools y del adapter cross-provider."""

from unittest.mock import patch

from odoo.tests.common import TransactionCase


class TestToolRegistry(TransactionCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.Registry = cls.env["rapitech.ai.tool.registry"]

    def _echo(self, env, **kw):
        return {"echoed": kw}

    def test_register_and_dispatch(self):
        self.Registry.register(
            name="echo_test_1",
            schema={"type": "object"},
            handler=self._echo,
            consumer="unit",
        )
        self.assertTrue(self.Registry.has("echo_test_1"))
        result = self.Registry.dispatch("echo_test_1", {"msg": "hi"})
        self.assertEqual(result, {"ok": True, "result": {"echoed": {"msg": "hi"}}})

    def test_dispatch_unknown_returns_error(self):
        result = self.Registry.dispatch("nope_tool", {})
        self.assertFalse(result["ok"])
        self.assertIn("nope_tool", result["error"])

    def test_dispatch_handler_raises_caught(self):
        def bad(env, **kw):
            raise ValueError("boom")

        self.Registry.register(
            name="boom_tool",
            schema={"type": "object"},
            handler=bad,
            consumer="unit",
        )
        result = self.Registry.dispatch("boom_tool", {})
        self.assertFalse(result["ok"])
        self.assertIn("boom", result["error"])

    def test_list_for_filters_by_consumer(self):
        self.Registry.register("a_tool", {"type": "object"}, self._echo, consumer="canal_a")
        self.Registry.register("b_tool", {"type": "object"}, self._echo, consumer="canal_b")
        names_a = {t["name"] for t in self.Registry.list_for("canal_a")}
        self.assertIn("a_tool", names_a)
        self.assertNotIn("b_tool", names_a)

    def test_schemas_for_returns_flat_shape(self):
        self.Registry.register(
            "flat_tool",
            {"type": "object", "properties": {"x": {"type": "string"}}},
            self._echo,
            consumer="unit",
            description="Devuelve eco",
        )
        schemas = self.Registry.schemas_for("unit")
        flat = next((s for s in schemas if s["name"] == "flat_tool"), None)
        self.assertIsNotNone(flat)
        self.assertEqual(flat["description"], "Devuelve eco")
        self.assertIn("properties", flat["parameters"])


class TestGenerateWithToolsAdapter(TransactionCase):
    """Tests del adapter `generate_with_tools` con `requests.post` mockeado.

    No llama a Gemini/OpenAI/Anthropic real; verifica que cada provider
    arme el payload correcto y normalice la respuesta a la shape común.
    """

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        AI = cls.env["rapitech.ai.configuration"]
        existing = AI.sudo().search([("company_id", "=", cls.env.company.id)], limit=1)
        cls.ai = existing or AI.sudo().create(
            {
                "company_id": cls.env.company.id,
                "provider": "gemini",
                "api_key": "test-key",
            }
        )

    def _mock_response(self, json_payload, status=200):
        class _Resp:
            status_code = status
            text = ""

            def json(self):
                return json_payload

        return _Resp()

    def test_gemini_normalizes_tool_call(self):
        self.ai.sudo().write({"provider": "gemini"})
        payload = {
            "candidates": [
                {
                    "content": {
                        "parts": [
                            {"text": "pensando…"},
                            {"functionCall": {"name": "search_trips", "args": {"origin": "Lima"}}},
                        ],
                    },
                    "finishReason": "STOP",
                }
            ],
        }
        with patch("odoo.addons.rapitech_ai.models.rapitech_ai_configuration.requests.post") as mocked:
            mocked.return_value = self._mock_response(payload)
            result = self.ai.generate_with_tools(
                messages=[{"role": "user", "content": "busca"}],
                tools=[{"name": "search_trips", "description": "x", "parameters": {"type": "object"}}],
            )
        self.assertEqual(result["stop_reason"], "tool_use")
        self.assertEqual(len(result["tool_calls"]), 1)
        self.assertEqual(result["tool_calls"][0]["name"], "search_trips")
        self.assertEqual(result["tool_calls"][0]["arguments"], {"origin": "Lima"})

    def test_openai_compatible_parses_tool_call_arguments_string(self):
        self.ai.sudo().write(
            {
                "provider": "openai_compatible",
                "openai_base_url": "https://api.test.local/v1",
                "openai_model": "test-model",
            }
        )
        payload = {
            "choices": [
                {
                    "message": {
                        "content": "",
                        "tool_calls": [
                            {
                                "id": "call-1",
                                "type": "function",
                                "function": {
                                    "name": "create_hold",
                                    "arguments": '{"trip_id":42,"seat_ids":["12"]}',
                                },
                            }
                        ],
                    },
                    "finish_reason": "tool_calls",
                }
            ],
        }
        with patch("odoo.addons.rapitech_ai.models.rapitech_ai_configuration.requests.post") as mocked:
            mocked.return_value = self._mock_response(payload)
            result = self.ai.generate_with_tools(
                messages=[{"role": "user", "content": "reserva 12"}],
                tools=[{"name": "create_hold", "description": "x", "parameters": {"type": "object"}}],
            )
        self.assertEqual(result["stop_reason"], "tool_use")
        self.assertEqual(result["tool_calls"][0]["arguments"], {"trip_id": 42, "seat_ids": ["12"]})

    def test_anthropic_normalizes_tool_use_block(self):
        self.ai.sudo().write({"provider": "anthropic"})
        payload = {
            "content": [
                {"type": "text", "text": "busco viajes"},
                {"type": "tool_use", "id": "tu_1", "name": "search_trips", "input": {"origin": "Lima"}},
            ],
            "stop_reason": "tool_use",
        }
        with patch("odoo.addons.rapitech_ai.models.rapitech_ai_configuration.requests.post") as mocked:
            mocked.return_value = self._mock_response(payload)
            result = self.ai.generate_with_tools(
                messages=[{"role": "user", "content": "busca a Lima"}],
                tools=[{"name": "search_trips", "description": "x", "parameters": {"type": "object"}}],
            )
        self.assertEqual(result["stop_reason"], "tool_use")
        self.assertEqual(result["tool_calls"][0]["id"], "tu_1")
        self.assertEqual(result["tool_calls"][0]["arguments"], {"origin": "Lima"})
