# -*- coding: utf-8 -*-
"""Tests del skills loader."""

import os
import tempfile
import unittest

from odoo.addons.rapitech_bot_engine.graph.skills_loader import (
    clear_skill_cache,
    load_skills,
)


class TestSkillsLoader(unittest.TestCase):
    def setUp(self):
        clear_skill_cache()

    def test_load_skill_existente(self):
        with tempfile.TemporaryDirectory() as base:
            sk = os.path.join(base, "peru-spanish")
            os.makedirs(sk)
            with open(os.path.join(sk, "SKILL.md"), "w") as f:
                f.write("Hablás peruano cordial.")
            out = load_skills([sk])
            self.assertIn("peru-spanish", out)
            self.assertIn("peruano", out["peru-spanish"])

    def test_load_skill_no_existe(self):
        out = load_skills(["/tmp/skill-que-no-existe"])
        self.assertEqual(out, {})

    def test_load_skill_vacio_se_omite(self):
        with tempfile.TemporaryDirectory() as base:
            sk = os.path.join(base, "empty")
            os.makedirs(sk)
            with open(os.path.join(sk, "SKILL.md"), "w") as f:
                f.write("   \n   ")
            out = load_skills([sk])
            self.assertEqual(out, {})

    def test_load_multiple_skills(self):
        with tempfile.TemporaryDirectory() as base:
            for name, content in [("a", "A"), ("b", "B"), ("c", "C")]:
                sk = os.path.join(base, name)
                os.makedirs(sk)
                with open(os.path.join(sk, "SKILL.md"), "w") as f:
                    f.write(content)
            paths = [os.path.join(base, n) for n in ("a", "b", "c")]
            out = load_skills(paths)
            self.assertEqual(set(out.keys()), {"a", "b", "c"})
