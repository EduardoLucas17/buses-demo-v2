# -*- coding: utf-8 -*-
"""F4: wrapper Evolution `send_image`. Mockeamos `requests.post`."""

from unittest.mock import MagicMock, patch

from odoo.exceptions import UserError
from odoo.tests.common import TransactionCase


class TestEvolutionSendImage(TransactionCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.Api = cls.env["rapitech.whatsapp.evolution.api"]
        cls.config = (
            cls.env["rapitech.whatsapp.configuration"]
            .sudo()
            .create(
                {
                    "company_id": cls.env.company.id,
                    "evolution_base_url": "https://evo.test",
                    "evolution_api_key": "k",
                    "evolution_instance_name": "send-image-test",
                }
            )
        )

    def _ok_response(self):
        m = MagicMock()
        m.status_code = 200
        m.json.return_value = {"ok": True}
        return m

    def test_send_image_posts_to_send_media_endpoint(self):
        captured = {}

        def fake_post(url, json=None, headers=None, timeout=None):
            captured["url"] = url
            captured["payload"] = json
            captured["headers"] = headers
            return self._ok_response()

        with patch("requests.post", side_effect=fake_post):
            ok = self.Api.send_image(
                self.config,
                "51999888777@s.whatsapp.net",
                b"\x89PNG\r\n\x1a\n_dummy_",
                caption="Plano",
            )
        self.assertTrue(ok)
        self.assertIn("/message/sendMedia/send-image-test", captured["url"])
        payload = captured["payload"]
        self.assertEqual(payload["mediatype"], "image")
        self.assertEqual(payload["caption"], "Plano")
        self.assertEqual(payload["mimetype"], "image/png")
        self.assertTrue(payload["media"])  # base64 no vacío
        # apikey del configuration en headers.
        self.assertEqual(captured["headers"]["apikey"], "k")

    def test_send_image_rejects_empty_bytes(self):
        with self.assertRaises(UserError):
            self.Api.send_image(self.config, "51999@s.whatsapp.net", b"")

    def test_send_image_raises_on_http_error(self):
        m = MagicMock()
        m.status_code = 500
        m.text = "boom"
        with patch("requests.post", return_value=m):
            with self.assertRaises(UserError):
                self.Api.send_image(
                    self.config,
                    "51999@s.whatsapp.net",
                    b"\x89PNG_x_",
                )

    def test_send_image_raises_on_network_error(self):
        import requests as _req

        with patch("requests.post", side_effect=_req.RequestException("down")):
            with self.assertRaises(UserError):
                self.Api.send_image(
                    self.config,
                    "51999@s.whatsapp.net",
                    b"\x89PNG_x_",
                )

    def test_send_image_default_caption_blank(self):
        captured = {}

        def fake_post(url, json=None, headers=None, timeout=None):
            captured["payload"] = json
            return self._ok_response()

        with patch("requests.post", side_effect=fake_post):
            self.Api.send_image(
                self.config,
                "51999@s.whatsapp.net",
                b"\x89PNG_x_",
            )
        self.assertEqual(captured["payload"]["caption"], "")
