# -*- coding: utf-8 -*-
"""Extensiones bus-específicas del dispatch WhatsApp.

Solo lo que LangGraph + dominio bus_booking realmente consumen:

- ``handle_messages_upsert_payload`` — webhook hook que pasa el JID
  al contexto para que controladores y helpers conozcan el remitente.
- ``_wa_build_seat_picker_link`` — URL firmada al picker web del
  asiento; consumido por ``rapitech_kiosk_tools.render_seat_map_png``.
- ``_kiosk_normalize_jid_phone`` — parsea JID Evolution a tupla
  ``(raw, formatted)``.
- ``_wa_domain_handoff_payload`` / ``_wa_domain_handoff_link_path``
  — overrides que usa ``_wa_build_handoff_link`` (en dispatch.py)
  para firmar el token con datos bus.
"""

from __future__ import annotations

import logging
import re
import unicodedata

from odoo import api, models


def _strip_accents(value):
    if not value:
        return ""
    normalized = unicodedata.normalize("NFD", value)
    return "".join(char for char in normalized if unicodedata.category(char) != "Mn")


_logger = logging.getLogger(__name__)


class RapitechWhatsappDispatchBusExt(models.AbstractModel):
    _inherit = "rapitech.whatsapp.dispatch"

    @api.model
    def handle_messages_upsert_payload(self, payload):
        """Inyecta el JID del remitente al contexto. Helpers y
        controllers leen ``self.env.context['rapitech_wa_remote_contact']``
        para resolver quotas, picker links, etc."""
        data = (payload or {}).get("data") or {}
        key = data.get("key") or {}
        remote_jid = key.get("remoteJid")
        from_me = key.get("fromMe")
        if remote_jid and not from_me:
            self = self.with_context(rapitech_wa_remote_contact=remote_jid)
        return super().handle_messages_upsert_payload(payload)

    # ------------------------------------------------------------------
    # Handoff overrides (consumidos por _wa_build_handoff_link)
    # ------------------------------------------------------------------

    @api.model
    def _wa_domain_handoff_link_path(self):
        return "/my/bus/resume"

    @api.model
    def _wa_domain_handoff_payload(self, slots):
        if not slots:
            return {}
        route_id = slots.get("selected_route_id")
        if not route_id:
            return {}
        payload = {
            "route_id": int(route_id),
            "journey_date": slots.get("travel_date") or "",
            "pax": int(slots.get("passenger_count") or 1),
        }
        for key in ("dni", "email", "cellphone"):
            if slots.get(key):
                payload[key] = str(slots[key])
        trip_ref = slots.get("trip_ref")
        if trip_ref:
            payload["trip_ref"] = trip_ref
        return payload

    # ------------------------------------------------------------------
    # Seat picker web link — usado por LangGraph SHOW_SEAT_MAP node
    # ------------------------------------------------------------------

    @api.model
    def _wa_build_seat_picker_link(
        self,
        wap,
        trip_id,
        floor_preference,
        remote_jid,
    ):
        """Genera URL firmada al picker web
        ``/my/bus/seats/<trip_id>?token=…``. Consumido por
        ``rapitech_kiosk_tools.render_seat_map_png`` para acompañar
        el PNG del plano con un link "tocar asiento".

        Devuelve string vacío si falta config (handoff apagado,
        base_url vacío, secret vacío) — el caller maneja graceful
        absence.
        """
        if not wap or not wap.enable_web_handoff:
            return ""
        base = (wap.web_handoff_base_url or "").rstrip("/")
        if not base:
            return ""
        secret = (wap.web_handoff_secret or "").strip()
        if not secret:
            return ""
        if not trip_id or not remote_jid:
            return ""
        ttl = max(1, int(wap.web_handoff_ttl_minutes or 15)) * 60
        payload = {
            "kind": "seat_pick",
            "trip_id": int(trip_id),
            "remote_jid": remote_jid,
        }
        if floor_preference:
            try:
                payload["floor_preference"] = int(floor_preference)
            except (TypeError, ValueError):
                pass
        token = (
            self.env["rapitech.whatsapp.handoff.token"]
            .sudo()
            .sign(
                payload,
                secret,
                ttl,
            )
        )
        return f"{base}/my/bus/seats/{int(trip_id)}?token={token}"

    # ------------------------------------------------------------------
    # City matcher — consumido por bus_booking helpers/catalog.py
    # ------------------------------------------------------------------

    @api.model
    def _kiosk_match_city(self, fragment, cities):
        """Resuelve un nombre de ciudad libre contra el catálogo.

        Compara con accent-strip + lowercase. Match exacto > substring >
        none. Retorna el id de la mejor coincidencia o None.

        Consumido por:
        - ``rapitech_bot_bus_booking/graph/helpers/catalog.py``
        - ``rapitech_bot_bus_booking/models/rapitech_kiosk_tools.py``
        """
        fragment = (fragment or "").strip()
        if not fragment:
            return None
        f_norm = _strip_accents(fragment).lower()
        best_id = None
        best_score = -1
        for city in cities:
            name = (city.get("name") or "").strip()
            if not name:
                continue
            c_norm = _strip_accents(name).lower()
            score = -1
            if f_norm == c_norm:
                score = 1000 + len(c_norm)
            elif f_norm in c_norm or c_norm in f_norm:
                score = len(c_norm)
            if score > best_score:
                best_score = score
                best_id = city["id"]
        return best_id if best_score > 0 else None

    @api.model
    def _kiosk_normalize_jid_phone(self, remote_contact):
        """Parsea JID Evolution a tupla ``(raw, formatted)``.

        Input típico: ``'51999888777@s.whatsapp.net'`` o
        ``'51999888777'``.
        Output: ``(raw, formatted)`` donde:
          - ``raw`` = solo dígitos (``'51999888777'``)
          - ``formatted`` = legible (``'+51 999 888 777'``)
        Si no se puede parsear devuelve ``('', '')``.
        """
        if not remote_contact:
            return ("", "")
        raw = re.sub(r"\D+", "", str(remote_contact).split("@")[0])
        if not raw:
            return ("", "")
        if len(raw) == 11 and raw.startswith("51"):
            country, mobile = raw[:2], raw[2:]
            formatted = f"+{country} {mobile[:3]} {mobile[3:6]} {mobile[6:]}"
        elif len(raw) == 9:
            formatted = f"{raw[:3]} {raw[3:6]} {raw[6:]}"
        else:
            formatted = raw
        return (raw, formatted)
