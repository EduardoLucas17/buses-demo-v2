# -*- coding: utf-8 -*-
"""
Webhook HTTP del canal WhatsApp (Evolution API → Odoo).

Valida el token de URL, aplica rate limit por worker y, si la configuración
tiene secreto HMAC, exige una firma `X-Signature` válida antes de despachar el
payload al modelo extensible del módulo.
"""

import hashlib
import hmac
import json
import logging
import time
import uuid
from collections import defaultdict, deque
from threading import Lock

from odoo import http
from odoo.http import request
from werkzeug.exceptions import NotFound

_logger = logging.getLogger(__name__)


def _new_trace_id():
    """Trace corto (8 hex) que se usa en logs y en `rapitech.whatsapp.message.trace_id`."""
    return uuid.uuid4().hex[:8]


# ----------------------------------------------------------------------
# Límite de peticiones en memoria (por worker)
# ----------------------------------------------------------------------

_RATE_LIMIT_WINDOW_SEC = 60
_rate_limit_lock = Lock()
_rate_limit_hits: dict = defaultdict(deque)


def _rate_limit_check(token: str, limit_per_min: int) -> tuple[bool, int]:
    """Devuelve `(allowed, retry_after_seconds)`. Limit <= 0 desactiva."""
    if not token or limit_per_min <= 0:
        return True, 0
    now = time.monotonic()
    boundary = now - _RATE_LIMIT_WINDOW_SEC
    with _rate_limit_lock:
        hits = _rate_limit_hits[token]
        while hits and hits[0] < boundary:
            hits.popleft()
        if len(hits) >= limit_per_min:
            oldest = hits[0]
            retry = max(1, int(_RATE_LIMIT_WINDOW_SEC - (now - oldest)) + 1)
            return False, retry
        hits.append(now)
        return True, 0


# ----------------------------------------------------------------------
# HMAC verification
# ----------------------------------------------------------------------


def _parse_signature_header(header_value: str) -> str | None:
    """Soporta `sha256=HEX` (Evolution/estándar GitHub) o `HEX` pelado."""
    if not header_value:
        return None
    raw = header_value.strip()
    if "=" in raw:
        prefix, hex_ = raw.split("=", 1)
        if prefix.lower() != "sha256":
            return None
        return hex_.strip().lower()
    return raw.lower()


def _verify_hmac(secret: str, body_bytes: bytes, provided_hex: str) -> bool:
    if not secret or not provided_hex:
        return False
    expected = hmac.new(secret.encode("utf-8"), body_bytes, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, provided_hex)


