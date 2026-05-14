# -*- coding: utf-8 -*-
"""Tests del templating Jinja base."""

import os
import tempfile
import unittest

from odoo.addons.rapitech_bot_engine.graph.templating import (
    get_jinja_env,
    render,
)


class TestTemplating(unittest.TestCase):
    def test_render_basico(self):
        with tempfile.TemporaryDirectory() as base:
            with open(os.path.join(base, "hola.j2"), "w") as f:
                f.write("Hola {{ nombre }}!")
            env = get_jinja_env([base])
            out = render(env, "hola.j2", nombre="Lucas")
            self.assertEqual(out, "Hola Lucas!")

    def test_chainable_undefined_no_rompe(self):
        # Si el template referencia un atributo que no existe en
        # un objeto None/undefined, NO debe lanzar UndefinedError.
        with tempfile.TemporaryDirectory() as base:
            with open(os.path.join(base, "persona.j2"), "w") as f:
                f.write('Soy {{ persona.bot_name or "Bot" }}.')
            env = get_jinja_env([base])
            # persona None → ChainableUndefined permite chaining sin error.
            out = render(env, "persona.j2", persona=None)
            self.assertEqual(out, "Soy Bot.")

    def test_strip_whitespace(self):
        with tempfile.TemporaryDirectory() as base:
            with open(os.path.join(base, "t.j2"), "w") as f:
                f.write("\n\n  Texto  \n\n")
            env = get_jinja_env([base])
            out = render(env, "t.j2")
            self.assertEqual(out, "Texto")

    def test_no_autoescape(self):
        # Outputs son texto plano para chat — NO HTML.
        with tempfile.TemporaryDirectory() as base:
            with open(os.path.join(base, "t.j2"), "w") as f:
                f.write("Hola <b>{{ nombre }}</b>")
            env = get_jinja_env([base])
            out = render(env, "t.j2", nombre="&Lucas")
            # autoescape=False → no se escapa.
            self.assertIn("&Lucas", out)
            self.assertNotIn("&amp;", out)
