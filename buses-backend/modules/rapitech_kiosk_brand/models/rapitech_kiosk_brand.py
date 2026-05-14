# -*- coding: utf-8 -*-
"""Brand contract — identidad visual del kiosk + persona del bot.

El frontend kiosk (Electron + React) fetchea este modelo al boot
y monta los tokens visuales como CSS custom properties. Cambios en
admin reflejan en el kiosk SIN rebuild/redeploy.

Diseño:
- 6 key colors (primary/secondary/tertiary/neutral/neutral_variant/error)
  desde donde el frontend expande las 27 paletas tonales M3 con
  ``@material/material-color-utilities``.
- Bot persona separable de visuales: nombre, locale voz, mood
  personality (mapea a colores WavingRobot SVG).
- Density configurable por kiosk (touch targets ≥48dp M3, ≥64
  recomendado, primarios ≥80).
- Idle attractor: dim noche, segundos para volver a attract loop.
- Idiomas habilitados CSV (ES/EN/Quechua first-class).
- AI visual intensity (low/medium/high) — feature flag para hardware
  débil que no aguanta BorderBeam + TravelingGlow + Sparkles.
"""

from __future__ import annotations

import re

from odoo import _, api, fields, models
from odoo.exceptions import ValidationError

_HEX_RE = re.compile(r"^#(?:[0-9A-Fa-f]{3}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$")

CHANNEL_BASE = "rapitech.kiosk.brand"
"""Prefijo de canal `bus.bus` para push notifications de cambios.
El canal completo es ``f'{CHANNEL_BASE}:{company_id}'`` — el
frontend escucha al canal del company al que está asociado y
recibe push instantáneo cuando admin cambia colors / bot_name."""


