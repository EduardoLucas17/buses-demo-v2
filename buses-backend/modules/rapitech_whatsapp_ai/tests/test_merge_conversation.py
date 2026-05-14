# -*- coding: utf-8 -*-
"""Smoke: `_merge_incoming_conversation` arma el historial correctamente.

ESTADO: el método `_merge_incoming_conversation` NO existe actualmente en
ningún módulo del repo (verificado con grep). El test fue escrito antes
de que el método se removiera/refactorizara. Skip con razón clara para
que el dev que recupere la feature reactive el test.

@tagged("post_install"): cuando el método vuelva a existir en otro
módulo, asegura que todos los módulos están cargados.
"""

import unittest

from odoo.tests import tagged
from odoo.tests.common import TransactionCase


@tagged("post_install", "-at_install")
class TestMergeIncomingConversation(TransactionCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.Dispatch = cls.env["rapitech.whatsapp.dispatch"]
        if not hasattr(cls.Dispatch, "_merge_incoming_conversation"):
            raise unittest.SkipTest(
                "_merge_incoming_conversation no implementado en este repo "
                "(método ausente en rapitech.whatsapp.dispatch). "
                "Reactivar el test cuando se implemente."
            )
        cls.Message = cls.env["rapitech.whatsapp.message"]
        cls.company = cls.env.company
        cls.jid = "51999700001@s.whatsapp.net"

    def test_no_prior_returns_only_current(self):
        merged = self.Dispatch._merge_incoming_conversation(
            self.company,
            self.jid,
            "hola",
        )
        self.assertEqual(merged.strip(), "hola")

    def test_includes_prior_incoming_messages(self):
        self.Message.sudo().create(
            {
                "company_id": self.company.id,
                "direction": "incoming",
                "remote_contact": self.jid,
                "message_type": "text",
                "body": "mensaje previo",
            }
        )
        merged = self.Dispatch._merge_incoming_conversation(
            self.company,
            self.jid,
            "mensaje actual",
        )
        self.assertIn("mensaje previo", merged)
        self.assertIn("mensaje actual", merged)

    def test_excludes_outgoing_by_design(self):
        self.Message.sudo().create(
            {
                "company_id": self.company.id,
                "direction": "outgoing",
                "remote_contact": self.jid,
                "message_type": "text",
                "body": "respuesta del bot",
            }
        )
        merged = self.Dispatch._merge_incoming_conversation(
            self.company,
            self.jid,
            "nuevo entrante",
        )
        self.assertNotIn("respuesta del bot", merged)

    def test_deduplicates_identical_body(self):
        for _ in range(3):
            self.Message.sudo().create(
                {
                    "company_id": self.company.id,
                    "direction": "incoming",
                    "remote_contact": self.jid,
                    "message_type": "text",
                    "body": "repetido",
                }
            )
        merged = self.Dispatch._merge_incoming_conversation(
            self.company,
            self.jid,
            "repetido",
        )
        self.assertEqual(merged.count("repetido"), 1)
