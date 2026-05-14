# -*- coding: utf-8 -*-
"""Ring-buffer de auditoría por turno de conversación.

Soporte necesita responder a «¿por qué Moqi dijo X?» sin ir al log
crudo de Gemini o al texto pegado en el chat. Cada turno deja un
registro con:

* el texto de entrada (o la transcripción, si el mensaje vino en audio),
* el estado de slots **antes** del merge,
* el patch que el extractor/LLM propuso,
* el estado de slots **después** del merge,
* la respuesta que el bot terminó enviando,
* el JSON crudo del planner para debug.

Rotación: un cron diario borra turnos > 30 días. Los agentes de soporte
no miran más atrás que eso; guardar indefinidamente llenaría la DB.
"""

from __future__ import annotations

import json
import logging
from datetime import timedelta

from odoo import api, fields, models

_logger = logging.getLogger(__name__)


TURN_RETENTION_DAYS = 30
"""Antigüedad máxima de un turn antes de pasar al cron de borrado."""


class RapitechWhatsappConversationTurn(models.Model):
    _name = "rapitech.whatsapp.conversation.turn"
    _description = "Turno auditado de conversación WhatsApp"
    _order = "create_date desc"
    _rec_name = "create_date"

    state_id = fields.Many2one(
        "rapitech.whatsapp.conversation.state",
        string="Estado",
        required=True,
        ondelete="cascade",
        index=True,
    )
    company_id = fields.Many2one(
        related="state_id.company_id",
        store=True,
        index=True,
        readonly=True,
    )
    remote_jid = fields.Char(
        related="state_id.remote_jid",
        store=True,
        index=True,
        readonly=True,
    )
    direction = fields.Selection(
        [("in", "Entrante"), ("out", "Saliente")],
        string="Dirección",
        required=True,
    )
    input_text = fields.Text(string="Texto de entrada")
    slots_before_json = fields.Text(string="Slots antes (JSON)")
    slots_after_json = fields.Text(string="Slots después (JSON)")
    response_text = fields.Text(string="Respuesta enviada")
    planner_raw = fields.Text(
        string="Planner crudo",
        help="Respuesta JSON cruda del LLM, útil para debug.",
    )
    duration_ms = fields.Integer(
        string="Duración (ms)",
        help="Latencia total del turno (incluye STT si aplicó).",
    )
    audio_media_id = fields.Char(
        string="Audio media ID",
        help="Identificador del adjunto cuando el turno vino de un mensaje de voz.",
    )
    transcription = fields.Text(
        string="Transcripción",
        help="Texto transcrito del audio entrante (si aplica).",
    )
    slot_ack_json = fields.Char(
        string="Slot ack del LLM",
        help=(
            "Lista JSON de slots que el LLM dice haber entendido en este "
            'turno. Ejemplo: ["passenger_count"]. Permite detectar drift '
            "entre lo que dijo el usuario y lo que el bot confirmó."
        ),
    )
    tool_calls_json = fields.Text(
        string="Tool calls del LLM",
        help=(
            "Lista JSON de las llamadas a tools que el LLM hizo en este "
            'turno. Cada item: {"name": "search_trips", "arguments": {...}}. '
            "Vacío en turnos donde el LLM solo respondió texto."
        ),
    )
    tool_results_json = fields.Text(
        string="Resultados de tools",
        help=(
            "Resultados que devolvieron los handlers para los tool_calls "
            "del turno. Útil para soporte: ver si el LLM razonó sobre data "
            "real o sobre un error del backend."
        ),
    )
    path_used = fields.Selection(
        [
            ("tools", "Tool calling"),
            ("structured", "Prompt estructurado"),
            ("free", "Texto libre"),
            ("handoff", "Handoff short-circuit"),
            ("langgraph", "LangGraph FSM"),
        ],
        string="Pipeline usado",
        help="Qué camino del dispatcher procesó este turno.",
    )
    intent = fields.Selection(
        [
            ("provide_slot", "Dio un dato"),
            ("change_subject", "Cambio de tema"),
            ("smalltalk", "Smalltalk / saludo"),
            ("off_topic", "Fuera de tema"),
            ("unknown", "Indeterminado"),
        ],
        string="Intent",
        default="unknown",
        help=(
            "Categorización que el LLM asigna al turno. `change_subject` "
            "dispara limpieza de slots conflictivos en el siguiente merge; "
            "`off_topic` no persiste nada."
        ),
    )

    # ------------------------------------------------------------------
    # Helpers de escritura
    # ------------------------------------------------------------------

    @api.model
    def _log_turn(
        self,
        state,
        direction,
        input_text=None,
        slots_before=None,
        slots_after=None,
        response_text=None,
        planner_raw=None,
        duration_ms=None,
        audio_media_id=None,
        transcription=None,
        slot_ack=None,
        intent=None,
        tool_calls=None,
        tool_results=None,
        path_used=None,
    ):
        """Crea un registro de auditoría. Todos los argumentos excepto
        `state` y `direction` son opcionales — así el dispatcher puede
        loggear un entrante antes de haber llamado al LLM y completar los
        datos con otro `_log_turn` al enviar la respuesta (o crear dos
        turns, uno 'in' y uno 'out')."""
        if not state:
            return self.browse()
        payload = {
            "state_id": state.id,
            "direction": direction,
            "input_text": input_text or None,
            "slots_before_json": self._dump(slots_before),
            "slots_after_json": self._dump(slots_after),
            "response_text": response_text or None,
            "planner_raw": planner_raw or None,
            "duration_ms": duration_ms or 0,
            "audio_media_id": audio_media_id or None,
            "transcription": transcription or None,
            "slot_ack_json": self._dump(slot_ack) if slot_ack else None,
            "intent": intent or None,
            "tool_calls_json": self._dump(tool_calls) if tool_calls else None,
            "tool_results_json": self._dump(tool_results) if tool_results else None,
            "path_used": path_used or None,
        }
        return self.sudo().create(payload)

    @staticmethod
    def _dump(value):
        if value is None:
            return None
        if isinstance(value, str):
            return value
        try:
            return json.dumps(value, ensure_ascii=False, default=str)
        except (TypeError, ValueError):
            return None

    # ------------------------------------------------------------------
    # Cron
    # ------------------------------------------------------------------

    @api.model
    def cron_gc_old_turns(self):
        """Borra turnos más viejos que `TURN_RETENTION_DAYS`."""
        cutoff = fields.Datetime.now() - timedelta(days=TURN_RETENTION_DAYS)
        old = self.sudo().search([("create_date", "<", cutoff)])
        if old:
            count = len(old)
            old.unlink()
            _logger.info(
                "rapitech_whatsapp_memory: borrados %d turns con > %d días.",
                count,
                TURN_RETENTION_DAYS,
            )
            return count
        return 0
