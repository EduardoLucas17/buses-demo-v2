# -*- coding: utf-8 -*-
"""LangGraph turn handler — invoca ``rapitech.bot.whatsapp.bus``.

Path moderno: el AbstractModel inyecta renderer + env + checkpoint
delta automáticamente. Este módulo solo orquesta envío post-invoke
(attachments + texto) vía Evolution API.
"""

from __future__ import annotations

import logging

from odoo import api, models

_logger = logging.getLogger(__name__)


class RapitechWhatsappDispatchLangGraph(models.AbstractModel):
    _inherit = "rapitech.whatsapp.dispatch"

    @api.model
    def _wa_handle_langgraph_turn(
        self,
        company,
        remote_contact,
        log,
        payload_context,
        incoming_text,
    ):
        """Invoca el grafo LangGraph para este turno.

        Delega a ``rapitech.bot.whatsapp.bus.invoke()`` que maneja:
        - Inyección de ``WhatsappBusRenderer``.
        - Checkpoint delta (primer turn = seed, siguientes = delta).
        - ``env`` en config para acceso a modelos Odoo.

        Post-invoke: envía attachments y texto vía Evolution API.

        Returns: dict con ``{send_ok, reply_text, attachments_sent}``.
        """
        Bot = self.env["rapitech.bot.whatsapp.bus"]
        try:
            out = Bot.invoke(
                incoming_text,
                state_extra={
                    "remote_jid": remote_contact or "unknown",
                    "company_id": company.id,
                },
                config_extra={"recursion_limit": 30},
            )
        except Exception as error:
            _logger.exception("LangGraph invoke falló: %s", error)
            self._send_text_reply(
                log,
                payload_context,
                "Disculpa, tuve un problema técnico. Intenta de nuevo en unos segundos.",
            )
            return {"send_ok": False, "reason": "invoke_error"}

        # Enviar attachments (imágenes) ANTES del texto.
        attachments = out.get("attachments") or []
        for att in attachments:
            if att.get("type") == "image" and att.get("bytes"):
                try:
                    self._send_image_reply(
                        log,
                        payload_context,
                        att["bytes"],
                        caption=att.get("caption") or "",
                    )
                except Exception:
                    _logger.exception("LangGraph send_image falló")
        if attachments:
            Bot._update_checkpoint(
                remote_contact or "unknown",
                {"attachments": []},
            )

        reply_text = (out.get("last_outbound") or "").strip()
        if not reply_text:
            reply_text = "..."
        send_ok = self._send_text_reply(log, payload_context, reply_text)
        return {
            "send_ok": bool(send_ok),
            "reply_text": reply_text,
            "attachments_sent": len(attachments),
            "current_step": out.get("current_step"),
        }
