# -*- coding: utf-8 -*-
"""
Motor genérico de bots conversacionales (LangGraph).

Engine es **agnóstico**: NO sabe de canal (WhatsApp, kiosk),
dominio (bus, mercado, productos), persona ni tema visual. Solo
expone una interfaz Odoo (AbstractModel) sobre la cual módulos
hijos registran nodos, router y resolver de ``thread_id``.

Los nodos del grafo son funciones puras (``def node(state, config)``)
para que puedan testearse sin entorno Odoo. Este AbstractModel solo
orquesta: recoge handlers, llama al builder genérico
(``rapitech_bot_engine.graph.builder``) y aplica middleware.

Patrón de uso típico (en un módulo dominio + canal)::

    class MyDomainBot(models.AbstractModel):
        _inherit = 'rapitech.bot.engine'
        _name = 'rapitech.bot.my_domain'

        def _get_node_handlers(self):
            from .graph.nodes import node_intake, node_process, ...
            return {
                'INTAKE': node_intake,
                'PROCESS': node_process,
                ...
            }

        def _get_router(self):
            from .graph.router import route
            return route

        def _get_state_schema(self):
            from .graph.state import MyDomainState
            return MyDomainState

        def _resolve_thread_id(self, state):
            return state.get('remote_jid') or 'unknown'

Diseño multi-canal (Strategy pattern recomendado por consultoría):

- Los nodos divergentes por canal NO se duplican. Reciben un
  ``OutputRenderer`` via ``config['configurable']['renderer_factory']``
  y delegan el rendering final al renderer del canal activo.
- Engine NO define renderers concretos — eso es responsabilidad de
  cada dominio (define ABC base + default) y cada canal (subclass).
"""

from __future__ import annotations

import logging

from odoo import _, api, models
from odoo.exceptions import UserError

_logger = logging.getLogger(__name__)


