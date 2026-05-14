# -*- coding: utf-8 -*-
"""Registry genérico de tools para el patrón function calling.

Cualquier consumidor (canal WhatsApp, voice planner del kiosco,
asistente Odoo CRM) registra tools acá y las despacha por nombre. La
lógica de mapear el schema al formato de cada provider (Gemini /
OpenAI compatible / Anthropic) vive en `rapitech.ai.configuration` —
este modelo solo tiene el lado Python: handlers + metadata.

Diseño:
* In-memory registry por proceso. Persiste mientras Odoo corra; el
  módulo que aporta la tool la registra en su `_register_hook` o lazy
  al primer uso.
* Cada tool tiene un `consumer` (string libre, ej. `'whatsapp_buses'`,
  `'kiosk_voice'`). Permite filtrar qué tools manda al LLM según el
  canal, evitando que el modelo elija una tool que no corresponde.
* Handler es un callable `(env, **arguments) -> dict|str`. La firma se
  fuerza con `**arguments` para no acoplar al schema concreto.
* `dispatch` envuelve el handler en try/except y devuelve un dict con
  forma estándar — el LLM siempre recibe la misma forma sin importar
  si el handler explotó o devolvió un valor.
"""

from __future__ import annotations

import logging
import threading

from odoo import api, models

_logger = logging.getLogger(__name__)


# Registry compartido al nivel del proceso Odoo. Cada worker tiene su
# propia copia — cuando se reinicia el módulo (-u rapitech_ai) se
# vuelve a poblar mediante los hooks `_register_hook` de los módulos
# que aportan tools.
_TOOL_REGISTRY: dict[str, dict] = {}
_REGISTRY_LOCK = threading.RLock()


class RapitechAiToolRegistry(models.AbstractModel):
    _name = "rapitech.ai.tool.registry"
    _description = "Registry de tools / function calling para la capa de IA"

    # ------------------------------------------------------------------
    # Registro
    # ------------------------------------------------------------------

    @api.model
    def register(self, name, schema, handler=None, consumer=None, description=None, frontend=False):
        """Registra una tool.

        Args:
            name: identificador único (ej. `'search_trips'`).
            schema: dict con shape `{'type': 'object', 'properties': {...},
                'required': [...]}` — JSON Schema de los argumentos.
                Compatible con OpenAI / Anthropic / Gemini.
            handler: callable `(env, **arguments) -> dict|str`. El env
                que se pasa se construye al dispatch. Para frontend
                tools puede ser `None`: el caller las acumula sin
                ejecutar.
            consumer: string opcional. Permite filtrar tools por canal
                (`'whatsapp_buses'`, `'kiosk_voice'`, etc.). None =
                disponible para cualquier consumidor.
            description: texto que ve el LLM. Si no se pasa, se intenta
                tomar de `handler.__doc__`.
            frontend: si True, el dispatch NO ejecuta el handler — el
                caller (loop tool-calling) acumula la tool_call y la
                devuelve al frontend (React/Electron) para que la
                ejecute como acción de UI. Útil para `navigate_screen`,
                `mark_seat`, `set_origin`, etc.
        """
        if not name or not isinstance(name, str):
            raise ValueError("El nombre de la herramienta debe ser texto y no puede estar vacío.")
        if handler is not None and not callable(handler):
            raise ValueError("El handler de la herramienta debe ser invocable o None (herramientas de frontend).")
        if frontend is False and handler is None:
            raise ValueError("Las herramientas de backend requieren un handler.")
        if not isinstance(schema, dict):
            raise ValueError("El schema de la herramienta debe ser un dict (JSON Schema).")
        with _REGISTRY_LOCK:
            existing = _TOOL_REGISTRY.get(name)
            if existing and existing["handler"] is not handler:
                _logger.info(
                    "Tool %s re-registered (handler replaced)",
                    name,
                )
            handler_doc = (handler.__doc__ if handler else "") or ""
            _TOOL_REGISTRY[name] = {
                "name": name,
                "schema": schema,
                "handler": handler,
                "consumer": consumer,
                "frontend": bool(frontend),
                "description": (description or handler_doc.strip().split("\n")[0] or name),
            }
        _logger.debug(
            "Tool registered: %s (consumer=%s, frontend=%s)",
            name,
            consumer,
            frontend,
        )
        return True

    @api.model
    def unregister(self, name):
        """Saca la tool del registry. Devuelve True si existía."""
        with _REGISTRY_LOCK:
            return _TOOL_REGISTRY.pop(name, None) is not None

    @api.model
    def list_for(self, consumer=None):
        """Devuelve la lista de tools registradas filtradas por consumer.

        Si `consumer` es None, devuelve todas. Si se pasa, devuelve las
        que coincidan **o** las que no tengan consumer (None = wildcard).
        """
        with _REGISTRY_LOCK:
            items = list(_TOOL_REGISTRY.values())
        if consumer is None:
            return items
        return [tool for tool in items if tool["consumer"] in (consumer, None)]

    @api.model
    def has(self, name):
        with _REGISTRY_LOCK:
            return name in _TOOL_REGISTRY

    # ------------------------------------------------------------------
    # Dispatch
    # ------------------------------------------------------------------

    @api.model
    def dispatch(self, name, arguments):
        """Ejecuta la tool por nombre con los argumentos dados.

        Devuelve siempre un dict con forma estable:
            {'ok': True, 'result': <handler return>}    si OK
            {'ok': False, 'error': '<mensaje>'}          si falló

        Esa estabilidad importa: el loop tool-calling alimenta el
        resultado al LLM como JSON. Una shape consistente le permite
        razonar sobre fallos (ej. «no había viajes esa fecha») sin
        explotar el pipeline.
        """
        with _REGISTRY_LOCK:
            tool = _TOOL_REGISTRY.get(name)
        if not tool:
            return {
                "ok": False,
                "error": f"Tool desconocida: {name!r}",
            }
        if not isinstance(arguments, dict):
            arguments = {}
        # Frontend tools no se ejecutan en backend — solo se ack-ean
        # para que el loop las pase al cliente como acciones de UI.
        if tool.get("frontend"):
            return {
                "ok": True,
                "frontend": True,
                "result": {"name": name, "arguments": arguments},
            }
        try:
            result = tool["handler"](self.env, **arguments)
        except Exception as error:
            _logger.exception("Tool %s falló al ejecutar", name)
            return {"ok": False, "error": str(error)[:500]}
        return {"ok": True, "result": result}

    # ------------------------------------------------------------------
    # Schemas para el provider
    # ------------------------------------------------------------------

    @api.model
    def schemas_for(self, consumer=None):
        """Devuelve la lista de tools en forma plana
        `[{'name', 'description', 'parameters'}]` lista para que cada
        provider la transforme a su propio formato (OpenAI/Anthropic/
        Gemini tienen leves variaciones de keys)."""
        return [
            {
                "name": tool["name"],
                "description": tool["description"],
                "parameters": tool["schema"],
            }
            for tool in self.list_for(consumer)
        ]
