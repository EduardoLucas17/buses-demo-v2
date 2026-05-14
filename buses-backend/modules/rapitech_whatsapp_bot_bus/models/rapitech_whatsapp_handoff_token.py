# -*- coding: utf-8 -*-
"""Firma y verificación de tokens de handoff web.

Un token es `base64url(payload_json).base64url(hmac_sha256(payload, secret))`.
No es un JWT estándar (no hay header `alg`), pero cumple la misma
función con menos ceremonia: payload firmado + expiración embebida.

Decisión: no depender de `PyJWT` para no sumar paquetes al contenedor.
`hmac` + `hashlib` + `base64` alcanzan para la firma y la verificación
es constante en tiempo (`hmac.compare_digest`).
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import time

from odoo import api, models

_logger = logging.getLogger(__name__)


class RapitechWhatsappHandoffToken(models.AbstractModel):
    _name = "rapitech.whatsapp.handoff.token"
    _description = "Firma/verificación de tokens de handoff web"

    # ------------------------------------------------------------------
    # Encode
    # ------------------------------------------------------------------

    @api.model
    def sign(self, payload, secret, ttl_seconds):
        """Firma un payload dict. Añade `exp` automáticamente si no
        viene — el caller normalmente no lo pasa y nos encargamos acá."""
        if not isinstance(payload, dict):
            raise ValueError("El payload del token de handoff debe ser un dict.")
        if not secret:
            raise ValueError("Falta el secret para firmar el token de handoff.")
        if ttl_seconds is None or ttl_seconds <= 0:
            raise ValueError("El TTL del token de handoff debe ser un número de segundos positivo.")
        body = dict(payload)
        body.setdefault("exp", int(time.time()) + int(ttl_seconds))
        raw = json.dumps(body, separators=(",", ":"), sort_keys=True).encode("utf-8")
        sig = hmac.new(
            secret.encode("utf-8"),
            raw,
            hashlib.sha256,
        ).digest()
        return f"{self._b64url(raw)}.{self._b64url(sig)}"

    @api.model
    def verify(self, token, secret):
        """Verifica firma + expiración. Devuelve `(ok, payload_or_error)`.
        Nunca levanta — el caller decide qué hacer con el error."""
        if not token or not isinstance(token, str):
            return (False, "token vacío")
        if not secret:
            return (False, "secret no configurado")
        if token.count(".") != 1:
            return (False, "formato inválido")
        payload_b64, sig_b64 = token.split(".", 1)
        try:
            raw = self._b64url_decode(payload_b64)
            provided_sig = self._b64url_decode(sig_b64)
        except ValueError as error:
            return (False, f"base64 inválido: {error}")
        expected_sig = hmac.new(
            secret.encode("utf-8"),
            raw,
            hashlib.sha256,
        ).digest()
        if not hmac.compare_digest(provided_sig, expected_sig):
            return (False, "firma no coincide")
        try:
            payload = json.loads(raw.decode("utf-8"))
        except (ValueError, UnicodeDecodeError) as error:
            return (False, f"payload no es JSON: {error}")
        if not isinstance(payload, dict):
            return (False, "payload no es un objeto")
        exp = payload.get("exp")
        if not isinstance(exp, (int, float)):
            return (False, "payload sin exp")
        if exp < time.time():
            return (False, "token expirado")
        return (True, payload)

    # ------------------------------------------------------------------
    # Base64 URL-safe helpers (sin padding)
    # ------------------------------------------------------------------

    @staticmethod
    def _b64url(value):
        return base64.urlsafe_b64encode(value).rstrip(b"=").decode("ascii")

    @staticmethod
    def _b64url_decode(value):
        # Restauramos el padding que strip-eamos al codificar — base64
        # necesita longitud múltiplo de 4.
        padding = 4 - (len(value) % 4)
        if padding != 4:
            value = value + ("=" * padding)
        return base64.urlsafe_b64decode(value.encode("ascii"))
