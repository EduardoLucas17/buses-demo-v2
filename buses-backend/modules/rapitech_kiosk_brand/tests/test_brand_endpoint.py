# -*- coding: utf-8 -*-

from odoo.tests.common import HttpCase


class TestBrandEndpoint(HttpCase):
    def test_endpoint_returns_json_with_expected_shape(self):
        """GET /kiosk/api/brand retorna 200 + JSON shape esperado."""
        response = self.url_open("/kiosk/api/brand")
        self.assertEqual(response.status_code, 200)
        self.assertIn("application/json", response.headers.get("Content-Type", ""))
        data = response.json()

        self.assertIn("bot", data)
        self.assertIn("name", data["bot"])
        self.assertIn("voice_locale", data["bot"])
        self.assertIn("personality", data["bot"])

        self.assertIn("colors", data)
        for key in ("primary", "secondary", "tertiary", "neutral", "neutral_variant", "error"):
            self.assertIn(key, data["colors"])
            self.assertTrue(data["colors"][key].startswith("#"))

        self.assertIn("density", data)
        self.assertGreaterEqual(data["density"]["touch_min_px"], 48)

        self.assertIn("languages", data)
        self.assertIsInstance(data["languages"], list)
        self.assertTrue(len(data["languages"]) >= 1)

    def test_endpoint_cache_header(self):
        """Endpoint NO cachea — push real-time vía bus.bus reemplaza HTTP cache.

        Cambió en brand_controller.py: el cache HTTP de 60s causaba latency
        30-90s percibida en el kiosk. Sin cache + push = cambio admin se ve
        en <2s en el kiosk.
        """
        response = self.url_open("/kiosk/api/brand")
        self.assertIn("Cache-Control", response.headers)
        self.assertIn("no-store", response.headers["Cache-Control"])
        self.assertNotIn("max-age", response.headers["Cache-Control"])
