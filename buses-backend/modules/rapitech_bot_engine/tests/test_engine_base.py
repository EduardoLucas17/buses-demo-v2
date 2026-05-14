# -*- coding: utf-8 -*-
"""Tests del AbstractModel ``rapitech.bot.engine``."""

from odoo.exceptions import UserError
from odoo.tests.common import TransactionCase, tagged


@tagged("-at_install", "post_install")
class TestEngineBase(TransactionCase):
    """Verifica que el AbstractModel base esté disponible y exponga
    los hooks vacíos esperados."""

    def test_abstract_model_existe(self):
        Engine = self.env["rapitech.bot.engine"]
        self.assertEqual(Engine._name, "rapitech.bot.engine")

    def test_handlers_default_vacios(self):
        Engine = self.env["rapitech.bot.engine"]
        self.assertEqual(Engine._get_node_handlers(), {})

    def test_router_default_devuelve_end(self):
        Engine = self.env["rapitech.bot.engine"]
        router = Engine._get_router()
        self.assertEqual(router({}), "__end__")
        self.assertEqual(router({"foo": "bar"}), "__end__")

    def test_state_schema_default_es_dict(self):
        Engine = self.env["rapitech.bot.engine"]
        self.assertIs(Engine._get_state_schema(), dict)

    def test_resolve_thread_id_lanza_not_implemented(self):
        Engine = self.env["rapitech.bot.engine"]
        with self.assertRaises(NotImplementedError):
            Engine._resolve_thread_id({"remote_jid": "+51999"})

    def test_initial_state_incluye_inbound(self):
        Engine = self.env["rapitech.bot.engine"]
        s = Engine._get_initial_state("hola")
        self.assertEqual(s["last_inbound"], "hola")

    def test_initial_state_merge_extra(self):
        Engine = self.env["rapitech.bot.engine"]
        s = Engine._get_initial_state("hola", {"remote_jid": "+51X"})
        self.assertEqual(s["last_inbound"], "hola")
        self.assertEqual(s["remote_jid"], "+51X")

    def test_build_sin_handlers_falla(self):
        Engine = self.env["rapitech.bot.engine"]
        with self.assertRaises(UserError):
            Engine.build()
