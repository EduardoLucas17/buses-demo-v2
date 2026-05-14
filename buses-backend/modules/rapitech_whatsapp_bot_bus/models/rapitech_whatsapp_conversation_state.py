# -*- coding: utf-8 -*-
"""Estado persistente de conversación WhatsApp por contacto.

Una fila única por (company_id, remote_jid). El campo `slots_json`
mantiene el estado confirmado de lo que el usuario ya dijo en turnos
anteriores (origen, destino, fecha, hora, cantidad de pasajeros,
asientos, DNI, email, etc.). El dispatcher lo lee al inicio de cada
turno y commitea el patch al final.

Por qué este modelo existe: sin él, el bot rearma el estado desde el
texto del chat en cada turno y como el historial solo incluye mensajes
entrantes, los datos que el bot dedujo y confirmó en su respuesta
anterior («anotado, 2 personas») se pierden. Este registro es la
fuente de verdad del estado entre turnos.
"""

from __future__ import annotations

import json
import logging
from datetime import timedelta

from markupsafe import Markup, escape
from odoo import _, api, fields, models
from odoo.exceptions import UserError

_logger = logging.getLogger(__name__)


DEFAULT_TTL_HOURS = 24
"""TTL por defecto del estado. Configurable por compañía en
`rapitech.whatsapp.configuration.conversation_state_ttl_hours`. Si el
usuario vuelve a escribir pasadas las 24 h el bot arranca limpio —
evita resucitar un viaje viejo que el cliente ya dio por cerrado."""


LOCK_DEFAULT_TIMEOUT_SECONDS = 30
"""Cuánto tiempo puede quedar `locked_until` en el futuro sin que
consideremos el lock colgado. Un turno normal tarda < 10 s (incluye la
llamada a Gemini). Si el proceso muere entre `acquire` y `release`,
al próximo turno el lock se ve vencido y se retoma."""


