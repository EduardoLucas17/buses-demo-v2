# -*- coding: utf-8 -*-
"""
ABC base para output renderers canal-específicos.

Patrón **Strategy** recomendado por consultoría arquitectura.

Problema: nodos del grafo son funciones puras (no métodos de
modelos Odoo). La lógica de negocio (hold, MP) debe
ser idéntica entre canales — pero el rendering del output diverge:

- WhatsApp: texto Jinja con markdown (``*bold*``) + emojis +
  attachments PDF/imagen.
- Kiosk: texto plano sin markdown ni emojis (TTS) + ``ui_hints``
  semánticos (``set_screen``, ``show_qr``).

Solución: cada nodo divergente delega el rendering final a un
``OutputRenderer`` que recibe via ``config['configurable']``. Cada
canal subclase ``OutputRenderer`` y registra sus métodos.

Engine NO define métodos de rendering concretos — eso es
responsabilidad del DOMINIO (define el ABC con los métodos que sus
nodos divergen) y del CANAL (implementa cada método).

Uso típico:

1. **Dominio** define ABC propio extendiendo ``OutputRenderer``::

    # my_domain/graph/renderer.py
    from odoo.addons.rapitech_bot_engine.graph.output_renderer import (
        OutputRenderer,
    )

    class DomainRenderer(OutputRenderer):
        def render_confirmation(self, state, **kwargs) -> dict:
            raise NotImplementedError
        def render_summary(self, state, **kwargs) -> dict:
            raise NotImplementedError

2. **Canal** implementa los métodos del ABC del dominio::

    # my_channel_domain/renderers/channel_renderer.py
    class ChannelDomainRenderer(DomainRenderer):
        def render_confirmation(self, state, **kwargs):
            return {
                'last_outbound': render('channel/confirmation'),
                'attachments': [...],
            }

3. **Canal** registra el renderer al invocar el grafo::

    config = {
        'configurable': {
            'thread_id': thread_id,
            'channel': 'my_channel',
            'renderer': ChannelDomainRenderer(),
            ...
        }
    }
    graph.invoke(state, config=config)

4. **Nodo dominio** delega al renderer activo::

    def node_process(state, config):
        # ... lógica negocio compartida ...
        renderer = get_renderer(config)
        return renderer.render_confirmation(state, **data)
"""

from __future__ import annotations

import logging

_logger = logging.getLogger(__name__)


class OutputRenderer:
    """ABC base para renderers canal-específicos.

    Engine NO define métodos. Los dominios subclase y agregan los
    métodos que necesitan. Los canales implementan los métodos del
    ABC del dominio.

    Convención: cada método debe retornar un ``dict`` que es el
    delta del state a aplicar. Típicamente incluye:

    - ``last_outbound``: texto a enviar/decir.
    - ``attachments`` (opcional, WhatsApp): list de dicts con
      ``type``, ``bytes``, ``caption``.
    - ``ui_hints`` (opcional, kiosk): list de dicts con ``type``
      y datos para que el adapter del canal genere ``VoiceAction``.
    """

    def __init__(self, channel: str = None):
        self.channel = channel

    def __repr__(self):
        return f"<{type(self).__name__} channel={self.channel!r}>"


def get_renderer(config):
    """Extrae el renderer del config de invocación.

    Args:
        config: ``dict`` de invocación LangGraph (``{'configurable':
            {'renderer': <instance>, ...}}``).

    Returns:
        Instancia ``OutputRenderer`` (o subclase) si está registrado,
        o ``None`` si no.

    Tolerante: si el config no trae renderer, retorna ``None``.
    Esto permite que nodos divergentes caigan al comportamiento
    default. El path moderno via AbstractModel canal SÍ inyecta
    renderer y el nodo delega.
    """
    if not isinstance(config, dict):
        return None
    cfg = config.get("configurable") or {}
    renderer = cfg.get("renderer")
    if renderer is None:
        return None
    if not isinstance(renderer, OutputRenderer):
        _logger.warning(
            "Renderer en config no extiende OutputRenderer: %r",
            renderer,
        )
    return renderer
