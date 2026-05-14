# -*- coding: utf-8 -*-

from __future__ import annotations

import logging
import re

from odoo import _, api, fields, models
from odoo.exceptions import ValidationError

_logger = logging.getLogger(__name__)


# Fallback hardcoded usado cuando no hay persona configurada en BD
# (tests sin DB, primera instalación, errores de carga). NO se usa
# en producción una vez que hay datos seed.
DEFAULT_PERSONA_FALLBACK = {
    "bot_name": "Moqui",
    "tone": "neutral_cordial",
    "emoji_set": "🚌",
    "greeting_extras": "",
    "closing_extras": "",
    "persona_prompt": (
        "Hablás en español peruano neutral cordial. "
        "Sin argentinismos. Tutéa al cliente. Frases breves. "
        "Emojis moderados."
    ),
}


# Tonos disponibles (Selection del modelo).
_TONE_CHOICES = [
    ("neutral_cordial", "Neutral cordial"),
    ("alegre", "Alegre / animoso"),
    ("serio", "Serio / profesional"),
    ("formal", "Formal (usted)"),
    ("cercano", "Cercano / amigable"),
    ("seasonal_xmas", "Navideño (seasonal)"),
    ("seasonal_fiestas", "Fiestas patrias (seasonal)"),
]


class BotPersona(models.Model):
    _name = "rapitech.bot.persona"
    _description = "Personalidad del bot"
    _order = "priority desc, name"

    # ----- Identidad -----

    name = fields.Char(
        string="Nombre interno",
        required=True,
        help=('Etiqueta admin (ej: "Moqui default", "Navideño 2026"). NO se muestra al cliente.'),
    )
    bot_name = fields.Char(
        string="Nombre del bot",
        required=True,
        default="Moqui",
        help=(
            "Nombre que el cliente verá en mensajes (ej: "
            '"¡Hola! Soy *Moqui*..."). Cambiarlo cambia la firma del '
            "bot en todos los canales que usen esta persona."
        ),
    )

    # ----- Tono -----

    tone = fields.Selection(
        _TONE_CHOICES,
        string="Tono",
        required=True,
        default="neutral_cordial",
        help=("Tono general del bot. El LLM recibe este label como pista en el system prompt."),
    )

    greeting_extras = fields.Text(
        string="Frase extra al saludar",
        help=(
            "Frase opcional concatenada al saludo (ej: "
            '"¡Felices fiestas! 🎄"). Se referencia en templates '
            "Jinja como {{ persona.greeting_extras }}."
        ),
    )
    closing_extras = fields.Text(
        string="Frase extra al cerrar",
        help=('Frase opcional concatenada al cierre (ej: "Buen viaje y felices fiestas con tu familia 🎄✨").'),
    )

    emoji_set = fields.Char(
        string="Emojis predilectos",
        default="🚌",
        help=('Emojis que el bot usa (separados por espacio). Ejemplos: "🚌", "🚌 🎄 ✨ 🎁".'),
    )

    # ----- Prompt LLM -----

    persona_prompt = fields.Text(
        string="Instrucción al LLM",
        help=(
            "Bloque de texto que se concatena al system prompt LLM "
            "SOLO en generación de texto al cliente (NLG). NUNCA al "
            "NLU (extracción de slots — schema JSON inmutable)."
        ),
    )

    # ----- Activación seasonal -----

    seasonal_start = fields.Date(
        string="Activación desde",
        help=("Si está set, la persona se activa automáticamente desde esta fecha. Útil para personas seasonal "),
    )
    seasonal_end = fields.Date(
        string="Activación hasta",
        help="Última fecha activa de la persona seasonal.",
    )

    priority = fields.Integer(
        string="Prioridad",
        default=10,
        help=(
            "Cuando dos personas están activas al mismo tiempo, gana la de mayor priority. Default: 10. Seasonal: 100. "
        ),
    )

    # ----- Canales soportados -----

    channel_whatsapp = fields.Boolean(
        string="Canal WhatsApp",
        default=True,
        help="Persona disponible para el canal WhatsApp.",
    )
    channel_kiosk = fields.Boolean(
        string="Canal Web / kiosko táctil",
        default=True,
        help="Persona disponible para el canal web / kiosko táctil.",
    )

    # ----- Meta -----

    is_default = fields.Boolean(
        string="Default",
        help=(
            "Persona usada cuando ninguna otra está activa por fecha. Solo una persona puede ser default por compañía."
        ),
    )
    active = fields.Boolean(default=True)
    company_id = fields.Many2one(
        "res.company",
        required=True,
        default=lambda self: self.env.company,
        index=True,
    )

    # ----- Preview computado -----

    preview_welcome = fields.Char(
        string="Preview saludo",
        compute="_compute_preview_welcome",
        help="Vista previa del saludo con esta persona aplicada.",
    )

    @api.depends("bot_name", "emoji_set", "greeting_extras")
    def _compute_preview_welcome(self):
        for rec in self:
            emoji = (rec.emoji_set or "").strip().split()[:1]
            emoji = emoji[0] if emoji else ""
            extras = (rec.greeting_extras or "").strip()
            parts = [f"¡Hola! Soy *{rec.bot_name or 'Bot'}* {emoji}".strip()]
            if extras:
                parts.append(extras)
            parts.append("¿De qué ciudad sales?")
            rec.preview_welcome = "\n".join(parts)

    # ----- Validaciones -----

    @api.constrains("is_default", "company_id", "active")
    def _check_one_default(self):
        """Solo una persona puede ser is_default=True por compañía
        (entre las activas).
        """
        for rec in self:
            if not rec.is_default or not rec.active:
                continue
            dup = self.search(
                [
                    ("company_id", "=", rec.company_id.id),
                    ("is_default", "=", True),
                    ("active", "=", True),
                    ("id", "!=", rec.id),
                ],
                limit=1,
            )
            if dup:
                raise ValidationError(
                    _(
                        "Ya existe una persona default activa para esta "
                        'compañía: "%s". Desmarcá esa o desactivála '
                        "antes de marcar otra como default."
                    )
                    % dup.name
                )

    @api.constrains("seasonal_start", "seasonal_end")
    def _check_seasonal_range(self):
        for rec in self:
            if rec.seasonal_start and rec.seasonal_end:
                if rec.seasonal_end < rec.seasonal_start:
                    raise ValidationError(_("La fecha de fin seasonal no puede ser anterior a la de inicio."))

    @api.constrains("emoji_set")
    def _check_emoji_set_no_html(self):
        """Evita inyección HTML en el emoji_set (paranoia leve)."""
        for rec in self:
            if rec.emoji_set and re.search(r"[<>&]", rec.emoji_set):
                raise ValidationError(_("El campo emojis no puede contener < > o &."))

    # ----- Resolver -----

    @api.model
    def resolve_active(self, channel="whatsapp", company=None, explicit_persona_id=None):
        """Devuelve la persona activa para el canal en este momento.

        Prioridad:

        1. ``explicit_persona_id`` si está set y la persona está activa
           (override desde config del canal).
        2. Personas con ``seasonal_start <= today <= seasonal_end``
           y mayor ``priority``, filtradas por canal habilitado.
        3. Persona ``is_default=True`` para la compañía y canal.
        4. Ninguna (``None``) — el consumidor usa
           ``DEFAULT_PERSONA_FALLBACK``.

        Args:
            channel: ``'whatsapp'`` | ``'kiosk'`` | otro.
            company: ``res.company`` o ``None`` (usa env.company).
            explicit_persona_id: ID forzado por config del canal
                (override total).

        Returns:
            Recordset con 1 record o ``None``.

        Para pasar a templates Jinja, usar
        ``.to_render_dict()`` sobre el recordset retornado.
        """
        company = company or self.env.company
        channel_field = self._channel_to_field(channel)
        today = fields.Date.context_today(self)

        # 1. Override explícito.
        if explicit_persona_id:
            try:
                explicit = self.browse(int(explicit_persona_id)).exists()
            except (TypeError, ValueError):
                explicit = self.browse([])
            if explicit and explicit.active:
                return explicit

        common = [
            ("company_id", "=", company.id),
            ("active", "=", True),
        ]
        if channel_field:
            common.append((channel_field, "=", True))

        # 2. Seasonal en rango.
        seasonal = self.search(
            common
            + [
                ("seasonal_start", "<=", today),
                ("seasonal_end", ">=", today),
            ],
            order="priority desc, id",
            limit=1,
        )
        if seasonal:
            return seasonal

        # 3. Default.
        default = self.search(
            common
            + [
                ("is_default", "=", True),
            ],
            limit=1,
        )
        if default:
            return default

        return None

    @staticmethod
    def _channel_to_field(channel):
        """Mapea el nombre de canal al campo del modelo."""
        return {
            "whatsapp": "channel_whatsapp",
            "kiosk": "channel_kiosk",
        }.get((channel or "").lower())

    # ----- Inyección al system prompt LLM -----

    def inject_into_nlg_prompt(self, base_system_prompt):
        """Concatena ``persona_prompt`` al final del system prompt
        para generación de texto al cliente.

        NUNCA usar en NLU (extracción de slots) — eso rompe el
        schema JSON.

        Args:
            base_system_prompt: prompt base del nodo NLG.

        Returns:
            ``str`` con prompt concatenado. Si la persona es
            ``None``, devuelve el prompt base sin tocar.
        """
        if not self:
            return base_system_prompt or ""
        self.ensure_one()
        parts = [(base_system_prompt or "").strip()]
        if self.persona_prompt:
            parts.append("PERSONA: " + self.persona_prompt.strip())
        if self.tone:
            tone_label = dict(_TONE_CHOICES).get(self.tone, self.tone)
            parts.append(f"Tono: {tone_label}")
        return "\n\n".join(p for p in parts if p)

    # ----- Helpers para templates -----

    def to_template_dict(self):
        """Devuelve un dict serializable para inyectar en templates
        Jinja como ``{{ persona }}``.

        Útil cuando el template corre fuera del recordset Odoo (ej:
        en tests, en threads, en subagents).
        """
        if not self:
            return dict(DEFAULT_PERSONA_FALLBACK)
        self.ensure_one()
        return {
            "bot_name": self.bot_name or "",
            "tone": self.tone or "",
            "emoji_set": self.emoji_set or "",
            "greeting_extras": self.greeting_extras or "",
            "closing_extras": self.closing_extras or "",
            "persona_prompt": self.persona_prompt or "",
        }

    def to_render_dict(self):
        """``to_template_dict`` con ``tone_label`` extra.

        Usado por renderers y nodos que pasan persona a templates
        Jinja como dict.
        """
        if not self:
            return dict(DEFAULT_PERSONA_FALLBACK)
        self.ensure_one()
        d = self.to_template_dict()
        d["tone_label"] = dict(_TONE_CHOICES).get(self.tone, self.tone)
        return d
