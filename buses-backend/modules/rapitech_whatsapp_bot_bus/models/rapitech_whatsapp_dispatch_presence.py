# -*- coding: utf-8 -*-
"""Presence + dedupe + persist — auxiliares de orquestación.

- ``handle_presence_update_payload`` recibe webhooks Evolution
  ``presence.update`` y setea ``presence_typing_until`` para diferir
  respuestas mientras el usuario tipea (debounce 5 s).
- ``_wa_memory_is_duplicate_turn`` chequea retries del webhook.
- ``_wa_memory_persist_turn`` deja rows de auditoría in/out con
  duración, slots before/after.
- ``_wa_memory_last_outgoing_body`` lee el último reply enviado
  para auditoría.
"""

from __future__ import annotations

import logging
import time
from datetime import timedelta

from odoo import api, fields, models

_logger = logging.getLogger(__name__)


class RapitechWhatsappDispatchPresence(models.AbstractModel):
    _inherit = "rapitech.whatsapp.dispatch"

    PRESENCE_TYPING_WINDOW_SECONDS = 5
    """Cuánto tiempo después del último `composing` seguimos
    considerando al cliente tipeando. 5 s cubre el caso típico
    'manda 3 mensajes cortos en 2 s' sin diferir tanto que el bot
    parezca colgado."""

    @api.model
    def handle_presence_update_payload(self, payload):
        """Override: si el cliente está ``composing`` o ``recording``,
        setea ``state.presence_typing_until = now + N``. El siguiente
        turno se difiere (procesa el burst completo cuando typing baja).
        """
        result = super().handle_presence_update_payload(payload)
        data = (payload or {}).get("data") or {}
        instance = (payload or {}).get("instance")
        if not instance:
            return result
        wap = self.env["rapitech.whatsapp.configuration"].sudo().get_by_instance_name(instance)
        if not wap:
            return result
        deadline = fields.Datetime.now() + timedelta(
            seconds=self.PRESENCE_TYPING_WINDOW_SECONDS,
        )
        presences = data.get("presences") or {}
        for owner_jid, info in presences.items():
            kind = ((info or {}).get("lastKnownPresence") or "").lower()
            state = self._wa_memory_state(wap.company_id, owner_jid)
            if not state:
                continue
            if kind in ("composing", "recording"):
                state.sudo().write({"presence_typing_until": deadline})
            elif kind in ("paused", "available", "unavailable"):
                state.sudo().write({"presence_typing_until": False})
        return result

    @api.model
    def _wa_memory_is_duplicate_turn(self, state, log):
        """True si ``log.remote_message_id`` ya fue auditado como
        entrante para el mismo state en los últimos 10 minutos.
        Idempotencia contra retries de Evolution/Baileys."""
        if not log or not getattr(log, "remote_message_id", None):
            return False
        Turn = self.env["rapitech.whatsapp.conversation.turn"].sudo()
        horizon = fields.Datetime.subtract(
            fields.Datetime.now(),
            minutes=10,
        )
        dup = Turn.search_count(
            [
                ("state_id", "=", state.id),
                ("direction", "=", "in"),
                ("audio_media_id", "=", log.remote_message_id),
                ("create_date", ">=", horizon),
            ]
        )
        return dup > 0

    @api.model
    def _wa_memory_persist_turn(
        self,
        state,
        wap,
        company,
        remote_contact,
        incoming_text,
        log,
        started_at,
        slots_before,
    ):
        """Row de auditoría in/out. Slots_after los lee del state
        post-LangGraph (LangGraph escribió al checkpoint; el state
        tabla refleja el snapshot vía proyector si está cableado).

        Bumpea `last_turn_at` para que la lista "Conversaciones" del
        admin (filtro default 'Últimas 24 h') muestre el chat.
        """
        slots_after = state._read_slots()
        reply_text = self._wa_memory_last_outgoing_body(company, remote_contact)
        is_audio = getattr(log, "message_type", None) == "audio"
        transcription = incoming_text if is_audio else None

        state.sudo().write({"last_turn_at": fields.Datetime.now()})

        Turn = self.env["rapitech.whatsapp.conversation.turn"].sudo()
        Turn._log_turn(
            state,
            direction="in",
            input_text=incoming_text,
            slots_before=slots_before,
            slots_after=slots_after,
            audio_media_id=getattr(log, "remote_message_id", None),
            transcription=transcription,
            duration_ms=int((time.monotonic() - started_at) * 1000),
            path_used="langgraph",
        )
        if reply_text:
            Turn._log_turn(
                state,
                direction="out",
                response_text=reply_text,
                slots_before=slots_after,
                slots_after=slots_after,
                path_used="langgraph",
            )

    @api.model
    def _wa_memory_last_outgoing_body(self, company, remote_contact):
        """Último mensaje saliente al mismo contacto (el reply que
        acabamos de enviar). Leído de ``rapitech.whatsapp.message``."""
        if not company or not remote_contact:
            return ""
        msg = (
            self.env["rapitech.whatsapp.message"]
            .sudo()
            .search(
                [
                    ("company_id", "=", company.id),
                    ("remote_contact", "=", remote_contact),
                    ("direction", "=", "outgoing"),
                ],
                order="create_date desc",
                limit=1,
            )
        )
        return (msg.body or "").strip() if msg else ""
