# -*- coding: utf-8 -*-
"""Tests de threading helpers."""

import unittest

from odoo.addons.rapitech_bot_engine.graph.threading import (
    ThreadIdResolver,
    new_session_uuid,
)


class TestThreading(unittest.TestCase):
    def test_session_uuid_es_hex_16(self):
        uid = new_session_uuid()
        self.assertEqual(len(uid), 16)
        # Solo chars hex.
        int(uid, 16)

    def test_session_uuid_diferentes(self):
        a = new_session_uuid()
        b = new_session_uuid()
        self.assertNotEqual(a, b)

    def test_resolver_base_no_implementado(self):
        r = ThreadIdResolver()
        with self.assertRaises(NotImplementedError):
            r.resolve({})

    def test_resolver_subclase_funciona(self):
        class WhatsappResolver(ThreadIdResolver):
            def resolve(self, state):
                return state.get("remote_jid")

        r = WhatsappResolver()
        self.assertEqual(r.resolve({"remote_jid": "+51999"}), "+51999")

    def test_resolver_kiosk_efimero(self):
        class KioskResolver(ThreadIdResolver):
            def resolve(self, state):
                device = state.get("device_id") or "unknown"
                session = state.get("session_uuid") or new_session_uuid()
                return f"kiosk:{device}:{session}"

        r = KioskResolver()
        tid = r.resolve({"device_id": "kiosk42", "session_uuid": "abcd"})
        self.assertEqual(tid, "kiosk:kiosk42:abcd")

        tid_auto = r.resolve({"device_id": "kiosk42"})
        self.assertTrue(tid_auto.startswith("kiosk:kiosk42:"))
        self.assertEqual(len(tid_auto.split(":")[-1]), 16)
