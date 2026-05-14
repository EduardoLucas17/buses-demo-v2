# -*- coding: utf-8 -*-
"""Smoke: modelos base de WhatsApp (configuración + mensaje)."""

from odoo.tests.common import TransactionCase
from odoo.tools import mute_logger
from psycopg2 import IntegrityError


class TestWhatsappConfiguration(TransactionCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.Config = cls.env["rapitech.whatsapp.configuration"]

    def test_create_minimal(self):
        record = self.Config.sudo().create(
            {
                "company_id": self.env.company.id,
                "evolution_base_url": "https://evo.test",
                "evolution_api_key": "k",
                "evolution_instance_name": "smoke-instance",
            }
        )
        self.assertTrue(record.active)
        self.assertTrue(record.id)

    def test_instance_name_is_unique(self):
        self.Config.sudo().create(
            {
                "company_id": self.env.company.id,
                "evolution_base_url": "https://evo.test",
                "evolution_api_key": "k",
                "evolution_instance_name": "uniq-1",
            }
        )
        # SQL UNIQUE constraint: necesita savepoint para no romper el cursor.
        # mute_logger silencia el ERROR SQL log esperado.
        with self.assertRaises(IntegrityError), self.cr.savepoint(), mute_logger("odoo.sql_db"):
            self.Config.sudo().create(
                {
                    "company_id": self.env.company.id,
                    "evolution_base_url": "https://evo.test",
                    "evolution_api_key": "k2",
                    "evolution_instance_name": "uniq-1",
                }
            )


class TestWhatsappMessage(TransactionCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.Message = cls.env["rapitech.whatsapp.message"]

    def test_create_incoming(self):
        msg = self.Message.sudo().create(
            {
                "company_id": self.env.company.id,
                "direction": "incoming",
                "remote_contact": "51999000000@s.whatsapp.net",
                "message_type": "text",
                "body": "hola",
            }
        )
        self.assertEqual(msg.direction, "incoming")
        self.assertEqual(msg.message_type, "text")

    def test_direction_required(self):
        # NOT NULL constraint del campo `direction`: levanta IntegrityError
        # de psycopg2. Necesita savepoint para no romper el cursor.
        with self.assertRaises(IntegrityError), self.cr.savepoint(), mute_logger("odoo.sql_db"):
            self.Message.sudo().create(
                {
                    "company_id": self.env.company.id,
                    "remote_contact": "51999@s.whatsapp.net",
                }
            )
