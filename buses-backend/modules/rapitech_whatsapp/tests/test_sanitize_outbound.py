# -*- coding: utf-8 -*-
"""F7: `_wa_sanitize_outbound` — limpieza ligera del texto saliente."""

from odoo.tests.common import TransactionCase


class TestSanitizeOutbound(TransactionCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.Dispatch = cls.env["rapitech.whatsapp.dispatch"]

    def test_balanced_asterisks_unchanged(self):
        text = "Hola *Lima* → *Tacna*\n\n*S/135*"
        self.assertEqual(self.Dispatch._wa_sanitize_outbound(text), text)

    def test_unbalanced_asterisks_get_closed(self):
        text = "Perfecto *S/135 listo"
        out = self.Dispatch._wa_sanitize_outbound(text)
        # Cerramos al final para que no se filtre bold a mensajes siguientes.
        self.assertEqual(out, "Perfecto *S/135 listo*")

    def test_collapses_three_plus_newlines_to_two(self):
        text = "A\n\n\n\nB"
        self.assertEqual(self.Dispatch._wa_sanitize_outbound(text), "A\n\nB")

    def test_trims_trailing_whitespace_per_line(self):
        text = "Hola   \nMundo\t\n"
        out = self.Dispatch._wa_sanitize_outbound(text)
        self.assertEqual(out, "Hola\nMundo\n")

    def test_empty_or_none_passthrough(self):
        self.assertEqual(self.Dispatch._wa_sanitize_outbound(""), "")
        self.assertIsNone(self.Dispatch._wa_sanitize_outbound(None))

    def test_asterisks_inside_code_block_ignored(self):
        # Asteriscos dentro de ` ` no cuentan para balanceo.
        text = "Decí: `set_slot(*key*)` y *listo*"
        # 4 asteriscos: 2 dentro de code (no cuentan) + 2 fuera (par)
        # → no agrega cierre.
        out = self.Dispatch._wa_sanitize_outbound(text)
        self.assertEqual(out.count("*"), text.count("*"))

    def test_does_not_modify_balanced_complex_message(self):
        text = (
            "Listo, viaje:\n\n"
            "*Lima (Plaza Norte)* → *Tacna (Collasuyo)*\n"
            "📅 28/04 · 21:00 → 12:00\n"
            "💰 *S/135*\n\n"
            "¿Qué asiento querés?"
        )
        self.assertEqual(self.Dispatch._wa_sanitize_outbound(text), text)


# Reglas de formato del prompt Moqi se testean en rapitech_context_kiosk
# (es donde vive el override del contrato).
