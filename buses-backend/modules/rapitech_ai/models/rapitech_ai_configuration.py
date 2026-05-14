# -*- coding: utf-8 -*-
import base64
import io
import json
import logging
import re

import requests
from odoo import api, fields, models
from odoo.exceptions import UserError

_logger = logging.getLogger(__name__)

_DEFAULT_GEMINI_MODEL = "gemini-3-flash-preview"
_GEMINI_GENERATE_CONTENT_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
_DEFAULT_OPENAI_COMPATIBLE_BASE_URL = "https://api.openai.com/v1"
_DEFAULT_OPENAI_COMPATIBLE_MODEL = "gpt-5.4-nano"
_DEFAULT_OPENAI_COMPATIBLE_TRANSCRIPTION_MODEL = "gpt-4o-mini-transcribe"

_ANTHROPIC_MESSAGES_URL = "https://api.anthropic.com/v1/messages"
_ANTHROPIC_API_VERSION = "2023-06-01"
_DEFAULT_ANTHROPIC_MODEL = "claude-haiku-4-5"


class RapitechAiConfiguration(models.Model):
    _name = "rapitech.ai.configuration"
    _description = "Configuración de IA"
    _rec_name = "company_id"

    company_id = fields.Many2one(
        "res.company",
        string="Compañía",
        required=True,
        default=lambda self: self.env.company,
    )
    provider = fields.Selection(
        [
            ("gemini", "Google Gemini"),
            ("openai_compatible", "API compatible con OpenAI"),
            ("anthropic", "Anthropic Claude"),
        ],
        string="Proveedor",
        required=True,
        default="gemini",
    )
    api_key = fields.Char(string="Clave API")
    gemini_model = fields.Char(
        string="Modelo Gemini",
        default=_DEFAULT_GEMINI_MODEL,
        help="Nombre del modelo en la API generateContent. Por ejemplo gemini-3-flash-preview.",
    )
    openai_model = fields.Char(
        string="Modelo OpenAI compatible",
        default=_DEFAULT_OPENAI_COMPATIBLE_MODEL,
        help="Identificador del modelo en la API Chat Completions. Por ejemplo gpt-5.4-nano.",
    )
    openai_transcription_model = fields.Char(
        string="Modelo transcripción OpenAI compatible",
        default=_DEFAULT_OPENAI_COMPATIBLE_TRANSCRIPTION_MODEL,
        help="Identificador del modelo para /audio/transcriptions. Por ejemplo gpt-4o-mini-transcribe.",
    )
    openai_base_url = fields.Char(
        string="URL base OpenAI compatible",
        default=_DEFAULT_OPENAI_COMPATIBLE_BASE_URL,
        help="Raíz antes de /chat/completions; por ejemplo https://api.openai.com/v1. "
        "No use rutas que terminen en /v1/models (provoca URL inválida). Si queda vacío se usa la URL por defecto.",
    )
    anthropic_model = fields.Char(
        string="Modelo Anthropic Claude",
        default=_DEFAULT_ANTHROPIC_MODEL,
        help="Identificador en la API Messages. Por ejemplo claude-haiku-4-5.",
    )
    temperature = fields.Float(
        string="Temperatura",
        default=0.7,
        help="Para Chat Completions de OpenAI compatible: ignorada si el modelo es GPT-5 (solo admite el valor "
        "por defecto del servidor; no se envía el parámetro temperature).",
    )
    max_output_tokens = fields.Integer(string="Máximo de tokens de salida", default=2048)
    default_system_instruction = fields.Text(
        string="Instrucción de sistema por defecto",
        help="Define el tono y límites del asistente cuando no se pasa otra instrucción.",
        default=("Define el rol, el tono y los límites del asistente según las políticas de tu organización."),
    )

    _sql_constraints = [
        (
            "rapitech_ai_configuration_company_unique",
            "unique(company_id)",
            "Solo puede existir una configuración de IA por compañía.",
        ),
    ]

    @api.model
    def get_for_company(self, company):
        """Devuelve el registro de configuración de IA para la compañía indicada, o un recordset vacío."""
        if not company:
            company = self.env.company
        record = self.sudo().search([("company_id", "=", company.id)], limit=1)
        return record

    @api.model
    def _normalize_openai_compatible_base(self, base_url):
        base = (base_url or "").strip().rstrip("/")
        while base.endswith("/models"):
            base = base[: -len("/models")].rstrip("/")
        return base

    def _openai_compatible_base_resolved(self):
        self.ensure_one()
        normalized = self._normalize_openai_compatible_base(self.openai_base_url)
        return normalized or _DEFAULT_OPENAI_COMPATIBLE_BASE_URL

    @api.model
    def _openai_compatible_omit_temperature(self, model_name):
        """Devuelve True si no se debe enviar temperature (familia GPT-5 en API compatible)."""
        model = (model_name or "").strip().lower()
        if not model:
            return False
        if model.startswith("gpt-5-chat"):
            return False
        return model.startswith("gpt-5")

    @staticmethod
    def _text_from_anthropic_message_payload(data):
        """Extrae texto plano del cuerpo JSON de respuesta de la API Messages de Anthropic."""
        if not isinstance(data, dict):
            return ""
        content = data.get("content")
        if isinstance(content, str):
            return content.strip()
        if not isinstance(content, list):
            return ""
        parts = []
        for block in content:
            if not isinstance(block, dict):
                continue
            if block.get("type") == "text" and block.get("text"):
                parts.append(block["text"])
        return "\n".join(parts).strip()

    def _build_full_system_text(self, system_instruction=None, business_context=None):
        """Une la instrucción de sistema (explícita o por defecto) con el contexto de negocio opcional."""
        self.ensure_one()
        parts = []
        base = system_instruction or self.default_system_instruction or ""
        if base:
            parts.append(base.strip())
        if business_context:
            parts.append("--- Contexto de negocio ---\n" + business_context.strip())
        return "\n\n".join(parts).strip()

    def generate_reply(self, user_text, system_instruction=None, business_context=None):
        """Invoca el proveedor configurado y devuelve la respuesta del asistente en texto plano."""
        self.ensure_one()
        if not (self.api_key or "").strip():
            raise UserError("Falta configurar la clave API de IA.")
        text = (user_text or "").strip()
        if not text:
            raise UserError("El mensaje del usuario está vacío.")
        system_full = self._build_full_system_text(
            system_instruction=system_instruction,
            business_context=business_context,
        )
        if self.provider == "gemini":
            return self._generate_gemini(text, system_full)
        if self.provider == "openai_compatible":
            return self._generate_openai_compatible(text, system_full)
        if self.provider == "anthropic":
            return self._generate_anthropic(text, system_full)
        raise UserError("Proveedor de IA no soportado.")

    def generate_with_tools(
        self,
        messages,
        tools=None,
        system_instruction=None,
        business_context=None,
        tool_choice=None,
    ):
        """Llama al provider con soporte de function calling.

        Args:
            messages: lista de turnos en forma neutral
                `[{'role': 'user'|'assistant'|'tool', 'content': str,
                   'tool_call_id'?, 'tool_calls'?}]`. La capa traduce
                al formato del provider.
            tools: lista de tools en forma `[{name, description,
                parameters}]` (compatible con `tool_registry.schemas_for`).
            system_instruction / business_context: igual que en
                `generate_reply`.
            tool_choice: `None` (auto) | `'required'` (forzar al menos
                una tool) | `'none'` (deshabilitar).

        Devuelve dict normalizado:
            {
                'text': str | None,         # contenido de texto si lo hubo
                'tool_calls': [             # lista vacía si no hubo
                    {'id': str, 'name': str, 'arguments': dict}
                ],
                'stop_reason': 'tool_use' | 'end_turn' | 'max_tokens' | 'unknown',
                'raw': <respuesta cruda del provider, para audit>,
            }

        El caller (loop tool-calling) ejecuta cada tool_call vía
        `rapitech.ai.tool.registry.dispatch`, agrega los resultados como
        mensajes de rol `tool` y vuelve a llamar a este método hasta
        recibir `stop_reason='end_turn'` o agotar iteraciones.
        """
        self.ensure_one()
        if not (self.api_key or "").strip():
            raise UserError("Falta configurar la clave API de IA.")
        if not isinstance(messages, list) or not messages:
            raise UserError("messages debe ser una lista no vacía.")
        system_full = self._build_full_system_text(
            system_instruction=system_instruction,
            business_context=business_context,
        )
        tools = tools or []
        if self.provider == "gemini":
            return self._generate_with_tools_gemini(
                messages,
                tools,
                system_full,
                tool_choice,
            )
        if self.provider == "openai_compatible":
            return self._generate_with_tools_openai_compatible(
                messages,
                tools,
                system_full,
                tool_choice,
            )
        if self.provider == "anthropic":
            return self._generate_with_tools_anthropic(
                messages,
                tools,
                system_full,
                tool_choice,
            )
        raise UserError("Proveedor de IA no soportado para tool calling.")

    # ------------------------------------------------------------------
    # Provider adapters: tool calling
    # ------------------------------------------------------------------

    def _generate_with_tools_gemini(self, messages, tools, system_full, tool_choice):
        """Adapter de Gemini para function calling.

        Gemini empaqueta las tools como un único elemento del array
        `tools` con `functionDeclarations`. Las llamadas vienen como
        partes con `functionCall: {name, args}` en cada candidate.
        """
        self.ensure_one()
        model = (self.gemini_model or _DEFAULT_GEMINI_MODEL).strip()
        url = _GEMINI_GENERATE_CONTENT_URL.format(model=model)
        gemini_tools = []
        if tools:
            gemini_tools = [
                {
                    "functionDeclarations": [
                        {
                            "name": tool["name"],
                            "description": tool.get("description") or "",
                            "parameters": tool.get("parameters")
                            or {
                                "type": "object",
                                "properties": {},
                            },
                        }
                        for tool in tools
                    ],
                }
            ]
        payload = {
            "contents": self._gemini_messages_payload(messages),
            "generationConfig": {
                "temperature": float(self.temperature),
                "maxOutputTokens": int(self.max_output_tokens or 2048),
            },
        }
        if system_full:
            payload["systemInstruction"] = {"parts": [{"text": system_full}]}
        if gemini_tools:
            payload["tools"] = gemini_tools
            mode = "AUTO"
            if tool_choice == "required":
                mode = "ANY"
            elif tool_choice == "none":
                mode = "NONE"
            payload["toolConfig"] = {"functionCallingConfig": {"mode": mode}}
        try:
            response = requests.post(
                url,
                params={"key": self.api_key.strip()},
                json=payload,
                headers={"Content-Type": "application/json"},
                timeout=120,
            )
        except requests.RequestException as error:
            _logger.exception("Error de red al llamar a Gemini (tools)")
            raise UserError("No se pudo contactar a Gemini.") from error
        if response.status_code >= 400:
            _logger.warning(
                "Gemini tools HTTP %s: %s",
                response.status_code,
                response.text,
            )
            raise UserError("Gemini devolvió un error HTTP.")
        try:
            data = response.json()
        except json.JSONDecodeError as error:
            raise UserError("Respuesta inválida de Gemini.") from error
        candidates = data.get("candidates") or []
        if not candidates:
            return {
                "text": None,
                "tool_calls": [],
                "stop_reason": "unknown",
                "raw": data,
            }
        candidate = candidates[0]
        parts = (candidate.get("content") or {}).get("parts") or []
        text_parts = []
        tool_calls = []
        for idx, part in enumerate(parts):
            if not isinstance(part, dict):
                continue
            if "text" in part and part["text"]:
                text_parts.append(part["text"])
            fn = part.get("functionCall")
            if fn and fn.get("name"):
                tool_calls.append(
                    {
                        # Gemini no devuelve un id estable; sintetizamos uno
                        # determinístico para que el caller pueda emparejar
                        # tool_calls ↔ tool_results en el siguiente turno.
                        "id": f"gemini-call-{idx}",
                        "name": fn["name"],
                        "arguments": fn.get("args") or {},
                        # Gemini 2.5+/3 thinking devuelve `thoughtSignature`
                        # en cada functionCall. DEBEMOS re-enviarlo en la
                        # siguiente request o el endpoint rechaza con HTTP
                        # 400 «Function call is missing a thought_signature».
                        "signature": part.get("thoughtSignature") or "",
                    }
                )
        finish = (candidate.get("finishReason") or "").upper()
        if tool_calls:
            stop_reason = "tool_use"
        elif finish == "MAX_TOKENS":
            stop_reason = "max_tokens"
        elif finish in ("STOP", "OK", ""):
            stop_reason = "end_turn"
        else:
            stop_reason = "unknown"
        return {
            "text": "\n".join(t for t in text_parts if t).strip() or None,
            "tool_calls": tool_calls,
            "stop_reason": stop_reason,
            "raw": data,
        }

    def _gemini_messages_payload(self, messages):
        """Convierte la lista neutral a formato Gemini.

        Gemini usa roles `user` / `model` y partes con `text` o
        `functionCall` / `functionResponse`. Mapeamos:
            user        -> role=user, parts=[{text}]
            assistant   -> role=model. Si trae tool_calls, parts con
                functionCall por cada uno; si trae solo content text,
                parts=[{text}].
            tool        -> role=user, parts=[{functionResponse: {name, response}}]
        """
        out = []
        for msg in messages or []:
            role = msg.get("role")
            content = msg.get("content")
            if role == "tool":
                out.append(
                    {
                        "role": "user",
                        "parts": [
                            {
                                "functionResponse": {
                                    "name": msg.get("name") or "tool",
                                    "response": (content if isinstance(content, dict) else {"result": content}),
                                },
                            }
                        ],
                    }
                )
                continue
            if role == "assistant":
                parts = []
                if isinstance(content, str) and content:
                    parts.append({"text": content})
                for call in msg.get("tool_calls") or []:
                    fn_part = {
                        "functionCall": {
                            "name": call["name"],
                            "args": call.get("arguments") or {},
                        },
                    }
                    # Re-emitir thoughtSignature: Gemini 2.5+/3 lo
                    # exige cuando el part tiene functionCall, sino
                    # rechaza HTTP 400.
                    sig = call.get("signature")
                    if sig:
                        fn_part["thoughtSignature"] = sig
                    parts.append(fn_part)
                if not parts:
                    parts = [{"text": ""}]
                out.append({"role": "model", "parts": parts})
                continue
            # user (o system mal pasado — lo tratamos como user)
            text = content if isinstance(content, str) else json.dumps(content or {})
            out.append({"role": "user", "parts": [{"text": text}]})
        return out

    def _generate_with_tools_openai_compatible(
        self,
        messages,
        tools,
        system_full,
        tool_choice,
    ):
        """Adapter para APIs compatibles con OpenAI Chat Completions.

        Soporta `/chat/completions` con `tools` y `tool_choice`. Los
        servidores chinos (DeepSeek, Doubao, GLM, MiniMax, Kimi) usan
        este formato — el adapter es el mismo para todos, solo cambian
        la base_url y el modelo en `rapitech.ai.configuration`.
        """
        self.ensure_one()
        base = self._openai_compatible_base_resolved()
        url = f"{base}/chat/completions"
        oa_messages = []
        if system_full:
            oa_messages.append({"role": "system", "content": system_full})
        for msg in messages or []:
            role = msg.get("role")
            content = msg.get("content")
            if role == "tool":
                oa_messages.append(
                    {
                        "role": "tool",
                        "tool_call_id": msg.get("tool_call_id") or "",
                        "content": (
                            content if isinstance(content, str) else json.dumps(content or {}, ensure_ascii=False)
                        ),
                    }
                )
                continue
            if role == "assistant":
                payload_msg = {"role": "assistant", "content": content or ""}
                tcs = msg.get("tool_calls") or []
                if tcs:
                    payload_msg["tool_calls"] = [
                        {
                            "id": call["id"],
                            "type": "function",
                            "function": {
                                "name": call["name"],
                                "arguments": json.dumps(
                                    call.get("arguments") or {},
                                    ensure_ascii=False,
                                ),
                            },
                        }
                        for call in tcs
                    ]
                oa_messages.append(payload_msg)
                continue
            oa_messages.append(
                {
                    "role": "user",
                    "content": content if isinstance(content, str) else json.dumps(content or {}),
                }
            )
        model = (self.openai_model or _DEFAULT_OPENAI_COMPATIBLE_MODEL).strip()
        payload = {
            "model": model,
            "messages": oa_messages,
            "max_completion_tokens": int(self.max_output_tokens or 2048),
        }
        if not self._openai_compatible_omit_temperature(model):
            payload["temperature"] = float(self.temperature)
        if tools:
            payload["tools"] = [
                {
                    "type": "function",
                    "function": {
                        "name": tool["name"],
                        "description": tool.get("description") or "",
                        "parameters": tool.get("parameters")
                        or {
                            "type": "object",
                            "properties": {},
                        },
                    },
                }
                for tool in tools
            ]
            if tool_choice == "required":
                payload["tool_choice"] = "required"
            elif tool_choice == "none":
                payload["tool_choice"] = "none"
            else:
                payload["tool_choice"] = "auto"
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self.api_key.strip()}",
        }
        try:
            response = requests.post(url, json=payload, headers=headers, timeout=120)
        except requests.RequestException as error:
            _logger.exception("Error de red OpenAI-compatible (tools)")
            raise UserError("No se pudo contactar al servicio de IA compatible con OpenAI.") from error
        if response.status_code >= 400:
            _logger.warning(
                "OpenAI-compatible tools HTTP %s: %s",
                response.status_code,
                response.text,
            )
            raise UserError("El servicio de IA devolvió un error HTTP.")
        try:
            data = response.json()
        except json.JSONDecodeError as error:
            raise UserError("Respuesta inválida del servicio de IA.") from error
        choices = data.get("choices") or []
        if not choices:
            return {
                "text": None,
                "tool_calls": [],
                "stop_reason": "unknown",
                "raw": data,
            }
        choice = choices[0]
        message = choice.get("message") or {}
        finish = (choice.get("finish_reason") or "").lower()
        tool_calls_raw = message.get("tool_calls") or []
        tool_calls = []
        for tc in tool_calls_raw:
            fn = tc.get("function") or {}
            try:
                arguments = json.loads(fn.get("arguments") or "{}")
            except (ValueError, TypeError):
                arguments = {}
            tool_calls.append(
                {
                    "id": tc.get("id") or "",
                    "name": fn.get("name") or "",
                    "arguments": arguments,
                }
            )
        if tool_calls:
            stop_reason = "tool_use"
        elif finish == "length":
            stop_reason = "max_tokens"
        elif finish in ("stop", "end_turn", ""):
            stop_reason = "end_turn"
        else:
            stop_reason = "unknown"
        return {
            "text": (message.get("content") or "").strip() or None,
            "tool_calls": tool_calls,
            "stop_reason": stop_reason,
            "raw": data,
        }

    def _generate_with_tools_anthropic(self, messages, tools, system_full, tool_choice):
        """Adapter para Anthropic Messages API con tool use.

        Tools van como `[{name, description, input_schema}]`. La
        respuesta trae `content` como lista de bloques `text` o
        `tool_use`. `stop_reason` viene explícito en la API.
        """
        self.ensure_one()
        model = (self.anthropic_model or _DEFAULT_ANTHROPIC_MODEL).strip()
        anth_messages = []
        for msg in messages or []:
            role = msg.get("role")
            content = msg.get("content")
            if role == "tool":
                anth_messages.append(
                    {
                        "role": "user",
                        "content": [
                            {
                                "type": "tool_result",
                                "tool_use_id": msg.get("tool_call_id") or "",
                                "content": (
                                    content
                                    if isinstance(content, str)
                                    else json.dumps(content or {}, ensure_ascii=False)
                                ),
                            }
                        ],
                    }
                )
                continue
            if role == "assistant":
                blocks = []
                if isinstance(content, str) and content:
                    blocks.append({"type": "text", "text": content})
                for call in msg.get("tool_calls") or []:
                    blocks.append(
                        {
                            "type": "tool_use",
                            "id": call["id"],
                            "name": call["name"],
                            "input": call.get("arguments") or {},
                        }
                    )
                if not blocks:
                    blocks = [{"type": "text", "text": ""}]
                anth_messages.append({"role": "assistant", "content": blocks})
                continue
            anth_messages.append(
                {
                    "role": "user",
                    "content": content if isinstance(content, str) else json.dumps(content or {}),
                }
            )
        payload = {
            "model": model,
            "max_tokens": int(self.max_output_tokens or 2048),
            "temperature": float(self.temperature),
            "messages": anth_messages,
        }
        if system_full:
            payload["system"] = system_full
        if tools:
            payload["tools"] = [
                {
                    "name": tool["name"],
                    "description": tool.get("description") or "",
                    "input_schema": tool.get("parameters")
                    or {
                        "type": "object",
                        "properties": {},
                    },
                }
                for tool in tools
            ]
            if tool_choice == "required":
                payload["tool_choice"] = {"type": "any"}
            elif tool_choice == "none":
                payload["tool_choice"] = {"type": "none"}
            else:
                payload["tool_choice"] = {"type": "auto"}
        headers = {
            "Content-Type": "application/json",
            "x-api-key": self.api_key.strip(),
            "anthropic-version": _ANTHROPIC_API_VERSION,
        }
        try:
            response = requests.post(
                _ANTHROPIC_MESSAGES_URL,
                json=payload,
                headers=headers,
                timeout=120,
            )
        except requests.RequestException as error:
            _logger.exception("Error de red Anthropic (tools)")
            raise UserError("No se pudo contactar a Anthropic.") from error
        if response.status_code >= 400:
            _logger.warning(
                "Anthropic tools HTTP %s: %s",
                response.status_code,
                response.text,
            )
            raise UserError("Anthropic devolvió un error HTTP.")
        try:
            data = response.json()
        except json.JSONDecodeError as error:
            raise UserError("Respuesta inválida de Anthropic.") from error
        blocks = data.get("content") or []
        text_parts = []
        tool_calls = []
        for block in blocks:
            if not isinstance(block, dict):
                continue
            if block.get("type") == "text":
                if block.get("text"):
                    text_parts.append(block["text"])
            elif block.get("type") == "tool_use":
                tool_calls.append(
                    {
                        "id": block.get("id") or "",
                        "name": block.get("name") or "",
                        "arguments": block.get("input") or {},
                    }
                )
        stop = (data.get("stop_reason") or "").lower()
        if tool_calls or stop == "tool_use":
            stop_reason = "tool_use"
        elif stop == "max_tokens":
            stop_reason = "max_tokens"
        elif stop in ("end_turn", "stop_sequence", ""):
            stop_reason = "end_turn"
        else:
            stop_reason = "unknown"
        return {
            "text": "\n".join(t for t in text_parts if t).strip() or None,
            "tool_calls": tool_calls,
            "stop_reason": stop_reason,
            "raw": data,
        }

    def transcribe_audio(self, audio_bytes, mimetype=None, filename=None):
        """Transcribe audio con el proveedor configurado cuando la API soporta audio."""
        self.ensure_one()
        if not (self.api_key or "").strip():
            raise UserError("Falta configurar la clave API de IA.")
        if not audio_bytes:
            raise UserError("El audio recibido está vacío.")
        if self.provider == "gemini":
            return self._transcribe_audio_gemini(audio_bytes, mimetype=mimetype)
        if self.provider == "openai_compatible":
            return self._transcribe_audio_openai_compatible(
                audio_bytes,
                mimetype=mimetype,
                filename=filename,
            )
        if self.provider == "anthropic":
            raise UserError("Anthropic Claude no soporta transcripción de audio en esta integración.")
        raise UserError("Proveedor de IA no soportado para transcripción.")

    @staticmethod
    def parse_plan_tolerant(text):
        """Parsea la respuesta JSON del LLM tolerando prosa alrededor.

        Devuelve el dict parseado o `None` si no se pudo recuperar uno.
        El caller decide el fallback (p. ej. un plan no-op con mensaje
        «¿me lo repetís?») — este helper nunca levanta.

        Estrategia:
            1. `json.loads` directo sobre el texto limpio.
            2. Busca el primer `{` y extrae el objeto balanceado más
               largo a partir de ahí, respetando strings y escapes.

        Cualquier canal que use JSON estructurado (voice planner del
        kiosco, WhatsApp, etc.) pasa por este parser para evitar
        comportamientos divergentes cuando Gemini envuelve el JSON en
        markdown o prosa.
        """
        if not isinstance(text, str) or not text.strip():
            return None
        candidate = text.strip()
        try:
            return json.loads(candidate)
        except json.JSONDecodeError:
            pass
        start = candidate.find("{")
        if start < 0:
            return None
        depth = 0
        in_string = False
        escape = False
        for idx in range(start, len(candidate)):
            ch = candidate[idx]
            if in_string:
                if escape:
                    escape = False
                elif ch == "\\":
                    escape = True
                elif ch == '"':
                    in_string = False
                continue
            if ch == '"':
                in_string = True
                continue
            if ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
                if depth == 0:
                    chunk = candidate[start : idx + 1]
                    try:
                        return json.loads(chunk)
                    except json.JSONDecodeError:
                        return None
        return None

    @staticmethod
    def _strip_markdown_fences(raw):
        if not raw or not isinstance(raw, str):
            return raw
        stripped = raw.strip()
        if stripped.startswith("```"):
            stripped = re.sub(r"^```\w*\s*", "", stripped, flags=re.IGNORECASE)
            stripped = re.sub(r"\s*```\s*$", "", stripped)
        return stripped.strip()

    @api.model
    def parse_json_object_from_model_text(self, raw_text):
        if not raw_text or not isinstance(raw_text, str):
            return {}
        stripped = type(self)._strip_markdown_fences(raw_text.strip())
        if not isinstance(stripped, str):
            return {}
        try:
            data = json.loads(stripped)
        except (json.JSONDecodeError, TypeError, ValueError):
            return {}
        return data if isinstance(data, dict) else {}

    def generate_structured_reply(self, user_text, system_instruction=None):
        """Solicita al proveedor una salida en JSON (MIME en Gemini, json_object en OpenAI compatible, prompt en Claude).

        La cadena devuelta puede traer cercas markdown; quien llame debe usar
        ``parse_json_object_from_model_text`` o ``_strip_markdown_fences`` antes de parsear.
        """
        self.ensure_one()
        if not (self.api_key or "").strip():
            raise UserError("Falta configurar la clave API de IA.")
        text = (user_text or "").strip()
        if not text:
            raise UserError("El mensaje del usuario está vacío.")
        system_full = self._build_full_system_text(
            system_instruction=system_instruction,
            business_context=None,
        )
        if self.provider == "gemini":
            raw = self._generate_gemini(text, system_full, response_mime_type="application/json")
            return self._strip_markdown_fences(raw)
        if self.provider == "openai_compatible":
            raw = self._generate_openai_compatible(text, system_full, response_json=True)
            return self._strip_markdown_fences(raw)
        if self.provider == "anthropic":
            raw = self._generate_anthropic(text, system_full, response_json=True)
            return self._strip_markdown_fences(raw)
        raise UserError("Proveedor de IA no soportado.")

    def _generate_gemini(self, user_text, system_full, response_mime_type=None):
        """POST a generateContent de Gemini; opcionalmente fuerza responseMimeType (por ejemplo application/json)."""
        self.ensure_one()
        model = (self.gemini_model or _DEFAULT_GEMINI_MODEL).strip()
        url = _GEMINI_GENERATE_CONTENT_URL.format(model=model)
        generation_config = {
            "temperature": float(self.temperature),
            "maxOutputTokens": int(self.max_output_tokens or 2048),
        }
        if response_mime_type:
            generation_config["responseMimeType"] = response_mime_type
        payload = {
            "contents": [
                {
                    "role": "user",
                    "parts": [{"text": user_text}],
                }
            ],
            "generationConfig": generation_config,
        }
        if system_full:
            payload["systemInstruction"] = {"parts": [{"text": system_full}]}
        try:
            response = requests.post(
                url,
                params={"key": self.api_key.strip()},
                json=payload,
                headers={"Content-Type": "application/json"},
                timeout=120,
            )
        except requests.RequestException as error:
            _logger.exception("Error de red al llamar a Gemini")
            raise UserError("No se pudo contactar al servicio Gemini. Compruebe red y clave API.") from error
        if response.status_code >= 400:
            _logger.warning("Gemini error HTTP %s: %s", response.status_code, response.text)
            raise UserError("El servicio Gemini devolvió un error. Revise modelo y clave API.")
        try:
            data = response.json()
        except json.JSONDecodeError as error:
            raise UserError("Respuesta inválida del servicio Gemini.") from error
        candidates = data.get("candidates") or []
        if not candidates:
            raise UserError("Gemini no devolvió candidatos de respuesta.")
        parts = (candidates[0].get("content") or {}).get("parts") or []
        texts = [content_piece.get("text") for content_piece in parts if isinstance(content_piece, dict)]
        combined = "\n".join(text_segment for text_segment in texts if text_segment).strip()
        if not combined:
            raise UserError("Gemini devolvió una respuesta vacía.")
        return combined

    def _transcribe_audio_gemini(self, audio_bytes, mimetype=None):
        """Envía audio como inline_data a Gemini y devuelve una transcripción en texto."""
        self.ensure_one()
        model = (self.gemini_model or _DEFAULT_GEMINI_MODEL).strip()
        url = _GEMINI_GENERATE_CONTENT_URL.format(model=model)
        payload = {
            "contents": [
                {
                    "role": "user",
                    "parts": [
                        {
                            "text": (
                                "Transcribe este audio en español de forma fiel. "
                                "Devuelve solo el texto transcrito, sin comentarios adicionales."
                            )
                        },
                        {
                            "inline_data": {
                                "mime_type": mimetype or "audio/ogg",
                                "data": base64.b64encode(audio_bytes).decode("ascii"),
                            }
                        },
                    ],
                }
            ],
            "generationConfig": {
                "temperature": 0,
                "maxOutputTokens": int(self.max_output_tokens or 2048),
            },
        }
        try:
            response = requests.post(
                url,
                params={"key": self.api_key.strip()},
                json=payload,
                headers={"Content-Type": "application/json"},
                timeout=120,
            )
        except requests.RequestException as error:
            _logger.exception("Error de red al transcribir audio con Gemini")
            raise UserError("No se pudo contactar al servicio Gemini para transcribir audio.") from error
        if response.status_code >= 400:
            _logger.warning("Gemini audio transcription HTTP %s: %s", response.status_code, response.text)
            raise UserError("El servicio Gemini devolvió un error al transcribir audio.")
        try:
            data = response.json()
        except json.JSONDecodeError as error:
            raise UserError("Respuesta inválida del servicio Gemini al transcribir audio.") from error
        candidates = data.get("candidates") or []
        if not candidates:
            raise UserError("Gemini no devolvió candidatos de transcripción.")
        parts = (candidates[0].get("content") or {}).get("parts") or []
        texts = [content_piece.get("text") for content_piece in parts if isinstance(content_piece, dict)]
        combined = "\n".join(text_segment for text_segment in texts if text_segment).strip()
        if not combined:
            raise UserError("Gemini devolvió una transcripción vacía.")
        return combined

    def _generate_openai_compatible(self, user_text, system_full, response_json=False):
        self.ensure_one()
        base = self._openai_compatible_base_resolved()
        url = f"{base}/chat/completions"
        messages = []
        if system_full:
            messages.append({"role": "system", "content": system_full})
        messages.append({"role": "user", "content": user_text})
        model = (self.openai_model or _DEFAULT_OPENAI_COMPATIBLE_MODEL).strip()
        payload = {
            "model": model,
            "messages": messages,
            "max_completion_tokens": int(self.max_output_tokens or 2048),
        }
        if not self._openai_compatible_omit_temperature(model):
            payload["temperature"] = float(self.temperature)
        if response_json:
            payload["response_format"] = {"type": "json_object"}
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self.api_key.strip()}",
        }
        try:
            response = requests.post(url, json=payload, headers=headers, timeout=120)
        except requests.RequestException as error:
            _logger.exception("Error de red al llamar API compatible OpenAI")
            raise UserError("No se pudo contactar al servicio de IA compatible con OpenAI.") from error
        if response.status_code >= 400:
            _logger.warning("OpenAI-compatible error HTTP %s: %s", response.status_code, response.text)
            raise UserError("El servicio de IA devolvió un error HTTP.")
        try:
            data = response.json()
        except json.JSONDecodeError as error:
            raise UserError("Respuesta inválida del servicio de IA.") from error
        choices = data.get("choices") or []
        if not choices:
            raise UserError("El servicio no devolvió opciones de respuesta.")
        message = choices[0].get("message") or {}
        content = message.get("content")
        if not content:
            raise UserError("El servicio devolvió una respuesta vacía.")
        return content.strip()

    def _transcribe_audio_openai_compatible(self, audio_bytes, mimetype=None, filename=None):
        """Envía audio a /audio/transcriptions de una API compatible con OpenAI."""
        self.ensure_one()
        base = self._openai_compatible_base_resolved()
        url = f"{base}/audio/transcriptions"
        model = (self.openai_transcription_model or _DEFAULT_OPENAI_COMPATIBLE_TRANSCRIPTION_MODEL).strip()
        # WhatsApp/Evolution mandan audio como `.oga` (mismo container OGG
        # que `.ogg` pero con extensión distinta). Algunos providers
        # OpenAI-compatible rechazan `.oga` con HTTP 400 "Unsupported
        # file format oga". Normalizamos a `.ogg` para mejorar
        # compatibilidad sin tocar el binario.
        normalized_filename = filename or "audio.ogg"
        if normalized_filename.lower().endswith(".oga"):
            normalized_filename = normalized_filename[:-4] + ".ogg"
        normalized_mimetype = mimetype or "application/octet-stream"
        if normalized_mimetype == "audio/oga":
            normalized_mimetype = "audio/ogg"
        files = {
            "file": (
                normalized_filename,
                io.BytesIO(audio_bytes),
                normalized_mimetype,
            )
        }
        data = {"model": model}
        headers = {"Authorization": f"Bearer {self.api_key.strip()}"}
        try:
            response = requests.post(
                url,
                data=data,
                files=files,
                headers=headers,
                timeout=120,
            )
        except requests.RequestException as error:
            _logger.exception("Error de red al transcribir audio con API compatible OpenAI")
            raise UserError(
                "No se pudo contactar al servicio de IA compatible con OpenAI para transcribir audio."
            ) from error
        if response.status_code >= 400:
            _logger.warning(
                "OpenAI-compatible audio transcription HTTP %s: %s",
                response.status_code,
                response.text,
            )
            raise UserError("El servicio de IA devolvió un error al transcribir audio.")
        try:
            response_data = response.json()
        except json.JSONDecodeError as error:
            raise UserError("Respuesta inválida del servicio de IA al transcribir audio.") from error
        text = response_data.get("text")
        if not text:
            raise UserError("El servicio devolvió una transcripción vacía.")
        return text.strip()

    def _generate_anthropic(self, user_text, system_full, response_json=False):
        self.ensure_one()
        model = (self.anthropic_model or _DEFAULT_ANTHROPIC_MODEL).strip()
        payload = {
            "model": model,
            "max_tokens": int(self.max_output_tokens or 2048),
            "messages": [{"role": "user", "content": user_text}],
            "temperature": float(self.temperature),
        }
        effective_system = system_full or ""
        if response_json:
            directive = (
                "Responde EXCLUSIVAMENTE con un objeto JSON válido. "
                "No uses markdown, no envuelvas en ```json, no agregues "
                "comentarios ni texto fuera del objeto."
            )
            effective_system = f"{directive}\n\n{effective_system}" if effective_system else directive
        if effective_system:
            payload["system"] = effective_system
        headers = {
            "Content-Type": "application/json",
            "x-api-key": self.api_key.strip(),
            "anthropic-version": _ANTHROPIC_API_VERSION,
        }
        try:
            response = requests.post(
                _ANTHROPIC_MESSAGES_URL,
                json=payload,
                headers=headers,
                timeout=120,
            )
        except requests.RequestException as error:
            _logger.exception("Error de red al llamar Anthropic Messages")
            raise UserError("No se pudo contactar al servicio Anthropic Claude.") from error
        if response.status_code >= 400:
            _logger.warning("Anthropic error HTTP %s: %s", response.status_code, response.text)
            raise UserError("El servicio de IA devolvió un error HTTP.")
        try:
            data = response.json()
        except json.JSONDecodeError as error:
            raise UserError("Respuesta inválida del servicio Anthropic.") from error
        combined = self._text_from_anthropic_message_payload(data)
        if not combined:
            raise UserError("Claude devolvió una respuesta vacía.")
        return combined

    def action_open_playground_wizard(self):
        """Abre el asistente transitorio de prueba de IA ligado a este registro de configuración."""
        self.ensure_one()
        return {
            "type": "ir.actions.act_window",
            "name": "Prueba de IA",
            "res_model": "rapitech.ai.playground.wizard",
            "view_mode": "form",
            "target": "new",
            "context": {"default_configuration_id": self.id},
        }
