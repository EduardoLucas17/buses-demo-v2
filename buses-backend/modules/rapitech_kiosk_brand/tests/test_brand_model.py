# -*- coding: utf-8 -*-
from odoo.exceptions import ValidationError
from odoo.tests.common import TransactionCase
from odoo.tools import mute_logger
from psycopg2 import IntegrityError


class TestRapitechKioskBrand(TransactionCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.Brand = cls.env["rapitech.kiosk.brand"]
        cls.company = cls.env.ref("base.main_company")

    def test_default_record_exists(self):
        """El XML data crea record default para main_company."""
        brand = self.Brand.search([("company_id", "=", self.company.id)])
        self.assertTrue(brand)
        self.assertEqual(brand.bot_name, "Rumi")
        self.assertEqual(brand.color_primary, "#F2C53A")

    def test_get_for_company(self):
        """get_for_company retorna registro de la compañía."""
        brand = self.Brand.get_for_company(self.company)
        self.assertEqual(brand.bot_name, "Rumi")

    def test_to_api_dict_shape(self):
        """to_api_dict retorna la shape esperada por el frontend."""
        brand = self.Brand.get_for_company(self.company)
        payload = brand.to_api_dict(base_url="https://example.com")

        self.assertIn("bot", payload)
        self.assertIn("colors", payload)
        self.assertIn("assets", payload)
        self.assertIn("typography", payload)
        self.assertIn("density", payload)
        self.assertIn("attractor", payload)
        self.assertIn("languages", payload)

        self.assertEqual(payload["bot"]["name"], "Rumi")
        self.assertEqual(payload["colors"]["primary"], "#F2C53A")
        self.assertEqual(payload["density"]["touch_min_px"], 64)
        self.assertIn("es-PE", payload["languages"])

    def test_default_api_dict(self):
        """default_api_dict retorna dict completo sin requerir record."""
        defaults = self.Brand.default_api_dict()
        self.assertEqual(defaults["bot"]["name"], "Rumi")
        self.assertEqual(defaults["colors"]["primary"], "#F2C53A")
        self.assertEqual(defaults["ai_visual_intensity"], "high")

    def test_invalid_hex_color_raises(self):
        """Color hex inválido levanta ValidationError."""
        brand = self.Brand.get_for_company(self.company)
        with self.assertRaises(ValidationError):
            brand.write({"color_primary": "not-a-hex"})

    def test_touch_min_below_48_raises(self):
        """Touch target < 48px (M3 spec) levanta ValidationError."""
        brand = self.Brand.get_for_company(self.company)
        with self.assertRaises(ValidationError):
            brand.write({"touch_target_min_px": 32})

    def test_touch_primary_below_min_raises(self):
        """Touch primario debe ser ≥ mínimo."""
        brand = self.Brand.get_for_company(self.company)
        with self.assertRaises(ValidationError):
            brand.write(
                {
                    "touch_target_min_px": 80,
                    "touch_target_primary_px": 64,
                }
            )

    def test_invalid_locale_raises(self):
        """Locale inválido levanta ValidationError."""
        brand = self.Brand.get_for_company(self.company)
        with self.assertRaises(ValidationError):
            brand.write({"languages_enabled": "spanish"})

    @mute_logger("odoo.sql_db")
    def test_unique_per_company(self):
        """No se pueden crear dos brands para la misma compañía.

        SQL constraint UNIQUE (`rapitech_kiosk_brand_unique_company`) levanta
        IntegrityError. Necesita savepoint para que el cursor no quede en
        aborted state (rompería el resto de tests de la clase). mute_logger
        silencia el ERROR SQL log esperado.
        """
        with self.assertRaises(IntegrityError), self.cr.savepoint():
            self.Brand.create({"company_id": self.company.id})
