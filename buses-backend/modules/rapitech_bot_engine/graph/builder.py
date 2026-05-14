# -*- coding: utf-8 -*-
"""

Provee ``build_graph(handlers, router, state_schema, checkpointer,
middleware)`` que retorna un ``CompiledStateGraph`` listo para
``invoke()``.

Topología del grafo:

::

    START → router → (handler_1 | handler_2 | ... | __end__)
              ↑                ↓
              └────────────────┘  (router decide siguiente paso)

Cada handler está envuelto por la cadena de middleware ANTES de
registrarse en el StateGraph. Orden de envoltura: el primer
middleware de la lista es el más externo.
"""

from __future__ import annotations

import logging
from typing import Any, Callable, Iterable, Mapping

_logger = logging.getLogger(__name__)


def _wrap_with_middleware(handler, middleware):
    """Envuelve un handler con la cadena de middleware.

    El primer middleware en la lista queda en la capa MÁS EXTERNA.
    Cada middleware debe ser un objeto con método ``wrap(handler)``
    que retorna un handler envuelto.

    Args:
        handler: callable ``(state, config) -> state_delta``.
        middleware: lista de middleware (puede estar vacía).

    Returns:
        Handler envuelto.
    """
    if not middleware:
        return handler
    wrapped = handler
    for mw in reversed(list(middleware)):
        if not hasattr(mw, "wrap"):
            _logger.warning("Middleware %s no tiene método wrap(); ignorado.", mw)
            continue
        wrapped = mw.wrap(wrapped)
    return wrapped


def build_graph(
    handlers: Mapping[str, Callable],
    router: Callable[[Any], str],
    state_schema: Any,
    checkpointer: Any = None,
    middleware: Iterable = None,
):
    """Compila un ``StateGraph`` con los handlers y router dados.

    Args:
        handlers: dict ``{node_name: callable(state, config)}``.
            Cada callable debe ser una función pura (no método ORM)
            que retorne un dict con el delta del state.
        router: función ``router(state) -> str`` que decide el
            siguiente nodo (o ``'__end__'`` para finalizar).
        state_schema: TypedDict / clase del state.
        checkpointer: instancia compatible con LangGraph (ej:
            ``PostgresSaver``). Si ``None``, el grafo NO persiste.
        middleware: lista de middleware aplicados a cada handler.

    Returns:
        ``CompiledStateGraph`` con ``invoke(state, config)``.

    Raises:
        RuntimeError: si LangGraph no está instalado.
    """
    try:
        from langgraph.graph import END, START, StateGraph
    except ImportError as exc:
        raise RuntimeError(
            "langgraph no está instalado. Verifica external_dependencies del manifest y reconstruye la imagen Docker."
        ) from exc

    if not handlers:
        raise ValueError("handlers vacío — el grafo no tiene nodos.")
    if not callable(router):
        raise TypeError("router debe ser callable.")

    graph = StateGraph(state_schema)

    # Registrar nodos envolviéndolos con middleware.
    for name, handler in handlers.items():
        if not callable(handler):
            raise TypeError(f"Handler '{name}' no es callable: {type(handler)}")
        wrapped = _wrap_with_middleware(handler, middleware or [])
        graph.add_node(name, wrapped)

    # Edges:
    # START → primer paso del router
    # router → cada handler (vía conditional_edges)
    # handler → router (loop hasta que router devuelva END)
    #
    # LangGraph idiom: router se modela como conditional edge desde
    # un nodo "router" virtual. Aquí lo simplificamos: cada handler,
    # al terminar, vuelve al router via add_conditional_edges.

    # Determinar nodo inicial llamando router con state vacío sintético.
    # Esto es un patrón conocido — el router lee el state real al runtime.
    valid_targets = list(handlers.keys()) + [END]

    def _route_safe(state):
        """Wrapper del router con fallback a END si target inválido."""
        try:
            target = router(state) or END
        except Exception:
            _logger.exception("Router raised; defaulting to END.")
            return END
        if target == "__end__":
            return END
        if target not in valid_targets:
            _logger.warning(
                "Router devolvió '%s' que no está en handlers; END.",
                target,
            )
            return END
        return target

    # Mapear router → cada handler
    routes = {name: name for name in handlers}
    routes[END] = END

    # START → conditional → primer handler
    graph.add_conditional_edges(START, _route_safe, routes)

    # Cada handler → conditional → siguiente handler (loop)
    for name in handlers:
        graph.add_conditional_edges(name, _route_safe, routes)

    if checkpointer is not None:
        return graph.compile(checkpointer=checkpointer)
    return graph.compile()
