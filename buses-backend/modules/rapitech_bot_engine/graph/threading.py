# -*- coding: utf-8 -*-
"""
Resolver de ``thread_id`` para el checkpointer LangGraph.

Cada canal (WhatsApp, kiosk, web chat) tiene su propia convención:

- WhatsApp: ``thread_id = remote_jid`` (ej: ``"+51999..."``).
  Persiste meses, conversación 1-a-1.
- Kiosk: ``thread_id = f"kiosk:{device_id}:{session_uuid}"``.
  Efímero, reset por timeout (~30min).
- Web chat: ``thread_id = session_cookie_id``.
- Telegram: ``thread_id = telegram_chat_id``.

Engine define la **interfaz**. Cada canal implementa la suya.
Engine NO conoce ningún canal concreto.

El AbstractModel ``rapitech.bot.engine`` ya expone
``_resolve_thread_id(state)`` como hook overrideable. Este módulo
provee utilidades adicionales y la clase base ``ThreadIdResolver``
para casos donde se prefiera composición sobre herencia Odoo.
"""

from __future__ import annotations

import secrets
from typing import Mapping


class ThreadIdResolver:
    """Interfaz base para resolver thread_id por canal.

    Subclasea e implementa ``resolve(state)``.

    Ejemplo (canal WhatsApp)::

        class WhatsappThreadResolver(ThreadIdResolver):
            def resolve(self, state):
                jid = (state or {}).get('remote_jid')
                if not jid:
                    raise ValueError("Falta remote_jid en state.")
                return jid

    Ejemplo (canal kiosk)::

        class KioskThreadResolver(ThreadIdResolver):
            def resolve(self, state):
                device = (state or {}).get('device_id') or 'unknown'
                session = (state or {}).get('session_uuid')
                if not session:
                    session = new_session_uuid()
                return f"kiosk:{device}:{session}"
    """

    def resolve(self, state: Mapping) -> str:
        raise NotImplementedError


def new_session_uuid() -> str:
    """Genera un UUID hexadecimal de 16 chars para sesiones efímeras.

    Útil para canales como kiosk donde cada cliente abre una sesión
    nueva (no autenticada) y se descarta al cerrar pantalla.
    """
    return secrets.token_hex(8)