class RapitechKioskBrand(models.Model):
    _name = "rapitech.kiosk.brand"
    _description = "Identidad visual kiosk + persona del bot"
    _rec_name = "company_id"

    company_id = fields.Many2one(
        "res.company",
        string="Compañía",
        required=True,
        default=lambda self: self.env.company,
        ondelete="cascade",
    )
    active = fields.Boolean(default=True)

    # ------------------------------------------------------------------
    # Bot persona
    # ------------------------------------------------------------------
    bot_name = fields.Char(
        string="Nombre del bot",
        default="Rumi",
        required=True,
        help=(
            "Nombre que el voice planner usa al saludar y que el "
            "frontend muestra en bubbles, status strip, etc. "
            "Cambiar acá → cambia en LLM system prompt + UI."
        ),
    )
    bot_voice_locale = fields.Selection(
        [
            ("es-PE", "Español Perú"),
            ("es-MX", "Español México"),
            ("es-ES", "Español España"),
        ],
        string="Locale voz",
        default="es-PE",
        required=True,
    )
    bot_personality = fields.Selection(
        [
            ("moqui", "Moqui (cálido amarillo)"),
            ("alegre", "Alegre"),
            ("formal", "Formal"),
            ("cercano", "Cercano"),
            ("navideno", "Navideño"),
        ],
        string="Personalidad",
        default="moqui",
        required=True,
        help=(
            "Mapea al color set del WavingRobot SVG (eyes/glow/screen). "
            'Por ejemplo "moqui" usa amarillos cálidos; "navideno" '
            'rojo-verde; "formal" tonos neutros.'
        ),
    )

    # ------------------------------------------------------------------
    # Brand key colors (sRGB hex). Frontend expande a 27 roles M3.
    # ------------------------------------------------------------------
    color_primary = fields.Char(
        string="Color primario",
        default="#F2C53A",
        required=True,
        help="Color principal de marca. Hex sRGB. Frontend genera paleta tonal completa M3.",
    )
    color_secondary = fields.Char(
        string="Color secundario",
        default="#3D3A35",
        required=True,
    )
    color_tertiary = fields.Char(
        string="Color terciario (AI accent)",
        default="#8B5CF6",
        required=True,
        help=(
            "Reservado para indicadores de IA agentic — bordes que "
            "brillan cuando el bot está actuando, status strip, etc. "
            "Default violeta (cyan→violet→magenta gradient). NO usar "
            "mismo color que primary para no colisionar."
        ),
    )
    color_neutral = fields.Char(
        string="Neutral oscuro",
        default="#1A1815",
        required=True,
    )
    color_neutral_variant = fields.Char(
        string="Neutral claro",
        default="#FFFBEF",
        required=True,
    )
    color_error = fields.Char(
        string="Color error",
        default="#B3261E",
        required=True,
    )

    # ------------------------------------------------------------------
    # Brand assets
    # ------------------------------------------------------------------
    logo_image = fields.Binary(
        string="Logo (SVG/PNG)",
        attachment=True,
        help="Logo de marca. Servido por /web/image/ — recomendado SVG.",
    )
    favicon_image = fields.Binary(
        string="Favicon",
        attachment=True,
    )
    splash_background_color = fields.Char(
        string="Fondo splash screen",
        default="#0B1220",
        help=(
            "Color de fondo del splash window de Electron al boot. "
            "Recomendado dark color de marca (Linear/Notion-style). "
            "NUNCA blanco — provoca white flash."
        ),
    )

    # ------------------------------------------------------------------
    # Typography
    # ------------------------------------------------------------------
    font_display = fields.Selection(
        [
            ("inter", "Inter Variable (default, OFL gratis)"),
            ("roboto-flex", "Roboto Flex (M3 native)"),
            ("public-sans", "Public Sans (USWDS)"),
        ],
        string="Familia tipográfica",
        default="inter",
        required=True,
        help=(
            "Frontend bundlea localmente las fonts disponibles "
            "(self-host, no Google Fonts CDN — kiosk offline-capable)."
        ),
    )

    # ------------------------------------------------------------------
    # Density táctil
    # ------------------------------------------------------------------
    touch_target_min_px = fields.Integer(
        string="Touch target mínimo (px)",
        default=64,
        required=True,
        help=(
            "M3 mínimo es 48dp; kiosk público recomendado 64+. "
            "Aplica a todos los botones / inputs / iconos clickeables."
        ),
    )
    touch_target_primary_px = fields.Integer(
        string="Touch target primario (px)",
        default=80,
        required=True,
        help="CTAs primarios (Continuar, Confirmar, Pagar).",
    )

    # ------------------------------------------------------------------
    # Idle attractor (loop cuando nadie interactúa)
    # ------------------------------------------------------------------
    attractor_dim_night = fields.Boolean(
        string="Atenuar 40% de noche (23:00-06:00)",
        default=True,
        help="Anti burn-in LCD 24/7. Dim 40% durante horas sin tráfico.",
    )
    attractor_idle_seconds = fields.Integer(
        string="Segundos sin interacción → volver a attractor",
        default=60,
        required=True,
    )
    ai_visual_intensity = fields.Selection(
        [
            ("low", "Low — solo rings static, sin shimmer"),
            ("medium", "Medium — BorderBeam + glow estático"),
            ("high", "High — full agentic visuals (default)"),
        ],
        string="Intensidad visual IA",
        default="high",
        required=True,
        help=(
            'Feature flag para hardware kiosk débil. "Low" desactiva '
            'BorderBeam + TravelingGlow; "Medium" deja borde estático; '
            '"High" activa todo. Ajustar según FPS del hardware target.'
        ),
    )

    # ------------------------------------------------------------------
    # Idiomas habilitados
    # ------------------------------------------------------------------
    languages_enabled = fields.Char(
        string="Idiomas habilitados (CSV)",
        default="es-PE,en-US,qu-PE",
        required=True,
        help=("Locales habilitados para el switcher top-right. Default ES/EN/Quechua — diferenciador kiosk Perú."),
    )

    _sql_constraints = [
        (
            "unique_company",
            "unique(company_id)",
            "Solo una identidad visual por compañía.",
        ),
    ]

    # ------------------------------------------------------------------
    # write() override — push real-time vía bus.bus
    # ------------------------------------------------------------------
    def write(self, vals):
        """Tras cualquier cambio, dispara push al `bus.bus` para que
        el frontend kiosk refetch + repinte sin esperar el próximo
        poll. Latency cliente cambia → kiosk repinta: <2s.
        """
        result = super().write(vals)
        try:
            for record in self:
                channel = self.channel_for_company(record.company_id)
                self.env["bus.bus"]._sendone(
                    channel,
                    "brand_changed",
                    {
                        "company_id": record.company_id.id,
                        "brand_id": record.id,
                        "updated_at": fields.Datetime.to_string(
                            record.write_date or fields.Datetime.now(),
                        ),
                    },
                )
        except Exception:
            # No bloquear el write si el bus tiene un problema —
            # el SWR poll del frontend cubre como fallback.
            import logging

            logging.getLogger(__name__).warning(
                "rapitech_kiosk_brand: bus.bus push falló (write OK)",
                exc_info=True,
            )
        return result

    @api.model
    def channel_for_company(self, company):
        """Nombre del canal `bus.bus` que escuchan kiosks de una
        compañía. Frontend lee este canal vía `/longpolling/poll`."""
        company_id = company.id if company else self.env.company.id
        return f"{CHANNEL_BASE}:{company_id}"

    def bump_version_action(self):
        """Botón admin: 'Aplicar al kiosk ahora'. Dispara push directo
        al canal `bus.bus` sin tocar campos. UX para cuando el
        operador hace múltiples cambios y quiere forzar push final
        (ej. acaba de subir logo nuevo)."""
        for record in self:
            channel = self.channel_for_company(record.company_id)
            self.env["bus.bus"]._sendone(
                channel,
                "brand_changed",
                {
                    "company_id": record.company_id.id,
                    "brand_id": record.id,
                    "updated_at": fields.Datetime.to_string(
                        fields.Datetime.now(),
                    ),
                    "reason": "manual_bump",
                },
            )
        return {
            "type": "ir.actions.client",
            "tag": "display_notification",
            "params": {
                "title": "Brand contract",
                "message": "Push enviado a kiosks. Actualización <2s.",
                "type": "success",
                "sticky": False,
            },
        }

    # ------------------------------------------------------------------
    # Validación
    # ------------------------------------------------------------------
    @api.constrains(
        "color_primary",
        "color_secondary",
        "color_tertiary",
        "color_neutral",
        "color_neutral_variant",
        "color_error",
        "splash_background_color",
    )
    def _check_hex_colors(self):
        for record in self:
            for field_name in (
                "color_primary",
                "color_secondary",
                "color_tertiary",
                "color_neutral",
                "color_neutral_variant",
                "color_error",
                "splash_background_color",
            ):
                value = (getattr(record, field_name) or "").strip()
                if not value:
                    continue
                if not _HEX_RE.match(value):
                    raise ValidationError(
                        _('Color "%s" no es hex sRGB válido (debe ser #RGB, #RRGGBB o #RRGGBBAA). Recibido: %s')
                        % (field_name, value)
                    )

    @api.constrains("touch_target_min_px", "touch_target_primary_px")
    def _check_touch_targets(self):
        for record in self:
            if record.touch_target_min_px < 48:
                raise ValidationError(
                    _("Touch target mínimo no puede ser menor a 48px (M3 spec). Recibido: %d")
                    % record.touch_target_min_px
                )
            if record.touch_target_primary_px < record.touch_target_min_px:
                raise ValidationError(
                    _("Touch target primario (%d) debe ser ≥ mínimo (%d).")
                    % (
                        record.touch_target_primary_px,
                        record.touch_target_min_px,
                    )
                )

    @api.constrains("languages_enabled")
    def _check_languages(self):
        for record in self:
            value = (record.languages_enabled or "").strip()
            if not value:
                raise ValidationError(_("Al menos un idioma habilitado."))
            locales = [code.strip() for code in value.split(",") if code.strip()]
            for code in locales:
                if not re.match(r"^[a-z]{2}-[A-Z]{2}$", code):
                    raise ValidationError(
                        _('Locale "%s" inválido. Formato esperado xx-XX (ej. es-PE, en-US, qu-PE).') % code
                    )

    # ------------------------------------------------------------------
    # API
    # ------------------------------------------------------------------
    @api.model
    def get_for_company(self, company=None):
        """Retorna el brand contract para la compañía dada (o env.company).

        Si no existe registro, retorna recordset vacío. El controller
        decide si servir defaults o crear.
        """
        target = company or self.env.company
        return self.sudo().search(
            [("company_id", "=", target.id), ("active", "=", True)],
            limit=1,
        )

    def to_api_dict(self, base_url=""):
        """Serializa para endpoint público ``GET /kiosk/api/brand``.

        ``base_url`` se prepende a las URLs de assets si se pasa.
        """
        self.ensure_one()
        prefix = (base_url or "").rstrip("/")
        return {
            "bot": {
                "name": self.bot_name,
                "voice_locale": self.bot_voice_locale,
                "personality": self.bot_personality,
            },
            "colors": {
                "primary": self.color_primary,
                "secondary": self.color_secondary,
                "tertiary": self.color_tertiary,
                "neutral": self.color_neutral,
                "neutral_variant": self.color_neutral_variant,
                "error": self.color_error,
            },
            "assets": {
                "logo_url": (
                    f"{prefix}/web/image/rapitech.kiosk.brand/{self.id}/logo_image" if self.logo_image else None
                ),
                "favicon_url": (
                    f"{prefix}/web/image/rapitech.kiosk.brand/{self.id}/favicon_image" if self.favicon_image else None
                ),
                "splash_bg": self.splash_background_color,
            },
            "typography": {
                "family": self.font_display,
            },
            "density": {
                "touch_min_px": self.touch_target_min_px,
                "touch_primary_px": self.touch_target_primary_px,
            },
            "attractor": {
                "dim_night": self.attractor_dim_night,
                "idle_seconds": self.attractor_idle_seconds,
            },
            "ai_visual_intensity": self.ai_visual_intensity,
            "languages": [code.strip() for code in (self.languages_enabled or "").split(",") if code.strip()],
            # Push channel para que el frontend kiosk se suscriba al
            # `bus.bus` longpoll. Recibe `brand_changed` instantáneo
            # tras cambios admin → refetch + repaint <2s.
            "_bus_channel": self.channel_for_company(self.company_id),
            "_company_id": self.company_id.id,
        }

    @api.model
    def default_api_dict(self):
        """Defaults bundleados — retornados cuando no hay registro
        para la compañía."""
        return {
            "bot": {
                "name": "Rumi",
                "voice_locale": "es-PE",
                "personality": "moqui",
            },
            "colors": {
                "primary": "#F2C53A",
                "secondary": "#3D3A35",
                "tertiary": "#8B5CF6",
                "neutral": "#1A1815",
                "neutral_variant": "#FFFBEF",
                "error": "#B3261E",
            },
            "assets": {
                "logo_url": None,
                "favicon_url": None,
                "splash_bg": "#0B1220",
            },
            "typography": {"family": "inter"},
            "density": {
                "touch_min_px": 64,
                "touch_primary_px": 80,
            },
            "attractor": {
                "dim_night": True,
                "idle_seconds": 60,
            },
            "ai_visual_intensity": "high",
            "languages": ["es-PE", "en-US", "qu-PE"],
            "_bus_channel": self.channel_for_company(self.env.company),
            "_company_id": self.env.company.id,
        }
