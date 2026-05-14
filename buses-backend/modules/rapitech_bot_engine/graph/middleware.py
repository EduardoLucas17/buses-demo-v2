# -*- coding: utf-8 -*-
"""
Middleware base para handlers de nodos.

Cada middleware envuelve un handler y le agrega comportamiento
cross-cutting sin tocar la lógica del handler. El builder los aplica
en orden (primer middleware en la lista = capa más externa).

Patrón estandar::

    class MyMiddleware:
        def wrap(self, handler):
            def wrapped(state, config):
                # ... pre-handler ...
                result = handler(state, config)
                # ... post-handler ...
                return result
            return wrapped

Middleware incluidos:

- ``LoggingMiddleware``: loguea entrada/salida con PII redacted.
- ``RetryMiddleware``: reintenta el handler si lanza excepción.
- ``TelemetryMiddleware``: hook que llama al modelo
  ``rapitech.bot.metric`` si existe (no-op si no).

Módulos pueden agregar middleware propio sobrescribiendo
``_get_middleware()`` en su AbstractModel hijo.
"""

from __future__ import annotations

import logging
import re
import time

_logger = logging.getLogger(__name__)


# Patrones de PII a redactar en logs.
# NO buscan capturar 100% — solo reducir filtración accidental.
# Módulos consumidores pueden ampliar la lista en su middleware.
_PII_PATTERNS = (
    (re.compile(r"\b\d{8}\b"), "<DNI>"),
    (re.compile(r"\b\d{11}\b"), "<RUC>"),
    (re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"), "<EMAIL>"),
    (re.compile(r"\b\+?\d{9,15}\b"), "<PHONE>"),
)


def _redact(text):
    """Aplica regex de PII al texto y retorna versión censurada."""
    if not isinstance(text, str):
        return text
    redacted = text
    for pattern, placeholder in _PII_PATTERNS:
        redacted = pattern.sub(placeholder, redacted)
    return redacted


def _redact_state(state, keys=("last_inbound", "last_outbound")):
    """Devuelve copia del state con valores de ``keys`` redactados."""
    if not isinstance(state, dict):
        return state
    out = dict(state)
    for k in keys:
        if k in out:
            out[k] = _redact(out[k])
    return out


class LoggingMiddleware:
    """Loguea entrada/salida del handler con PII redacted.

    Niveles:
    - ``debug``: state completo redactado.
    - ``info``: solo nombre del nodo + duración + outcome resumido.
    """

    def __init__(self, level=logging.DEBUG):
        self.level = level

    def wrap(self, handler):
        node_name = getattr(handler, "__name__", "handler")

        def wrapped(state, config):
            t0 = time.monotonic()
            if _logger.isEnabledFor(self.level):
                _logger.log(
                    self.level,
                    "Bot[%s] in: %s",
                    node_name,
                    _redact_state(state),
                )
            try:
                result = handler(state, config)
            except Exception:
                _logger.exception("Bot[%s] EXC", node_name)
                raise
            dt = (time.monotonic() - t0) * 1000
            if _logger.isEnabledFor(logging.INFO):
                outbound = ""
                if isinstance(result, dict):
                    outbound = _redact(result.get("last_outbound", ""))[:80]
                _logger.info(
                    "Bot[%s] %.0fms %s",
                    node_name,
                    dt,
                    outbound,
                )
            return result

        wrapped.__name__ = node_name
        return wrapped


class RetryMiddleware:
    """Reintenta el handler si lanza excepción.

    Solo reintenta excepciones consideradas transitorias (network,
    DB lock). Errores de validación (``ValueError``, ``TypeError``)
    NO se reintentan.
    """

    def __init__(self, max_retries=2, backoff_ms=200):
        self.max_retries = max_retries
        self.backoff_ms = backoff_ms

    _NON_RETRIABLE = (ValueError, TypeError, KeyError)

    def wrap(self, handler):
        node_name = getattr(handler, "__name__", "handler")

        def wrapped(state, config):
            last_exc = None
            for attempt in range(self.max_retries + 1):
                try:
                    return handler(state, config)
                except self._NON_RETRIABLE:
                    raise  # error de programación → no reintentar
                except Exception as exc:
                    last_exc = exc
                    if attempt >= self.max_retries:
                        break
                    sleep = (self.backoff_ms / 1000.0) * (2**attempt)
                    _logger.warning(
                        "Bot[%s] retry %d/%d en %.2fs (%s)",
                        node_name,
                        attempt + 1,
                        self.max_retries,
                        sleep,
                        exc,
                    )
                    time.sleep(sleep)
            raise last_exc

        wrapped.__name__ = node_name
        return wrapped


class TelemetryMiddleware:
    """Hook que llama a ``env['rapitech.bot.metric'].log_turn(...)``
    SI ese modelo existe.

    No-op cuando el engine se usa sin el módulo de telemetría
    instalado. La telemetría NO es responsabilidad del engine —
    vive en otro módulo (futuro).
    """

    def wrap(self, handler):
        node_name = getattr(handler, "__name__", "handler")

        def wrapped(state, config):
            t0 = time.monotonic()
            error = None
            try:
                result = handler(state, config)
                return result
            except Exception as exc:
                error = exc
                raise
            finally:
                self._maybe_log(node_name, state, config, t0, error)

        wrapped.__name__ = node_name
        return wrapped

    def _maybe_log(self, node_name, state, config, t0, error):
        env = self._env_from_config(config)
        if not env:
            return
        if "rapitech.bot.metric" not in env.registry:
            return  # módulo de telemetría no instalado
        Metric = env["rapitech.bot.metric"]
        try:
            Metric.sudo().log_turn(
                {
                    "node": node_name,
                    "duration_ms": (time.monotonic() - t0) * 1000,
                    "thread_id": (config or {}).get("configurable", {}).get("thread_id"),
                    "channel": (config or {}).get("configurable", {}).get("channel"),
                    "error": str(error) if error else None,
                }
            )
        except Exception:
            _logger.exception("TelemetryMiddleware: log_turn falló")

    @staticmethod
    def _env_from_config(config):
        """Obtiene env de Odoo desde config si está disponible."""
        if not isinstance(config, dict):
            return None
        cfg = config.get("configurable") or {}
        env = cfg.get("env")
        if env is not None:
            return env
        # Fallback: si hay company_id pero no env, no podemos obtenerlo
        # desde un nodo función pura. El consumidor debe pasar env
        # explícitamente en config['configurable']['env'] para activar
        # telemetría.
        return None
