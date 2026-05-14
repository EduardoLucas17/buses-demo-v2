# -*- coding: utf-8 -*-
{
    "name": "Rapitech WhatsApp IA",
    "version": "18.0.2.2",
    "category": "Technical",
    "summary": "Capa genérica IA para canal WhatsApp (sin dominio).",
    "description": """
Rapitech WhatsApp IA
====================

Capa **GENÉRICA** que conecta el canal WhatsApp
(``rapitech_whatsapp``) con la capa de IA (``rapitech_ai``). Sin
contexto de dominio (no sabe de buses, hoteles, productos).

Qué hace
--------

- **Respuestas automáticas IA**: cuando llega un mensaje de texto
  por WhatsApp y el contacto NO está en handoff humano, llama al
  LLM configurado y manda la respuesta de vuelta.
- **Transcripción de audio**: descarga audio desde Evolution API,
  llama ``ai.transcribe_audio()`` y reusa el flujo de respuesta
  por texto sobre el transcript.
- **Hooks ``_wa_domain_*``**: AbstractModel
  ``rapitech.whatsapp.dispatch`` con extension points que módulos
  de dominio (``rapitech_whatsapp_bot_bus``, futuros mercado /
  hotel) sobreescriben para inyectar contexto de negocio en el
  prompt del LLM.

Qué expone
----------

- Modelo extendido ``rapitech.ai.configuration`` con el flag
  ``whatsapp_automated_reply``.
- Modelo extendido ``rapitech.whatsapp.dispatch`` (AbstractModel)
  con métodos ``_handle_incoming_audio_message`` (transcribe →
  reusa text handler), ``_wa_compose_history_messages`` (historial
  bidireccional ``[{role, content}]``), helpers de adjuntos
  (``_download_audio_attachment``, ``_attachment_to_bytes``).

Consumers
---------

- ``rapitech_whatsapp_bot_bus``: provee el ``_handle_incoming_text_message``
  que invoca el pipeline LangGraph. Audio entrante usa el handler
  de esta capa, transcribe, y delega al handler de texto.
- Módulos futuros de dominio (mercado, hotel, soporte) seguirán
  el mismo patrón.

NO hace
-------

- NO sabe de bus, mercado, hotel ni dominios específicos.
- NO contiene templates Jinja con frases de venta.
- NO importa ``bus.point``, ``bus.route`` ni equivalentes.
- NO maneja state persistente de conversaciones (eso es
  responsabilidad de canal+dominio en ``rapitech_whatsapp_bot_X``).
""",
    "author": "Rapid Technologies SAC",
    "website": "https://www.rapi.tech",
    "depends": ["rapitech_ai", "rapitech_whatsapp"],
    "data": [
        "views/rapitech_ai_configuration_form.xml",
    ],
    "license": "LGPL-3",
    "installable": True,
    "application": False,
}
