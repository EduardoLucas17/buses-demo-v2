# -*- coding: utf-8 -*-
"""Orquestación del turno WhatsApp con LangGraph.

Path único: webhook → ``_handle_incoming_text_message`` →
``_wa_handle_langgraph_turn`` → INTAKE → router → nodo → renderer →
``_send_text_reply``. Persistencia del state vive en
``checkpoints*`` (Postgres) gestionada por LangGraph; los slots
confirmados se proyectan a ``rapitech.whatsapp.conversation.state``
para auditoría y locks.

Métodos auxiliares (presence, langgraph turn, persist) viven en
módulos hermanos para mantener este archivo < 100 LOC.
"""

from __future__ import annotations

import logging
import time

from odoo import api, fields, models

_logger = logging.getLogger(__name__)


class RapitechWhatsappDispatch(models.AbstractModel):
    _inherit = "rapitech.whatsapp.dispatch"

    # ------------------------------------------------------------------
    # Get-or-create de config + state
    # ------------------------------------------------------------------

    @api.model
    def _wa_memory_config(self, company):
        if not company:
            return None
        return self.env["rapitech.whatsapp.configuration"].sudo().search([("company_id", "=", company.id)], limit=1)

    @api.model
    def _wa_memory_state(self, company, remote_contact):
        """Get-or-create del state. Nunca levanta por race."""
        if not company or not remote_contact:
            return self.env["rapitech.whatsapp.conversation.state"]
        return self.env["rapitech.whatsapp.conversation.state"].sudo()._get_or_create(company, remote_contact)

    # ------------------------------------------------------------------
    # Pipeline turno: lock + dedupe + debounce + LangGraph + persist
    # ------------------------------------------------------------------

    @api.model
    def _handle_incoming_text_message(self, log, payload_context):
        company = payload_context.get("company")
        remote_contact = payload_context.get("remote_contact")
        if not company or not remote_contact:
            return False
        wap = self._wa_memory_config(company)
        state = self._wa_memory_state(company, remote_contact)
        if not state:
            return False

        # Dedupe por id de mensaje — retry de Evolution mismo wamid no
        # corre dos pipelines.
        if self._wa_memory_is_duplicate_turn(state, log):
            _logger.info(
                "whatsapp_bot_bus: turno duplicado ignorado para %s (log %s).",
                remote_contact,
                log.id,
            )
            return False

        # Debounce: si el cliente está tipeando, defer respuesta.
        typing_until = state.presence_typing_until
        if typing_until and typing_until > fields.Datetime.now():
            _logger.info(
                "whatsapp_bot_bus: cliente %s aún escribiendo (hasta %s), difiero respuesta del turno %s.",
                remote_contact,
                typing_until,
                log.id,
            )
            return False

        if not state.acquire_lock():
            _logger.info(
                "whatsapp_bot_bus: lock ocupado para %s, salteando turno.",
                remote_contact,
            )
            return False

        started_at = time.monotonic()
        incoming_text = (log.body or payload_context.get("text") or "").strip()
        slots_before = state._read_slots()
        langgraph_result = None
        try:
            langgraph_result = self._wa_handle_langgraph_turn(
                company=company,
                remote_contact=remote_contact,
                log=log,
                payload_context=payload_context,
                incoming_text=incoming_text,
            )
            result = bool((langgraph_result or {}).get("send_ok"))
        except Exception:
            state.release_lock()
            raise

        try:
            self._wa_memory_persist_turn(
                state=state,
                wap=wap,
                company=company,
                remote_contact=remote_contact,
                incoming_text=incoming_text,
                log=log,
                started_at=started_at,
                slots_before=slots_before,
            )
        except Exception as error:
            # Auditoría no debe romper envío del reply.
            _logger.exception(
                "whatsapp_bot_bus: error persistiendo turno (%s): %s",
                remote_contact,
                error,
            )
        finally:
            state.release_lock()
        return result

    # ------------------------------------------------------------------
    # Web handoff link — consumido por rapitech_bot_bus_booking
    # ------------------------------------------------------------------

    @api.model
    def _wa_build_handoff_link(self, wap, slots):
        """Genera URL firmada para handoff a portal web. Retorna ''
        si la feature está apagada o falta base_url. Consumido por
        ``rapitech_bot_bus_booking/models/rapitech_kiosk_tools.py``.
        """
        if not wap or not wap.enable_web_handoff:
            return ""
        base = (wap.web_handoff_base_url or "").rstrip("/")
        if not base:
            _logger.info(
                "whatsapp_bot_bus: enable_web_handoff prendido pero "
                "web_handoff_base_url vacío en wap %s — handoff desactivado.",
                wap.id,
            )
            return ""
        secret = (wap.web_handoff_secret or "").strip()
        if not secret:
            import secrets as _secrets

            secret = _secrets.token_urlsafe(32)
            wap.sudo().write({"web_handoff_secret": secret})
        payload = self._wa_domain_handoff_payload(slots)
        if not payload:
            return ""
        ttl = max(1, int(wap.web_handoff_ttl_minutes or 15)) * 60
        token = self.env["rapitech.whatsapp.handoff.token"].sign(
            payload,
            secret,
            ttl,
        )
        path = self._wa_domain_handoff_link_path() or "/my/resume"
        if not path.startswith("/"):
            path = "/" + path
        return f"{base}{path}?token={token}"

    @api.model
    def _wa_domain_handoff_link_path(self):
        """Path al portal web. Bus_ext sobrescribe con `/my/bus/resume`."""
        try:
            upstream = super()._wa_domain_handoff_link_path()
        except AttributeError:
            upstream = None
        return upstream or "/my/resume"

    @api.model
    def _wa_domain_handoff_payload(self, slots):
        """Payload firmado del token. Bus_ext sobrescribe con datos bus."""
        try:
            upstream = super()._wa_domain_handoff_payload(slots)
        except AttributeError:
            upstream = None
        return upstream or {}