class RapitechWhatsappWebhookController(http.Controller):
    """Webhook compatible con Evolution (messages.upsert)."""

    def _parse_json_body(self):
        data = request.get_json_data()
        if data is not None:
            return data
        raw = request.httprequest.get_data(cache=False, as_text=True) or ""
        if not raw.strip():
            return {}
        try:
            return json.loads(raw)
        except json.JSONDecodeError:
            _logger.warning("Webhook WhatsApp: JSON inválido")
            return {}

    def _match_configuration(self, token):
        configuration = (
            request.env["rapitech.whatsapp.configuration"].sudo().search([("webhook_path_token", "=", token)], limit=1)
        )
        return configuration

    def _enforce_security(self, token, configuration):
        limit = max(0, int(configuration.webhook_rate_limit_per_minute or 0))
        allowed, retry_after = _rate_limit_check(token, limit)
        if not allowed:
            _logger.warning(
                "[webhook-wa] token %s: rate limit %d/min excedido; retry_after=%ds",
                token[:8],
                limit,
                retry_after,
            )
            return request.make_json_response(
                {"error": "rate_limited", "retry_after_seconds": retry_after},
                status=429,
                headers=[("Retry-After", str(retry_after))],
            )

        secret = (configuration.webhook_secret or "").strip()
        if secret:
            raw_body = request.httprequest.get_data(cache=True)
            provided = _parse_signature_header(request.httprequest.headers.get("X-Signature", ""))
            if not provided or not _verify_hmac(secret, raw_body, provided):
                _logger.warning(
                    "[webhook-wa] token %s: firma HMAC inválida (header=%r)",
                    token[:8],
                    request.httprequest.headers.get("X-Signature", ""),
                )
                return request.make_json_response(
                    {"error": "invalid_signature"},
                    status=401,
                )
        return None

    @http.route(
        "/rapitech/whatsapp/incoming/<string:token>/messages-upsert",
        type="http",
        auth="public",
        methods=["POST"],
        csrf=False,
    )
    def messages_upsert(self, token, **kwargs):
        configuration = self._match_configuration(token)
        if not configuration:
            raise NotFound()
        blocked = self._enforce_security(token, configuration)
        if blocked is not None:
            return blocked
        payload = self._parse_json_body()
        trace_id = _new_trace_id()
        dispatch = request.env["rapitech.whatsapp.dispatch"].sudo().with_context(rapitech_trace_id=trace_id)
        result = dispatch.handle_messages_upsert_payload(payload)
        return request.make_json_response(result)

    @http.route(
        "/rapitech/whatsapp/incoming/<string:token>/messages-upsert/messages-upsert",
        type="http",
        auth="public",
        methods=["POST"],
        csrf=False,
    )
    def messages_upsert_duplicated_path(self, token, **kwargs):
        return self.messages_upsert(token, **kwargs)

    def _noop_webhook(self, token):
        configuration = self._match_configuration(token)
        if not configuration:
            raise NotFound()
        blocked = self._enforce_security(token, configuration)
        if blocked is not None:
            return blocked
        return request.make_json_response({"ok": True, "ignored": True})

    @http.route(
        "/rapitech/whatsapp/incoming/<string:token>/messages-upsert/messages-update",
        type="http",
        auth="public",
        methods=["POST"],
        csrf=False,
    )
    def messages_update(self, token, **kwargs):
        configuration = self._match_configuration(token)
        if not configuration:
            raise NotFound()
        blocked = self._enforce_security(token, configuration)
        if blocked is not None:
            return blocked
        payload = self._parse_json_body()
        result = request.env["rapitech.whatsapp.dispatch"].sudo().handle_messages_update_payload(payload)
        return request.make_json_response(result)

    @http.route(
        "/rapitech/whatsapp/incoming/<string:token>/messages-upsert/presence-update",
        type="http",
        auth="public",
        methods=["POST"],
        csrf=False,
    )
    def presence_update(self, token, **kwargs):
        configuration = self._match_configuration(token)
        if not configuration:
            raise NotFound()
        blocked = self._enforce_security(token, configuration)
        if blocked is not None:
            return blocked
        payload = self._parse_json_body()
        result = request.env["rapitech.whatsapp.dispatch"].sudo().handle_presence_update_payload(payload)
        return request.make_json_response(result)

    @http.route(
        "/rapitech/whatsapp/incoming/<string:token>/messages-upsert/connection-update",
        type="http",
        auth="public",
        methods=["POST"],
        csrf=False,
    )
    def connection_update(self, token, **kwargs):
        configuration = self._match_configuration(token)
        if not configuration:
            raise NotFound()
        blocked = self._enforce_security(token, configuration)
        if blocked is not None:
            return blocked
        payload = self._parse_json_body()
        result = request.env["rapitech.whatsapp.dispatch"].sudo().handle_connection_update_payload(payload)
        return request.make_json_response(result)

    @http.route(
        "/rapitech/whatsapp/incoming/<string:token>/messages-upsert/qrcode-updated",
        type="http",
        auth="public",
        methods=["POST"],
        csrf=False,
    )
    def qrcode_updated(self, token, **kwargs):
        configuration = self._match_configuration(token)
        if not configuration:
            raise NotFound()
        blocked = self._enforce_security(token, configuration)
        if blocked is not None:
            return blocked
        payload = self._parse_json_body()
        result = request.env["rapitech.whatsapp.dispatch"].sudo().handle_qrcode_updated_payload(payload)
        return request.make_json_response(result)

    @http.route(
        "/rapitech/whatsapp/incoming/<string:token>/messages-upsert/logout-instance",
        type="http",
        auth="public",
        methods=["POST"],
        csrf=False,
    )
    def logout_instance(self, token, **kwargs):
        configuration = self._match_configuration(token)
        if not configuration:
            raise NotFound()
        blocked = self._enforce_security(token, configuration)
        if blocked is not None:
            return blocked
        payload = self._parse_json_body()
        result = request.env["rapitech.whatsapp.dispatch"].sudo().handle_logout_instance_payload(payload)
        return request.make_json_response(result)

    @http.route(
        "/rapitech/whatsapp/incoming/<string:token>/messages-upsert/send-message",
        type="http",
        auth="public",
        methods=["POST"],
        csrf=False,
    )
    def send_message_ack(self, token, **kwargs):
        return self._noop_webhook(token)

    @http.route(
        "/rapitech/whatsapp/incoming/<string:token>/messages-upsert/chats-upsert",
        type="http",
        auth="public",
        methods=["POST"],
        csrf=False,
    )
    def chats_upsert(self, token, **kwargs):
        return self._noop_webhook(token)

    @http.route(
        "/rapitech/whatsapp/incoming/<string:token>/messages-upsert/chats-update",
        type="http",
        auth="public",
        methods=["POST"],
        csrf=False,
    )
    def chats_update(self, token, **kwargs):
        return self._noop_webhook(token)
