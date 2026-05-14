# -*- coding: utf-8 -*-
"""Capa AI sobre el canal WhatsApp.

Post F-ARCH.7: el path de respuesta automática vive en
``rapitech_whatsapp_bot_bus`` (LangGraph). Esta capa solo provee:

- ``_handle_incoming_audio_message`` — descarga audio Evolution,
  transcribe con la AI configurada y reusa el handler de texto
  (que en bot_bus apunta al pipeline LangGraph).
- ``_wa_compose_history_messages`` — historial bidireccional
  normalizado ``[{role, content}]`` (genérico, lo consume el
  módulo canal cuando necesite armar contexto LLM).
- Helpers de adjuntos (``_download_audio_attachment``,
  ``_attachment_to_bytes``).

NO contiene contexto de dominio (buses, hoteles, productos).
"""

from __future__ import annotations

import base64
import binascii
import logging
from datetime import timedelta

from odoo import api, fields, models

_logger = logging.getLogger(__name__)


class RapitechWhatsappDispatch(models.AbstractModel):
    _inherit = "rapitech.whatsapp.dispatch"

    @api.model
    def _wa_compose_history_messages(
        self,
        company,
        remote_contact,
        current_text=None,
        max_messages=20,
        hours=24,
    ):
        """Devuelve historial bidireccional ``[{role, content}]``.

        - incoming → ``'user'``, outgoing → ``'assistant'``.
        - Orden cronológico ascendente.
        - Si ``current_text`` viene seteado y no coincide con el
          último turno, se agrega como último ``user``.

        Útil cuando un módulo necesita contexto LLM en formato
        OpenAI/Anthropic-compatible.
        """
        if not company or not remote_contact:
            return []
        horizon = fields.Datetime.now() - timedelta(hours=hours)
        prior = (
            self.env["rapitech.whatsapp.message"]
            .sudo()
            .search(
                [
                    ("company_id", "=", company.id),
                    ("remote_contact", "=", remote_contact),
                    ("direction", "in", ("incoming", "outgoing")),
                    ("create_date", ">=", horizon),
                ],
                order="create_date asc",
                limit=max_messages,
            )
        )
        out = []
        for message in prior:
            body = (message.body or message.response_text or "").strip()
            if not body:
                continue
            role = "user" if message.direction == "incoming" else "assistant"
            out.append({"role": role, "content": body})
        current = (current_text or "").strip()
        if current and (not out or out[-1].get("content") != current):
            out.append({"role": "user", "content": current})
        return out

    @api.model
    def _handle_incoming_audio_message(self, log, payload_context):
        """Transcribe audio con AI y reusa el handler de texto.

        El handler de texto en bot_bus invoca el pipeline LangGraph
        que procesa el transcript igual que un mensaje typed.
        """
        company = payload_context["company"]
        ai = self.env["rapitech.ai.configuration"].sudo().get_for_company(company)
        if not ai:
            log.write(
                {
                    "state": "error",
                    "error_detail": "Sin configuración de IA para la compañía.",
                }
            )
            return False
        if not getattr(ai, "whatsapp_automated_reply", True):
            log.write({"state": "skipped"})
            return False
        attachment = log.attachment_id or self._download_audio_attachment(log, payload_context)
        if not attachment:
            log.write(
                {
                    "state": "error",
                    "media_transcription_state": "error",
                    "error_detail": ("No se pudo obtener el archivo de audio para transcribir."),
                }
            )
            return False
        try:
            audio_bytes = self._attachment_to_bytes(attachment)
            transcript = ai.transcribe_audio(
                audio_bytes,
                mimetype=log.media_mimetype or attachment.mimetype,
                filename=log.media_filename or attachment.name,
            )
        except Exception as error:
            _logger.exception(
                "[%s] Error transcribiendo audio WhatsApp",
                payload_context.get("trace_id") or "--------",
            )
            log.write(
                {
                    "state": "error",
                    "media_transcription_state": "error",
                    "error_detail": str(error)[:500],
                }
            )
            return False
        log.write(
            {
                "body": transcript,
                "media_transcription_state": "done",
                "state": "received",
            }
        )
        payload_context["text"] = transcript
        return self._handle_incoming_text_message(log, payload_context)

    @api.model
    def _download_audio_attachment(self, log, payload_context):
        """Descarga audio Evolution si el webhook no lo trajo embebido."""
        configuration = payload_context["configuration"]
        try:
            media = (
                self.env["rapitech.whatsapp.evolution.api"]
                .sudo()
                .download_media_from_message(
                    configuration,
                    payload_context.get("data") or {},
                )
            )
        except Exception as error:
            # Truncar el error para evitar leak de URL con JID en logs.
            _logger.warning(
                "No se pudo descargar audio WhatsApp: %s",
                str(error)[:200],
            )
            return self.env["ir.attachment"]
        media_info = dict(payload_context.get("media_info") or {})
        media_info.update(
            {
                "base64": media.get("base64") or "",
                "mimetype": (media.get("mimetype") or media_info.get("mimetype") or "audio/ogg"),
                "filename": (media.get("filename") or media_info.get("filename") or "whatsapp-audio.ogg"),
            }
        )
        attachment = self._create_media_attachment(
            configuration,
            payload_context.get("remote_contact"),
            media_info,
        )
        if attachment:
            log.write(
                {
                    "attachment_id": attachment.id,
                    "media_mimetype": media_info.get("mimetype") or False,
                    "media_filename": media_info.get("filename") or False,
                }
            )
        return attachment

    @api.model
    def _attachment_to_bytes(self, attachment):
        """Devuelve los bytes binarios de un adjunto base64."""
        attachment.ensure_one()
        raw = attachment.datas
        if isinstance(raw, str):
            raw = raw.encode("ascii")
        try:
            return base64.b64decode(raw or b"", validate=True)
        except (binascii.Error, ValueError) as error:
            raise ValueError(
                "El adjunto de audio no contiene base64 válido.",
            ) from error
