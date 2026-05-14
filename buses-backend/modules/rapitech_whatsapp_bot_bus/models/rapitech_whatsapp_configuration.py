# -*- coding: utf-8 -*-
"""Extensión de `rapitech.whatsapp.configuration` con audio entrante
y web handoff.

Post F-ARCH.7: la memoria persistente + LangGraph son siempre ON.
Los flags ``use_persistent_memory`` / ``use_langgraph`` /
``use_tool_calling`` fueron eliminados — el path único es webhook →
LangGraph.
"""

from __future__ import annotations

import secrets

from odoo import api, fields, models


class RapitechWhatsappConfiguration(models.Model):
    _inherit = "rapitech.whatsapp.configuration"

    # --- Estado de conversación (TTL para limpieza por cron) ----------
    conversation_state_ttl_hours = fields.Integer(
        string="TTL estado (horas)",
        default=24,
        help=(
            "Cuántas horas sin mensajes antes de limpiar los slots del "
            "contacto. El cron cron_rapitech_whatsapp_memory_expire_stale "
            "lo aplica."
        ),
    )

    # --- Audio entrante -------------------------------------------------
    audio_transcription_provider = fields.Selection(
        [
            ("none", "Ninguno"),
            ("whisper", "OpenAI Whisper"),
            ("gemini", "Gemini audio"),
        ],
        string="Transcripción de audio",
        default="none",
        help=("Proveedor usado para transcribir audios entrantes antes de procesarlos como texto."),
    )
    audio_max_seconds = fields.Integer(
        string="Máx. duración de audio (s)",
        default=60,
        help="Audios más largos se rechazan con un mensaje al usuario.",
    )

    # --- Handoff a la web -----------------------------------------------
    enable_web_handoff = fields.Boolean(
        string="Ofrecer link a la web",
        default=False,
        help=(
            "Cuando esté activo y `web_handoff_base_url` esté configurada, "
            "el bot propone continuar la compra en el portal web después "
            "de recolectar los datos mínimos del dominio. El módulo de "
            "negocio define qué ruta recibe el link mediante el hook "
            "`_wa_domain_handoff_link_path`."
        ),
    )
    web_handoff_base_url = fields.Char(
        string="URL pública del sitio",
        help=(
            "Dominio público donde corre el portal — ej. "
            "https://reservas.mi-empresa.com. El bot construye el link "
            "concatenando base + path del dominio + el token firmado. "
            "Sin valor, la feature queda apagada aunque "
            "`enable_web_handoff` esté prendido."
        ),
    )
    web_handoff_ttl_minutes = fields.Integer(
        string="Expiración del link (min)",
        default=15,
        help=(
            "Minutos de vigencia del link que se manda al cliente. Pasado "
            "ese tiempo el portal rechaza el token y pide uno nuevo."
        ),
    )
    web_handoff_secret = fields.Char(
        string="Secret del link (auto)",
        copy=False,
        help=("Clave HMAC con la que Odoo firma cada token de handoff. Se genera sola al activar la feature."),
    )

    # ------------------------------------------------------------------
    # Secret auto-gen
    # ------------------------------------------------------------------

    @api.model_create_multi
    def create(self, vals_list):
        for vals in vals_list:
            if vals.get("enable_web_handoff") and not vals.get("web_handoff_secret"):
                vals["web_handoff_secret"] = secrets.token_urlsafe(32)
        return super().create(vals_list)

    def write(self, vals):
        if vals.get("enable_web_handoff") and not vals.get("web_handoff_secret"):
            need_secret = self.filtered(lambda r: not (r.web_handoff_secret or "").strip())
            if need_secret:
                for rec in need_secret:
                    rec.sudo().write(
                        {
                            "web_handoff_secret": secrets.token_urlsafe(32),
                        }
                    )
        return super().write(vals)
