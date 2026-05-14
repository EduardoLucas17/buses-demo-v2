# -*- coding: utf-8 -*-
"""Tests del modelo ``rapitech.bot.persona``."""

from datetime import date, timedelta

from odoo.exceptions import ValidationError
from odoo.tests.common import TransactionCase, tagged


@tagged("-at_install", "post_install")
class TestBotPersona(TransactionCase):
    def setUp(self):
        super().setUp()
        self.Persona = self.env["rapitech.bot.persona"]
        self.company = self.env.company
        # Desactivar todas las seed para tener escenario limpio.
        self.Persona.search([]).write({"active": False})

    def _new(self, **kw):
        defaults = {
            "name": "Test",
            "bot_name": "Bot",
            "tone": "neutral_cordial",
            "company_id": self.company.id,
        }
        defaults.update(kw)
        return self.Persona.create(defaults)

    # ------------------------------------------------------------------
    # Constraints
    # ------------------------------------------------------------------

    def test_solo_un_default_por_company(self):
        self._new(name="Default A", is_default=True)
        with self.assertRaises(ValidationError):
            self._new(name="Default B", is_default=True)

    def test_default_inactivo_no_bloquea_otro(self):
        # Default inactivo NO debe bloquear que se cree otro default activo.
        self._new(name="Default viejo", is_default=True, active=False)
        self._new(name="Default nuevo", is_default=True, active=True)

    def test_seasonal_end_anterior_falla(self):
        with self.assertRaises(ValidationError):
            self._new(
                name="Mal seasonal",
                seasonal_start=date(2026, 12, 25),
                seasonal_end=date(2026, 12, 1),
            )

    def test_emoji_html_falla(self):
        with self.assertRaises(ValidationError):
            self._new(name="Hack", emoji_set="<script>")

    # ------------------------------------------------------------------
    # Resolver
    # ------------------------------------------------------------------

    def test_resolver_default_si_nada_seasonal(self):
        d = self._new(name="Default", is_default=True)
        result = self.Persona.resolve_active(channel="whatsapp")
        self.assertEqual(result, d)

    def test_resolver_seasonal_gana_a_default(self):
        self._new(name="Default", is_default=True, priority=10)
        today = date.today()
        seasonal = self._new(
            name="Seasonal hoy",
            seasonal_start=today - timedelta(days=1),
            seasonal_end=today + timedelta(days=1),
            priority=100,
        )
        result = self.Persona.resolve_active(channel="whatsapp")
        self.assertEqual(result, seasonal)

    def test_resolver_seasonal_fuera_de_rango_no_aplica(self):
        d = self._new(name="Default", is_default=True)
        today = date.today()
        self._new(
            name="Seasonal pasado",
            seasonal_start=today - timedelta(days=30),
            seasonal_end=today - timedelta(days=15),
            priority=100,
        )
        result = self.Persona.resolve_active(channel="whatsapp")
        self.assertEqual(result, d)

    def test_resolver_filtro_canal_whatsapp(self):
        # Persona solo kiosk no debe matchear cuando piden whatsapp.
        self._new(
            name="Solo kiosk",
            is_default=True,
            channel_whatsapp=False,
            channel_kiosk=True,
        )
        result = self.Persona.resolve_active(channel="whatsapp")
        self.assertFalse(result)

    def test_resolver_filtro_canal_kiosk(self):
        kiosk_only = self._new(
            name="Solo kiosk",
            is_default=True,
            channel_whatsapp=False,
            channel_kiosk=True,
        )
        result = self.Persona.resolve_active(channel="kiosk")
        self.assertEqual(result, kiosk_only)

    def test_resolver_priority_overlap(self):
        today = date.today()
        # Side effect intencional: crear A para validar que B (priority mayor) gane.
        self._new(
            name="A",
            priority=50,
            seasonal_start=today - timedelta(days=1),
            seasonal_end=today + timedelta(days=1),
        )
        b = self._new(
            name="B",
            priority=100,
            seasonal_start=today - timedelta(days=1),
            seasonal_end=today + timedelta(days=1),
        )
        result = self.Persona.resolve_active(channel="whatsapp")
        self.assertEqual(result, b, "Mayor priority debe ganar.")

    def test_resolver_sin_match_devuelve_none(self):
        # Ninguna persona activa → None.
        result = self.Persona.resolve_active(channel="whatsapp")
        self.assertFalse(result)

    # ------------------------------------------------------------------
    # Inyección NLG
    # ------------------------------------------------------------------

    def test_inject_into_nlg_concatena_persona_prompt(self):
        p = self._new(
            name="Test",
            persona_prompt="Hablás cordial peruano.",
            tone="alegre",
        )
        out = p.inject_into_nlg_prompt("Eres un bot.")
        self.assertIn("Eres un bot.", out)
        self.assertIn("PERSONA: Hablás cordial peruano.", out)
        self.assertIn("Tono: Alegre", out)

    def test_inject_sin_persona_devuelve_base(self):
        empty = self.Persona
        out = empty.inject_into_nlg_prompt("Base")
        self.assertEqual(out, "Base")

    # ------------------------------------------------------------------
    # to_template_dict
    # ------------------------------------------------------------------

    def test_to_template_dict_con_persona(self):
        p = self._new(
            name="T",
            bot_name="Bot42",
            emoji_set="🤖",
            greeting_extras="Hola hola",
        )
        d = p.to_template_dict()
        self.assertEqual(d["bot_name"], "Bot42")
        self.assertEqual(d["emoji_set"], "🤖")
        self.assertEqual(d["greeting_extras"], "Hola hola")

    def test_to_template_dict_vacio_devuelve_fallback(self):
        from odoo.addons.rapitech_bot_persona.models.rapitech_bot_persona import (
            DEFAULT_PERSONA_FALLBACK,
        )

        empty = self.Persona
        d = empty.to_template_dict()
        self.assertEqual(d["bot_name"], DEFAULT_PERSONA_FALLBACK["bot_name"])

    # ------------------------------------------------------------------
    # Preview
    # ------------------------------------------------------------------

    def test_preview_welcome_renderiza(self):
        p = self._new(
            name="T",
            bot_name="Moqui",
            emoji_set="🚌",
            greeting_extras="¡Hola!",
        )
        self.assertIn("Moqui", p.preview_welcome)
        self.assertIn("🚌", p.preview_welcome)
        self.assertIn("¡Hola!", p.preview_welcome)
