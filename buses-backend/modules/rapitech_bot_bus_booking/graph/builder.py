# -*- coding: utf-8 -*-
"""
Compilación del StateGraph del bot bus_booking.

``compile_booking_graph()`` arma el grafo con todos los nodos y
edges. El router determinístico decide transiciones leyendo state
— el LLM nunca elige próximo nodo.

Patrón:

::

    START → INTAKE → conditional_router → nodo →
    conditional_continue → (END | siguiente_nodo) → ...

Cadena dentro de un mismo turn: si un nodo no produjo outbound
(transición silenciosa, ej. COLLECT_DATE extrae fecha sin pregunta
de seguimiento), encadenamos al siguiente nodo según router para
evitar que el cliente deba mandar otro mensaje.

Por ahora el builder vive en bus_booking porque es específico de
este dominio (lógica `_continue_or_end` + INTAKE como entry point
fijo). Si otro dominio futuro quiere reusar este patrón, puede
elevarse al engine.
"""

from __future__ import annotations

import logging

from langgraph.graph import END, START, StateGraph

from .nodes import NODE_HANDLERS
from .router import route
from .state import BookingState

_logger = logging.getLogger(__name__)


def _continue_or_end(state):
    """Decide si el grafo termina el turn (manda outbound al cliente)
    o encadena al siguiente nodo dentro del mismo turn.

    Regla:
    - Si el nodo previo dejó ``last_outbound`` no vacío → END.
    - Si hay ``attachments`` para enviar → END.
    - Si no produjo outbound → ``route(state)`` decide siguiente.
    """
    if (state.get("last_outbound") or "").strip():
        return END
    if state.get("attachments"):
        return END
    return route(state)


def compile_booking_graph(checkpointer):
    """Compila y devuelve el grafo listo para invocar.

    Args:
        checkpointer: instancia compatible LangGraph (PostgresSaver,
            MemorySaver). Obligatorio — el caller obtiene el
            checkpointer via ``_get_checkpointer()`` del engine.

    Returns:
        ``CompiledStateGraph`` listo para ``invoke()``.
    """
    graph = StateGraph(BookingState)

    # Registrar todos los nodos.
    for name, handler in NODE_HANDLERS.items():
        graph.add_node(name, handler)

    # Mapping para conditional_edges.
    edge_map = {name: name for name in NODE_HANDLERS}
    edge_map[END] = END

    # START → INTAKE siempre.
    graph.add_edge(START, "INTAKE")

    # INTAKE no produce outbound — siempre rutea via router.
    graph.add_conditional_edges("INTAKE", route, edge_map)

    # Demás nodos: decide END o encadena al siguiente.
    for name in NODE_HANDLERS:
        if name == "INTAKE":
            continue
        graph.add_conditional_edges(name, _continue_or_end, edge_map)

    return graph.compile(checkpointer=checkpointer)
