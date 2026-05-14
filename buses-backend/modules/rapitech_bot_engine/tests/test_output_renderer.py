# -*- coding: utf-8 -*-
"""Tests del ABC OutputRenderer."""

import unittest

from odoo.addons.rapitech_bot_engine.graph.output_renderer import (
    OutputRenderer,
    get_renderer,
)


class TestOutputRenderer(unittest.TestCase):
    def test_abc_se_instancia(self):
        # ABC sin métodos abstractos definidos en el engine — el ABC
        # es responsabilidad del dominio. Engine solo provee la
        # marca de tipo.
        r = OutputRenderer(channel="whatsapp")
        self.assertEqual(r.channel, "whatsapp")

    def test_get_renderer_lee_config(self):
        r = OutputRenderer(channel="kiosk")
        config = {"configurable": {"renderer": r}}
        self.assertIs(get_renderer(config), r)

    def test_get_renderer_sin_renderer_devuelve_none(self):
        self.assertIsNone(get_renderer({"configurable": {}}))

    def test_get_renderer_config_invalido_devuelve_none(self):
        self.assertIsNone(get_renderer(None))

    def test_get_renderer_acepta_subclase(self):
        class CustomRenderer(OutputRenderer):
            def render_confirmation(self, state):
                return {"last_outbound": "OK", "attachments": []}

        r = CustomRenderer(channel="test")
        config = {"configurable": {"renderer": r}}
        out = get_renderer(config).render_confirmation({})
        self.assertEqual(out["last_outbound"], "OK")