class BotEngine(models.AbstractModel):
    """Motor LangGraph agnóstico (capa base).

    Hooks para sobrescribir vía ``_inherit``:

    - ``_get_node_handlers()`` — diccionario ``{NODE_NAME: callable}``.
    - ``_get_router()`` — función ``router(state) -> next_node``.
    - ``_get_state_schema()`` — TypedDict del state.
    - ``_resolve_thread_id(state)`` — str para checkpointer.
    - ``_get_initial_state(inbound, extra)`` — state inicial.

    Hooks engine internos (override solo si sabes qué haces):

    - ``_get_checkpointer()`` — Postgres por defecto.
    - ``_get_middleware()`` — lista de middleware aplicado a nodos.
    """

    _name = "rapitech.bot.engine"
    _description = "Motor genérico de bots conversacionales (LangGraph)"

    # ------------------------------------------------------------------
    # Hooks que módulos hijos sobrescriben (vacíos en el engine puro)
    # ------------------------------------------------------------------

    def _get_node_handlers(self):
        """Diccionario ``{NODE_NAME: callable(state, config)}``.

        Cada handler es una **función pura** (no método ORM) que recibe
        ``(state, config)`` y devuelve el delta del state.

        Override en módulo dominio.
        """
        return {}

    def _get_router(self):
        """Función router determinístico ``router(state) -> str``.

        Devuelve el nombre del siguiente nodo a ejecutar (o
        ``'__end__'`` para finalizar el turn).

        Override en módulo dominio.
        """
        return self._default_router

    def _get_state_schema(self):
        """TypedDict del state. Default: ``dict``.

        Override en módulo dominio para definir slots tipados.
        """
        return dict

    def _resolve_thread_id(self, state):
        """str. Identificador de hilo para el checkpointer.

        - WhatsApp: ``state['remote_jid']``.
        - Kiosk: ``f'kiosk:{device_id}:{session_uuid}'``.

        Override en módulo canal.
        """
        raise NotImplementedError("El módulo canal debe implementar _resolve_thread_id.")

    def _get_initial_state(self, inbound, extra=None):
        """State inicial al invocar un turn.

        Override si el dominio necesita slots default extra.
        """
        state = {"last_inbound": inbound or ""}
        if extra:
            state.update(extra)
        return state

    # ------------------------------------------------------------------
    # Hooks engine internos
    # ------------------------------------------------------------------

    def _get_checkpointer(self):
        """``PostgresSaver`` por defecto reusando la conexión Odoo."""
        from ..graph.checkpointer import get_checkpointer

        return get_checkpointer(self.env)

    def _get_middleware(self):
        """Lista de middleware aplicado a TODOS los nodos."""
        from ..graph.middleware import (
            LoggingMiddleware,
            RetryMiddleware,
            TelemetryMiddleware,
        )

        return [
            LoggingMiddleware(),
            RetryMiddleware(),
            TelemetryMiddleware(),
        ]

    @staticmethod
    def _default_router(state):
        """Router por defecto: termina el turn inmediatamente."""
        return "__end__"

    # ------------------------------------------------------------------
    # API pública
    # ------------------------------------------------------------------

    @api.model
    def build(self):
        """Compila el grafo con handlers + router + state +
        checkpointer + middleware.

        Returns:
            ``CompiledStateGraph`` listo para ``invoke()``.
        """
        from ..graph.builder import build_graph

        handlers = self._get_node_handlers()
        if not handlers:
            raise UserError(_("El módulo bot %s no registró handlers. Override _get_node_handlers().") % self._name)
        return build_graph(
            handlers=handlers,
            router=self._get_router(),
            state_schema=self._get_state_schema(),
            checkpointer=self._get_checkpointer(),
            middleware=self._get_middleware(),
        )

    @api.model
    def invoke(self, inbound, state_extra=None, config_extra=None):
        """Invoca un turn del grafo.

        Checkpoint-aware: si ya existe state persistido para el
        ``thread_id``, solo pasa ``{'last_inbound': inbound}`` como
        delta para no sobreescribir slots ya capturados.

        Args:
            inbound (str): texto entrante del cliente (o transcripción
                STT en kiosk).
            state_extra (dict): slots adicionales a inyectar al state
                inicial (ej: ``remote_jid``, ``session_uuid``).
            config_extra (dict): valores adicionales para
                ``config['configurable']`` (ej: ``channel``,
                ``persona_id``, ``renderer``).

        Returns:
            ``dict`` con el state final del turn.
        """
        graph = self.build()
        state = self._get_initial_state(inbound, state_extra)
        thread_id = self._resolve_thread_id(state)
        if not thread_id:
            raise UserError(_("No se pudo resolver thread_id para la sesión."))
        config = {
            "configurable": {
                "thread_id": thread_id,
                "company_id": self.env.company.id,
                "env": self.env,
                **(config_extra or {}),
            }
        }

        # Delta mode: si el checkpoint ya tiene state, solo pasamos
        # el nuevo inbound para no sobreescribir slots persistidos.
        snapshot = None
        try:
            snapshot = graph.get_state(config).values
        except Exception:  # nosec B110 — checkpoint puede no existir en primera invocación, fallback OK
            pass
        if snapshot:
            invocation = {"last_inbound": inbound or ""}
        else:
            invocation = state

        return graph.invoke(invocation, config=config)

    @api.model
    def _update_checkpoint(self, thread_id, state_delta, config_extra=None):
        """Actualiza slots en el checkpoint sin correr el grafo.

        Útil para limpiar ``attachments`` después de enviarlos, o
        setear flags post-envío.
        """
        graph = self.build()
        config = {
            "configurable": {
                "thread_id": thread_id,
                "company_id": self.env.company.id,
                "env": self.env,
                **(config_extra or {}),
            }
        }
        try:
            graph.update_state(config, state_delta)
        except Exception:
            _logger.warning(
                "update_checkpoint falló para thread %s: %s",
                thread_id,
                state_delta,
            )

    @api.model
    def _get_snapshot(self, thread_id, config_extra=None):
        """Lee el state actual del checkpoint sin invocar el grafo.

        Returns:
            ``dict`` con el state persistido, o ``{}`` si no existe.
        """
        graph = self.build()
        config = {
            "configurable": {
                "thread_id": thread_id,
                "company_id": self.env.company.id,
                "env": self.env,
                **(config_extra or {}),
            }
        }
        try:
            values = graph.get_state(config).values
            return dict(values or {})
        except Exception:
            return {}
