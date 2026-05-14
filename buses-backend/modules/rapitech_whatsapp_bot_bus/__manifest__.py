# -*- coding: utf-8 -*-
{
    "name": "Rapitech WhatsApp Bot — Bus Booking",
    "version": "18.0.1.1.0",
    "summary": (
        "Bot conversacional WhatsApp ESPECÍFICO del dominio venta "
        "de pasajes de bus. Hereda dominio bus_booking + agrega "
        "renderers + dispatch canal WhatsApp."
    ),
    "description": """
Rapitech WhatsApp Bot — Bus Booking
====================================

**Bot WhatsApp específico del dominio venta de pasajes de bus.**

Hereda el dominio ``rapitech.bot.bus_booking`` (lógica de venta) y
agrega la capa canal WhatsApp:

- **AbstractModel ``rapitech.bot.whatsapp.bus``**: registra
  ``WhatsappBusRenderer`` en config + resuelve thread_id =
  ``state['remote_jid']``.
- **WhatsappBusRenderer**: implementación del contrato
  ``BusBookingRenderer`` para WhatsApp (texto Jinja con markdown
  ``*bold*`` + emojis + attachments PNG seat map / PDF voucher).
- **Dispatch del canal**: pipeline que recibe webhooks Evolution API,
  acquire_lock, auditoría, invoca grafo, envía respuesta.
- **Conversation state + turn**: persistencia + auditoría por chat.
- **Configuration**: extiende ``rapitech.whatsapp.configuration`` con
  persona_id, kiosk_persona_id, etc.
- **Handoff token**: handoff humano con token firmado HMAC.

Convención de naming:

- ``rapitech_whatsapp_bot_bus`` = canal WhatsApp + dominio bus_booking.
- Si mañana hay otros dominios en WhatsApp:
  ``rapitech_whatsapp_bot_mercado``, ``rapitech_whatsapp_bot_hotel``,
  etc — cada uno hereda su dominio + canal WhatsApp.

Reemplaza progresivamente a ``rapitech_whatsapp_memory``. Mientras
F-ARCH.4 esté en progreso, wapp_memory queda como SHIM total para
``rapitech.theme``.
""",
    "category": "Tools",
    "author": "Rapitech",
    "website": "https://rapi.tech",
    "license": "LGPL-3",
    "depends": [
        "rapitech_bot_engine",
        "rapitech_bot_persona",
        "rapitech_bot_bus_booking",
        "rapitech_whatsapp",
        "rapitech_whatsapp_ai",
        # F-ARCH.6: extensiones bus-context absorbidas desde
        # rapitech_context_kiosk eliminado.
        "dev_bus_booking_management_system",
        "rapitech_mercado_pago",
    ],
    "data": [
        "security/ir.model.access.csv",
        "data/ir_cron.xml",
        # F-ARCH.6.b: cron movido desde rapitech_context_kiosk.
        "data/ir_cron_prune.xml",
        "views/rapitech_whatsapp_conversation_state_views.xml",
        "views/rapitech_whatsapp_conversation_turn_views.xml",
        "views/rapitech_whatsapp_configuration_views.xml",
        # F-ARCH.6.b: extension bus-context form.
        "views/rapitech_whatsapp_configuration_bus_ext_views.xml",
    ],
    "assets": {
        "web.assets_backend": [
            "rapitech_whatsapp_bot_bus/static/src/scss/wa_chat_transcript.scss",
        ],
    },
    "installable": True,
    "application": False,
    "auto_install": False,
}
