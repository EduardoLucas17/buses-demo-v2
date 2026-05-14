# -*- coding: utf-8 -*-
"""Parser tolerante de JSON que todos los canales reusan."""

from odoo.tests.common import TransactionCase


class TestParsePlanTolerant(TransactionCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.AI = cls.env["rapitech.ai.configuration"]

    def test_clean_json(self):
        parsed = self.AI.parse_plan_tolerant('{"message": "hola", "slot_ack": [], "intent": "smalltalk"}')
        self.assertEqual(parsed["message"], "hola")

    def test_wrapped_in_prose(self):
        raw = 'Claro:\n{"message": "ok", "slot_ack": [], "intent": "provide_slot"}\n¡Listo!'
        self.assertEqual(self.AI.parse_plan_tolerant(raw)["message"], "ok")

    def test_markdown_fence(self):
        raw = '```json\n{"message": "x", "intent": "provide_slot"}\n```'
        self.assertEqual(self.AI.parse_plan_tolerant(raw)["message"], "x")

    def test_nested_braces_in_strings(self):
        raw = '{"message": "x", "meta": {"a": 1, "b": "}"}, "slot_ack": []}'
        parsed = self.AI.parse_plan_tolerant(raw)
        self.assertEqual(parsed["meta"]["b"], "}")

    def test_invalid_returns_none(self):
        self.assertIsNone(self.AI.parse_plan_tolerant(""))
        self.assertIsNone(self.AI.parse_plan_tolerant(None))
        self.assertIsNone(self.AI.parse_plan_tolerant("no json"))


class TestStripMarkdownFences(TransactionCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.AI = cls.env["rapitech.ai.configuration"]

    def test_strips_fenced(self):
        out = self.AI._strip_markdown_fences('```json\n{"a":1}\n```')
        self.assertEqual(out, '{"a":1}')

    def test_leaves_plain(self):
        out = self.AI._strip_markdown_fences('{"a":1}')
        self.assertEqual(out, '{"a":1}')

    def test_none_passthrough(self):
        self.assertIsNone(self.AI._strip_markdown_fences(None))