class RapitechWhatsappConversationState(models.Model):
    _name = "rapitech.whatsapp.conversation.state"
    _description = "Estado de conversación WhatsApp por contacto"
    _order = "last_turn_at desc"
    _rec_name = "remote_jid"

    company_id = fields.Many2one(
        "res.company",
        string="Compañía",
        required=True,
        index=True,
        default=lambda self: self.env.company,
    )
    remote_jid = fields.Char(
        string="JID del contacto",
        required=True,
        index=True,
        help=("Identificador del contacto en Baileys/Evolution (p. ej. 51999888777@s.whatsapp.net)."),
    )
    partner_id = fields.Many2one(
        "res.partner",
        string="Contacto Odoo",
        index=True,
        help="Ficha de Odoo asociada al pasajero (si la hay).",
    )
    slots_json = fields.Text(
        string="Estado (JSON)",
        default="{}",
        help="Diccionario JSON con los slots confirmados del viaje actual.",
    )
    last_turn_at = fields.Datetime(
        string="Último turno",
        index=True,
    )
    ttl_hours = fields.Integer(
        string="TTL (horas)",
        default=DEFAULT_TTL_HOURS,
        help="Cuántas horas sin actividad antes de limpiar los slots.",
    )
    active = fields.Boolean(default=True)
    locked_until = fields.Datetime(
        string="Locked hasta",
        help=(
            "Soft-lock para evitar double-reply cuando llegan dos webhooks "
            "casi simultáneos para el mismo contacto. Un cron barre los "
            "locks colgados."
        ),
    )
    turn_count = fields.Integer(
        string="Turnos registrados",
        compute="_compute_turn_count",
        store=False,
    )
    turn_ids = fields.One2many(
        "rapitech.whatsapp.conversation.turn",
        "state_id",
        string="Turnos",
    )
    chat_transcript_html = fields.Html(
        string="Transcripción tipo chat",
        compute="_compute_chat_transcript_html",
        sanitize=False,
        help="Render estilo WhatsApp del historial de turnos. No editable.",
    )
    manual_reply_text = fields.Char(
        string="Responder manualmente",
        help="Texto que se enviará al contacto al pulsar «Enviar respuesta».",
    )
    summary_text = fields.Text(
        string="Resumen histórico",
        help=(
            "Resumen comprimido del historial anterior al último "
            "`summary_until_turn_id`. Lo arma el cron summarizer cuando "
            "la conversación supera N turnos. Se inyecta como mensaje "
            "`system` antes de los últimos turnos verbatim para que el "
            "LLM tenga contexto sin gastar tokens en cada mensaje viejo."
        ),
    )
    presence_typing_until = fields.Datetime(
        string="Cliente escribiendo hasta",
        help=(
            "Si está en el futuro, el cliente está tipeando ahora. El "
            "dispatcher posterga la respuesta hasta que termine — evita "
            "que el bot conteste 3 veces seguidas cuando el cliente "
            "manda 3 mensajes rápidos. Lo setea PRESENCE_UPDATE."
        ),
    )
    summary_until_turn_id = fields.Many2one(
        "rapitech.whatsapp.conversation.turn",
        string="Resumido hasta turno",
        ondelete="set null",
        help=(
            "Último turno incluido en `summary_text`. El composer del "
            "pipeline tool-calling toma este turno + todos los siguientes "
            "verbatim, y los anteriores se asumen comprimidos en el resumen."
        ),
    )

    _sql_constraints = [
        (
            "uniq_company_jid",
            "unique(company_id, remote_jid)",
            "Solo puede existir un estado por contacto por compañía.",
        ),
    ]

    # ------------------------------------------------------------------
    # Lookup / creación
    # ------------------------------------------------------------------

    @api.model
    def _get_or_create(self, company, remote_jid):
        """Devuelve (o crea) la fila del contacto. Nunca levanta por race:
        el `_sql_constraints` garantiza unicidad y en ese caso hacemos
        re-`search` para recuperar la que ganó."""
        if not company or not remote_jid:
            raise UserError(_("company y remote_jid son obligatorios."))
        domain = [
            ("company_id", "=", company.id),
            ("remote_jid", "=", remote_jid),
        ]
        state = self.sudo().search(domain, limit=1)
        if state:
            return state
        ttl = self._resolve_ttl_hours(company)
        try:
            state = self.sudo().create(
                {
                    "company_id": company.id,
                    "remote_jid": remote_jid,
                    "ttl_hours": ttl,
                    "slots_json": "{}",
                }
            )
        except Exception:
            # Race: otro worker creó la fila entre `search` y `create`.
            state = self.sudo().search(domain, limit=1)
            if not state:
                raise
        return state

    @api.model
    def _resolve_ttl_hours(self, company):
        wap = self.env["rapitech.whatsapp.configuration"].sudo().search([("company_id", "=", company.id)], limit=1)
        ttl = wap.conversation_state_ttl_hours if wap and wap.conversation_state_ttl_hours else DEFAULT_TTL_HOURS
        return max(1, int(ttl))

    # ------------------------------------------------------------------
    # Slots (lectura / merge)
    # ------------------------------------------------------------------

    def _read_slots(self):
        """Parsea `slots_json` y devuelve dict. Tolera JSON roto (devuelve
        {} y loggea warning) para no romper el turno."""
        self.ensure_one()
        raw = (self.slots_json or "").strip()
        if not raw:
            return {}
        try:
            data = json.loads(raw)
        except (ValueError, TypeError):
            _logger.warning(
                "conversation.state %s: slots_json corrupto, reseteo a {}. Raw: %r",
                self.id,
                raw[:400],
            )
            return {}
        return data if isinstance(data, dict) else {}

    def merge_patch(self, patch):
        """Aplica un patch al estado actual. Reglas:

        * Solo claves tipo str. Valores None/'' se ignoran (no sobrescriben).
        * Si la clave no existe o está vacía, se escribe.
        * Si ya existe con valor, solo se sobrescribe cuando el patch trae
          el mismo valor (ack idempotente) o cuando el patch trae
          explícitamente una marca de cambio de intent. Los cambios de
          intent no se hacen en este método — los maneja el dispatcher con
          `clear_slots()` antes de llamar a `merge_patch`.

        Devuelve el dict resultante (post-merge) para que el caller arme
        el turn de auditoría.
        """
        self.ensure_one()
        if not isinstance(patch, dict):
            raise UserError(_("El patch debe ser un dict."))
        current = self._read_slots()
        merged = dict(current)
        for key, value in patch.items():
            if not isinstance(key, str):
                continue
            if value is None:
                continue
            if isinstance(value, str) and not value.strip():
                continue
            existing = merged.get(key)
            if existing in (None, "", [], {}):
                merged[key] = value
                continue
            # Idempotencia: mismo valor es no-op.
            if existing == value:
                continue
            # Listas: hacer union preservando orden (caso DNIs múltiples,
            # asientos, etc.). Si el patch trae elementos nuevos los
            # añadimos al final; si trae solo subset, no-op.
            if isinstance(existing, list) and isinstance(value, list):
                seen = list(existing)
                changed = False
                for item in value:
                    if item not in seen:
                        seen.append(item)
                        changed = True
                if changed:
                    merged[key] = seen
                continue
            # Conflicto: registramos pero NO sobrescribimos desde acá. El
            # dispatcher debe decidir si es un cambio de intent (y en ese
            # caso llamar a clear_slots primero) o si confía en el nuevo
            # valor (y entonces escribe con merge_patch tras clear).
            _logger.info(
                "conversation.state %s: patch ignorado en %r (%r → %r). "
                "Llamá clear_slots() si el usuario cambió de opinión.",
                self.id,
                key,
                existing,
                value,
            )
        self.sudo().write(
            {
                "slots_json": json.dumps(merged, ensure_ascii=False),
                "last_turn_at": fields.Datetime.now(),
            }
        )
        return merged

    def clear_slots(self, keys=None):
        """Resetea todo el estado o solo las claves pasadas. Úsalo cuando
        el usuario explícitamente cambia de viaje («no, mejor mañana»,
        «ya no quiero ir a Chiclayo, ahora a Trujillo»)."""
        self.ensure_one()
        if keys is None:
            self.sudo().write({"slots_json": "{}"})
            return {}
        current = self._read_slots()
        for key in keys:
            current.pop(key, None)
        self.sudo().write(
            {
                "slots_json": json.dumps(current, ensure_ascii=False),
            }
        )
        return current

    # ------------------------------------------------------------------
    # Lock (soft, basado en datetime; no depende de pg_advisory)
    # ------------------------------------------------------------------

    def acquire_lock(self, timeout_seconds=LOCK_DEFAULT_TIMEOUT_SECONDS):
        """Intenta tomar el lock. Devuelve True si lo logró, False si ya
        estaba tomado por otro worker y no está vencido.

        Implementación: `SELECT ... FOR UPDATE` a nivel de fila +
        comparación de `locked_until` contra `now()`. No usamos
        `pg_advisory_lock` para mantener el lock visible como dato y
        expirable por tiempo (si un worker muere, el próximo turno lo
        recoge sin intervención manual).
        """
        self.ensure_one()
        now = fields.Datetime.now()
        self.env.cr.execute(
            """
            SELECT locked_until
              FROM rapitech_whatsapp_conversation_state
             WHERE id = %s
               FOR UPDATE
            """,
            (self.id,),
        )
        row = self.env.cr.fetchone()
        if row is None:
            return False
        locked_until = row[0]
        if locked_until and locked_until > now:
            return False
        self.env.cr.execute(
            """
            UPDATE rapitech_whatsapp_conversation_state
               SET locked_until = %s
             WHERE id = %s
            """,
            (now + timedelta(seconds=timeout_seconds), self.id),
        )
        self.invalidate_recordset(["locked_until"])
        return True

    def release_lock(self):
        self.ensure_one()
        self.env.cr.execute(
            """
            UPDATE rapitech_whatsapp_conversation_state
               SET locked_until = NULL
             WHERE id = %s
            """,
            (self.id,),
        )
        self.invalidate_recordset(["locked_until"])

    # ------------------------------------------------------------------
    # TTL (cron)
    # ------------------------------------------------------------------

    @api.model
    def cron_expire_stale(self):
        """Limpia `slots_json` de filas donde `now - last_turn_at > ttl_hours`.
        No borra la fila (queremos conservar la relación con partner_id y el
        historial de turns) — solo resetea el diccionario de slots.
        """
        now = fields.Datetime.now()
        stale = self.sudo().search(
            [
                ("last_turn_at", "!=", False),
                ("slots_json", "not in", ["{}", "", False]),
            ]
        )
        cleared = 0
        for state in stale:
            ttl_hours = state.ttl_hours or DEFAULT_TTL_HOURS
            if state.last_turn_at + timedelta(hours=ttl_hours) > now:
                continue
            state.sudo().write({"slots_json": "{}"})
            cleared += 1
        if cleared:
            _logger.info(
                "rapitech_whatsapp_memory: TTL expiró en %d estados.",
                cleared,
            )
        return cleared

    # ------------------------------------------------------------------
    # Summarizer + composer para el pipeline tool-calling
    # ------------------------------------------------------------------

    SUMMARY_THRESHOLD_TURNS = 30
    """Cuántos turnos sin resumir admitimos antes de comprimir. Sin esto
    el payload al LLM crece sin techo y el costo por turno escala
    linealmente con la antigüedad del chat."""

    SUMMARY_KEEP_LAST = 12
    """Cuántos turnos verbatim quedan en pie tras una corrida del
    summarizer. Los turnos > antigüedad de este corte se condensan a
    `summary_text`."""

    DEFAULT_TOKEN_CAP = 6000
    """Cap aproximado de tokens para el payload conversacional. Con
    Gemini Flash (1M ctx) sobra; lo dejamos como techo defensivo para
    no enviar 50K tokens de historia si el cron de summarizer se trabó.
    1 token ≈ 4 caracteres ES (conservador)."""

    @api.model
    def cron_compact_old_turns(self):
        """Recorre estados con > `SUMMARY_THRESHOLD_TURNS` turnos sin
        comprimir y los resume vía LLM. Idempotente: si no hay nada que
        hacer, sale silencioso."""
        candidates = self.sudo().search([("active", "=", True)])
        compacted = 0
        for state in candidates:
            if state._compact_history_if_needed():
                compacted += 1
        if compacted:
            _logger.info(
                "rapitech_whatsapp_memory: %d states comprimidos en cron.",
                compacted,
            )
        return compacted

    def _compact_history_if_needed(self):
        """Si los turnos no comprimidos superan el threshold, llama al
        LLM para resumir todos menos los últimos `SUMMARY_KEEP_LAST` y
        guarda el resumen en `summary_text`. Devuelve True si hizo
        compresión."""
        self.ensure_one()
        TurnModel = self.env["rapitech.whatsapp.conversation.turn"].sudo()
        domain = [("state_id", "=", self.id)]
        if self.summary_until_turn_id:
            domain.append(("id", ">", self.summary_until_turn_id.id))
        turns_pending = TurnModel.search(domain, order="id asc")
        if len(turns_pending) <= self.SUMMARY_THRESHOLD_TURNS:
            return False
        cutoff = len(turns_pending) - self.SUMMARY_KEEP_LAST
        to_summarize = turns_pending[:cutoff]
        if not to_summarize:
            return False
        try:
            new_summary = self._call_summarizer_llm(to_summarize)
        except Exception as error:
            _logger.exception(
                "state %s: summarizer LLM falló, dejo el state sin comprimir: %s",
                self.id,
                error,
            )
            return False
        if not new_summary:
            return False
        merged_summary = self._merge_summaries(self.summary_text, new_summary)
        self.sudo().write(
            {
                "summary_text": merged_summary,
                "summary_until_turn_id": to_summarize[-1].id,
            }
        )
        return True

    def _call_summarizer_llm(self, turns):
        """Llama al provider activo para resumir turnos viejos. El prompt
        pide un resumen factual, sin opinión, en bullets. Si no hay AI
        config, devuelve None y el caller no actualiza el state."""
        self.ensure_one()
        ai = (
            self.env["rapitech.ai.configuration"]
            .sudo()
            .get_for_company(
                self.company_id,
            )
        )
        if not ai or not (ai.api_key or "").strip():
            return None
        lines = []
        for turn in turns:
            tag = "👤" if turn.direction == "in" else "🤖"
            text = (turn.input_text or turn.response_text or "").strip()
            if text:
                lines.append(f"{tag} {text}")
        if not lines:
            return None
        previous = (self.summary_text or "").strip()
        instruction = (
            "Eres un resumidor factual de chats. Recibes un fragmento de "
            "una conversación de venta de pasajes. Devuelve un resumen "
            "corto en bullets (máx. 10) de los HECHOS confirmados: "
            "origen/destino/fecha/horario/pasajeros/asientos/datos del "
            "cliente/intentos de pago. No incluyas opiniones ni promesas "
            "del bot que no se concretaron. Español Perú, tono neutro."
        )
        user_text = ("Resumen previo (si existe):\n%s\n\n--- Nuevos turnos a integrar ---\n%s") % (
            previous or "(ninguno)",
            "\n".join(lines),
        )
        try:
            return ai.generate_reply(
                user_text=user_text,
                system_instruction=instruction,
            )
        except Exception:
            _logger.exception("summarizer: generate_reply falló")
            return None

    @staticmethod
    def _merge_summaries(previous, new):
        """Concatena resumen viejo + resumen nuevo. El LLM ya integra el
        previo en el `user_text` cuando puede, pero como red de
        seguridad guardamos la concatenación si algo falla."""
        previous = (previous or "").strip()
        new = (new or "").strip()
        if not previous:
            return new
        if not new:
            return previous
        # Si el nuevo summary ya incorpora hechos del viejo (lo pedimos
        # explícitamente en el prompt), se reemplaza completo. El LLM
        # devuelve resumen consolidado, no incremental.
        return new

    def compose_messages_for_llm(
        self,
        current_text=None,
        max_recent_turns=None,
        token_cap=None,
    ):
        """Arma la lista `[{role, content}]` que se manda a
        `generate_with_tools`. Estructura:

            * `system` opcional con `summary_text` (si hay).
            * Últimos N turnos verbatim (incoming + outgoing).
            * Mensaje actual del usuario (si pasaste `current_text`).

        Aplica un cap aproximado de tokens descartando los turnos más
        viejos primero; el `summary_text` queda intacto porque
        representa una compresión ya pagada del histórico previo.
        """
        self.ensure_one()
        keep = max_recent_turns or self.SUMMARY_KEEP_LAST
        cap = token_cap or self.DEFAULT_TOKEN_CAP

        TurnModel = self.env["rapitech.whatsapp.conversation.turn"].sudo()
        domain = [("state_id", "=", self.id)]
        if self.summary_until_turn_id:
            domain.append(("id", ">", self.summary_until_turn_id.id))
        recent_turns = TurnModel.search(
            domain,
            order="id desc",
            limit=keep,
        )
        # search devolvió desc; invertimos para mantener orden cronológico.
        recent_turns = recent_turns.sorted(key=lambda r: r.id)

        messages = []
        if (self.summary_text or "").strip():
            messages.append(
                {
                    "role": "system",
                    "content": ("Resumen del historial previo de esta conversación:\n" + self.summary_text.strip()),
                }
            )
        for turn in recent_turns:
            text = (turn.input_text or turn.response_text or "").strip()
            if not text:
                continue
            role = "user" if turn.direction == "in" else "assistant"
            messages.append({"role": role, "content": text})
        if current_text and (not messages or messages[-1].get("content") != current_text.strip()):
            messages.append(
                {
                    "role": "user",
                    "content": current_text.strip(),
                }
            )

        # Cap de tokens: estimación grosera (4 chars/token) y poda de
        # los turnos más viejos hasta encajar. El `system` con el
        # resumen es intocable.
        approx_tokens = sum(len(msg.get("content") or "") for msg in messages) // 4
        if approx_tokens <= cap:
            return messages
        # Separamos system (intocable) del resto.
        system_msgs = [m for m in messages if m.get("role") == "system"]
        rest = [m for m in messages if m.get("role") != "system"]
        while rest and approx_tokens > cap:
            dropped = rest.pop(0)
            approx_tokens -= len(dropped.get("content") or "") // 4
        return system_msgs + rest

    @api.model
    def cron_release_dangling_locks(self):
        """Suelta locks que quedaron colgados porque el proceso que los
        tomó se murió. Como `locked_until` tiene timeout propio, esto es
        una red de seguridad: marca la fila como liberada y loggea."""
        now = fields.Datetime.now()
        dangling = self.sudo().search(
            [
                ("locked_until", "!=", False),
                ("locked_until", "<", now),
            ]
        )
        if dangling:
            dangling.sudo().write({"locked_until": False})
            _logger.warning(
                "rapitech_whatsapp_memory: liberados %d locks vencidos.",
                len(dangling),
            )
        return len(dangling)

    # ------------------------------------------------------------------
    # Misc
    # ------------------------------------------------------------------

    @api.depends("turn_ids")
    def _compute_turn_count(self):
        for rec in self:
            rec.turn_count = len(rec.turn_ids)

    @api.depends(
        "turn_ids",
        "turn_ids.direction",
        "turn_ids.input_text",
        "turn_ids.response_text",
        "turn_ids.transcription",
        "turn_ids.intent",
        "turn_ids.slot_ack_json",
        "turn_ids.create_date",
    )
    def _compute_chat_transcript_html(self):
        for rec in self:
            turns = rec.turn_ids.sorted(key=lambda t: (t.create_date or fields.Datetime.now(), t.id))
            parts = [
                '<div class="o_wa_chat_window">',
                '<div class="o_wa_chat_header">',
                '<span class="o_wa_chat_avatar">📱</span>',
                f'<div class="o_wa_chat_header_info">'
                f'<div class="o_wa_chat_header_name">{escape(rec.remote_jid or "Sin contacto")}</div>'
                f'<div class="o_wa_chat_header_status">'
                f"{len(turns)} turnos · TTL {rec.ttl_hours}h"
                f"</div></div></div>",
                '<div class="o_wa_chat_body">',
            ]
            if not turns:
                parts.append('<div class="o_wa_chat_empty text-muted text-center py-5">Sin mensajes todavía.</div>')
            else:
                last_day = None
                for t in turns:
                    ts = t.create_date
                    if ts and (last_day is None or ts.date() != last_day):
                        last_day = ts.date()
                        parts.append(f'<div class="o_wa_chat_day">{escape(last_day.strftime("%d/%m/%Y"))}</div>')
                    side = "in" if t.direction == "in" else "out"
                    bubble_class = "o_wa_bubble_in" if side == "in" else "o_wa_bubble_out"
                    body = (t.response_text if side == "out" else (t.transcription or t.input_text)) or ""
                    body_html = escape(body).replace("\n", Markup("<br/>"))
                    time_str = escape(ts.strftime("%H:%M")) if ts else ""
                    tick = Markup('<span class="o_wa_tick">✓✓</span>') if side == "out" else ""
                    parts.append(
                        f'<div class="o_wa_bubble_row {bubble_class}_row">'
                        f'<div class="o_wa_bubble {bubble_class}">'
                        f'<div class="o_wa_bubble_body">{body_html}</div>'
                        f'<div class="o_wa_bubble_meta">{time_str} {tick}</div>'
                        f"</div></div>"
                    )
            parts.append("</div></div>")
            rec.chat_transcript_html = Markup("".join(parts))  # nosec B704 — partes ya escapadas con escape() arriba

    # ------------------------------------------------------------------
    # Acción manual: enviar mensaje desde el backend
    # ------------------------------------------------------------------

    def action_send_manual_reply(self):
        """Envía un mensaje libre al contacto vía Evolution y registra
        el turno como saliente con intent='manual'."""
        self.ensure_one()
        text = (self.manual_reply_text or "").strip()
        if not text:
            raise UserError(_("Escribe un mensaje antes de enviar."))
        configuration = (
            self.env["rapitech.whatsapp.configuration"]
            .sudo()
            .search([("company_id", "=", self.company_id.id)], limit=1)
        )
        if not configuration:
            raise UserError(_("No hay configuración WhatsApp para la compañía %s.") % self.company_id.display_name)
        api = self.env["rapitech.whatsapp.evolution.api"]
        api.send_text(configuration, self.remote_jid, text)
        self.env["rapitech.whatsapp.conversation.turn"].sudo()._log_turn(
            self,
            direction="out",
            response_text=text,
            slots_before=self._read_slots(),
            slots_after=self._read_slots(),
            intent="unknown",
        )
        self.sudo().write(
            {
                "manual_reply_text": False,
                "last_turn_at": fields.Datetime.now(),
            }
        )
        return {
            "type": "ir.actions.client",
            "tag": "display_notification",
            "params": {
                "type": "success",
                "title": _("Mensaje enviado"),
                "message": _("Respuesta entregada a %s.") % self.remote_jid,
                "next": {"type": "ir.actions.act_window_close"},
            },
        }
