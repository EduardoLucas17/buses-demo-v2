# -*- coding: utf-8 -*-
"""Tema visual del frontend — paleta Material Design 3 configurable.

Permite al admin cambiar la paleta del kiosko/web sin redeploy:
- Light + dark schemes con tokens MD3.
- Tokens semánticos custom (asientos, status).
- Preview HTML en el form.
- Múltiples presets + opción custom.

NO afecta lógica del bot. Solo capa visual del frontend que consume
`get_active_theme()` via JSON-RPC al boot.
"""

from __future__ import annotations

import logging
import re

from odoo import _, api, fields, models
from odoo.exceptions import ValidationError

_logger = logging.getLogger(__name__)

_HEX_RE = re.compile(r"^#[0-9A-Fa-f]{6}$")

# Tokens light scheme (orden importa para UI form).
_LIGHT_TOKENS = [
    ("primary", "#1B5E9C"),
    ("on_primary", "#FFFFFF"),
    ("primary_container", "#D1E4FF"),
    ("on_primary_container", "#001D36"),
    ("secondary", "#535F70"),
    ("on_secondary", "#FFFFFF"),
    ("secondary_container", "#D7E3F7"),
    ("on_secondary_container", "#0E1D2A"),
    ("tertiary", "#B3261E"),
    ("on_tertiary", "#FFFFFF"),
    ("tertiary_container", "#FFDAD6"),
    ("on_tertiary_container", "#410002"),
    ("error", "#BA1A1A"),
    ("on_error", "#FFFFFF"),
    ("error_container", "#FFDAD6"),
    ("on_error_container", "#410002"),
    ("surface", "#FCFCFF"),
    ("on_surface", "#1A1C1E"),
    ("surface_variant", "#E0E3E8"),
    ("on_surface_variant", "#43474B"),
    ("surface_container_lowest", "#FFFFFF"),
    ("surface_container_low", "#F4F3F7"),
    ("surface_container", "#EEEDF1"),
    ("surface_container_high", "#E8E7EB"),
    ("surface_container_highest", "#E2E2E6"),
    ("outline", "#74777C"),
    ("outline_variant", "#C4C7CC"),
]

_SEMANTIC_TOKENS = [
    ("semantic_seat_available", "#D7E3F7"),
    ("semantic_seat_taken", "#C4C7CC"),
    ("semantic_seat_selected", "#1B5E9C"),
    ("semantic_seat_women", "#FFDAD6"),
    ("semantic_status_success", "#2E7D5B"),
    ("semantic_status_warning", "#9A6700"),
]


def _validate_hex(value, field_label):
    if value and not _HEX_RE.match(value):
        raise ValidationError(
            _(
                'El color "%s" debe ser HEX 6 dígitos (ej: #1B5E9C). Recibido: %s',
                field_label,
                value,
            )
        )


class RapitechTheme(models.Model):
    _name = "rapitech.theme"
    _description = "Tema visual del frontend (paleta MD3)"
    _order = "is_default desc, name"

    name = fields.Char(required=True)
    code = fields.Char(
        required=True,
        help="Identificador interno único (ej: md3_blue_trust).",
    )
    description = fields.Text()

    # ----- Light scheme (color_<token>) -----
    color_primary = fields.Char(default="#1B5E9C", required=True)
    color_on_primary = fields.Char(default="#FFFFFF", required=True)
    color_primary_container = fields.Char(default="#D1E4FF")
    color_on_primary_container = fields.Char(default="#001D36")

    color_secondary = fields.Char(default="#535F70")
    color_on_secondary = fields.Char(default="#FFFFFF")
    color_secondary_container = fields.Char(default="#D7E3F7")
    color_on_secondary_container = fields.Char(default="#0E1D2A")

    color_tertiary = fields.Char(default="#B3261E")
    color_on_tertiary = fields.Char(default="#FFFFFF")
    color_tertiary_container = fields.Char(default="#FFDAD6")
    color_on_tertiary_container = fields.Char(default="#410002")

    color_error = fields.Char(default="#BA1A1A", required=True)
    color_on_error = fields.Char(default="#FFFFFF", required=True)
    color_error_container = fields.Char(default="#FFDAD6")
    color_on_error_container = fields.Char(default="#410002")

    color_surface = fields.Char(default="#FCFCFF", required=True)
    color_on_surface = fields.Char(default="#1A1C1E", required=True)
    color_surface_variant = fields.Char(default="#E0E3E8")
    color_on_surface_variant = fields.Char(default="#43474B")
    color_surface_container_lowest = fields.Char(default="#FFFFFF")
    color_surface_container_low = fields.Char(default="#F4F3F7")
    color_surface_container = fields.Char(default="#EEEDF1")
    color_surface_container_high = fields.Char(default="#E8E7EB")
    color_surface_container_highest = fields.Char(default="#E2E2E6")
    color_outline = fields.Char(default="#74777C")
    color_outline_variant = fields.Char(default="#C4C7CC")

    # ----- Dark scheme (color_<token>_dark) -----
    color_primary_dark = fields.Char(default="#9CCAFF")
    color_on_primary_dark = fields.Char(default="#003258")
    color_primary_container_dark = fields.Char(default="#00497D")
    color_on_primary_container_dark = fields.Char(default="#D1E4FF")
    color_surface_dark = fields.Char(default="#111418")
    color_on_surface_dark = fields.Char(default="#E3E2E6")
    color_surface_container_dark = fields.Char(default="#1E2023")
    color_surface_container_high_dark = fields.Char(default="#282A2D")
    color_outline_dark = fields.Char(default="#8E9296")

    # ----- Tokens semánticos custom -----
    semantic_seat_available = fields.Char(default="#D7E3F7")
    semantic_seat_taken = fields.Char(default="#C4C7CC")
    semantic_seat_selected = fields.Char(default="#1B5E9C")
    semantic_seat_women = fields.Char(default="#FFDAD6")
    semantic_status_success = fields.Char(default="#2E7D5B")
    semantic_status_warning = fields.Char(default="#9A6700")

    # ----- Meta -----
    is_default = fields.Boolean()
    company_id = fields.Many2one(
        "res.company",
        required=True,
        default=lambda self: self.env.company,
    )
    active = fields.Boolean(default=True)

    # ----- Preview HTML computado -----
    preview_html = fields.Html(
        compute="_compute_preview_html",
        sanitize=False,
        string="Vista previa",
    )

    @api.constrains(
        "color_primary",
        "color_on_primary",
        "color_secondary",
        "color_tertiary",
        "color_error",
        "color_surface",
        "color_on_surface",
        "semantic_seat_selected",
    )
    def _check_hex_format(self):
        """Valida HEX en los campos críticos."""
        for rec in self:
            for fname in (
                "color_primary",
                "color_on_primary",
                "color_secondary",
                "color_tertiary",
                "color_error",
                "color_surface",
                "color_on_surface",
                "semantic_seat_selected",
            ):
                _validate_hex(getattr(rec, fname), fname)

    @api.constrains("is_default", "company_id", "active")
    def _check_one_default(self):
        for rec in self:
            if rec.is_default and rec.active:
                conflict = self.search(
                    [
                        ("id", "!=", rec.id),
                        ("company_id", "=", rec.company_id.id),
                        ("is_default", "=", True),
                        ("active", "=", True),
                    ],
                    limit=1,
                )
                if conflict:
                    raise ValidationError(
                        _(
                            "Solo un tema puede estar marcado como default "
                            'por compañía. Actualmente "%s" ya es default.',
                            conflict.name,
                        )
                    )

    @api.depends(
        "color_primary",
        "color_on_primary",
        "color_tertiary",
        "color_on_tertiary",
        "color_error",
        "color_on_error",
        "color_surface",
        "color_on_surface",
        "color_surface_container",
        "color_outline_variant",
        "color_on_surface_variant",
        "semantic_seat_available",
        "semantic_seat_taken",
        "semantic_seat_selected",
        "semantic_seat_women",
        "semantic_status_success",
    )
    def _compute_preview_html(self):
        for rec in self:
            rec.preview_html = rec._render_preview_html()

    def _render_preview_html(self):
        """HTML inline mostrando un mockup del kiosko con la paleta."""
        self.ensure_one()
        return (
            '<div style="background:%s;padding:16px;border-radius:12px;'
            "font-family:system-ui,sans-serif;max-width:480px;"
            'border:1px solid %s;">'
            # App bar
            '<div style="background:%s;color:%s;padding:12px 16px;'
            'border-radius:8px;font-weight:600;">🚌 Rapitech Bus</div>'
            # Card viaje
            '<div style="background:%s;color:%s;padding:14px;'
            'margin-top:12px;border-radius:8px;border:1px solid %s;">'
            '<div style="font-weight:600;">Lima → Tacna</div>'
            '<div style="color:%s;font-size:13px;">21:00 · S/135</div>'
            '<button style="background:%s;color:%s;border:none;'
            "padding:8px 18px;border-radius:20px;margin-top:10px;"
            'font-weight:500;cursor:pointer;">Reservar</button>'
            "</div>"
            # Asientos
            '<div style="margin-top:14px;font-size:13px;color:%s;">Asientos:</div>'
            '<div style="display:flex;gap:6px;margin-top:6px;">'
            '<span style="width:32px;height:32px;background:%s;'
            'border-radius:4px;display:inline-block;" title="libre"></span>'
            '<span style="width:32px;height:32px;background:%s;'
            'border-radius:4px;display:inline-block;" title="seleccionado"></span>'
            '<span style="width:32px;height:32px;background:%s;'
            'border-radius:4px;display:inline-block;opacity:.6;" title="ocupado"></span>'
            '<span style="width:32px;height:32px;background:%s;'
            'border-radius:4px;display:inline-block;" title="mujeres"></span>'
            "</div>"
            # Status badges
            '<div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap;">'
            '<span style="background:%s;color:#fff;padding:4px 10px;'
            'border-radius:12px;font-size:12px;">✓ Aprobado</span>'
            '<span style="background:%s;color:%s;padding:4px 10px;'
            'border-radius:12px;font-size:12px;">⚡ Promo</span>'
            '<span style="background:%s;color:%s;padding:4px 10px;'
            'border-radius:12px;font-size:12px;">⚠ Error</span>'
            "</div>"
            "</div>"
        ) % (
            self.color_surface or "#FCFCFF",
            self.color_outline_variant or "#C4C7CC",
            self.color_primary or "#1B5E9C",
            self.color_on_primary or "#FFFFFF",
            self.color_surface_container or "#EEEDF1",
            self.color_on_surface or "#1A1C1E",
            self.color_outline_variant or "#C4C7CC",
            self.color_on_surface_variant or "#43474B",
            self.color_primary or "#1B5E9C",
            self.color_on_primary or "#FFFFFF",
            self.color_on_surface_variant or "#43474B",
            self.semantic_seat_available or "#D7E3F7",
            self.semantic_seat_selected or "#1B5E9C",
            self.semantic_seat_taken or "#C4C7CC",
            self.semantic_seat_women or "#FFDAD6",
            self.semantic_status_success or "#2E7D5B",
            self.color_tertiary or "#B3261E",
            self.color_on_tertiary or "#FFFFFF",
            self.color_error or "#BA1A1A",
            self.color_on_error or "#FFFFFF",
        )

    def _to_frontend_dict(self):
        """Serializa a estructura {light, dark, semantic} para frontend."""
        self.ensure_one()
        light = {}
        dark = {}
        semantic = {}
        for fname, _default in _LIGHT_TOKENS:
            light[fname.replace("_", "-")] = getattr(
                self,
                f"color_{fname}",
                _default,
            )
        # Dark fields que existen como columnas dedicadas.
        dark_pairs = [
            ("primary", "color_primary_dark"),
            ("on-primary", "color_on_primary_dark"),
            ("primary-container", "color_primary_container_dark"),
            ("on-primary-container", "color_on_primary_container_dark"),
            ("surface", "color_surface_dark"),
            ("on-surface", "color_on_surface_dark"),
            ("surface-container", "color_surface_container_dark"),
            ("surface-container-high", "color_surface_container_high_dark"),
            ("outline", "color_outline_dark"),
        ]
        for token_name, fname in dark_pairs:
            dark[token_name] = getattr(self, fname, None) or light.get(token_name)
        # Resto de dark hereda de light (fallback).
        for k, v in light.items():
            dark.setdefault(k, v)
        for fname, _default in _SEMANTIC_TOKENS:
            semantic[fname.replace("semantic_", "").replace("_", "-")] = getattr(self, fname, _default)
        return {
            "name": self.name,
            "code": self.code,
            "light": light,
            "dark": dark,
            "semantic": semantic,
        }

    @api.model
    def get_active_theme(self, company_id=None):
        """Endpoint frontend. Devuelve dict del tema default activo."""
        company = self.env.company
        if company_id:
            try:
                company = self.env["res.company"].browse(int(company_id)).exists() or company
            except Exception:  # nosec B110 — int() puede fallar si company_id viene malformado, fallback al default OK
                pass
        theme = self.search(
            [
                ("company_id", "=", company.id),
                ("is_default", "=", True),
                ("active", "=", True),
            ],
            limit=1,
        )
        if theme:
            return theme._to_frontend_dict()
        # Fallback: cualquier theme activo o defaults hardcoded.
        any_theme = self.search(
            [
                ("company_id", "=", company.id),
                ("active", "=", True),
            ],
            limit=1,
        )
        if any_theme:
            return any_theme._to_frontend_dict()
        return self._fallback_theme_dict()

    @api.model
    def _fallback_theme_dict(self):
        """Tema fallback hardcoded (Rapitech Cream Patito)."""
        light = {k.replace("_", "-"): v for k, v in _LIGHT_TOKENS}
        light.update(
            {
                "primary": "#F2C53A",
                "on-primary": "#1A1815",
                "tertiary": "#FF9E1B",
                "surface": "#FFFBEF",
                "error": "#DC2626",
            }
        )
        return {
            "name": "Fallback",
            "code": "fallback",
            "light": light,
            "dark": light,
            "semantic": {k.replace("semantic_", "").replace("_", "-"): v for k, v in _SEMANTIC_TOKENS},
        }

    def action_apply_preset_blue_trust(self):
        """Aplica preset MD3 Azul Confianza a este record."""
        self.ensure_one()
        self.write(self._preset_md3_blue_trust())

    def action_apply_preset_red_andean(self):
        self.ensure_one()
        self.write(self._preset_md3_red_andean())

    def action_apply_preset_green_route(self):
        self.ensure_one()
        self.write(self._preset_md3_green_route())

    def action_apply_preset_cream_patito(self):
        self.ensure_one()
        self.write(self._preset_cream_patito())

    @staticmethod
    def _preset_md3_blue_trust():
        return {
            "color_primary": "#1B5E9C",
            "color_on_primary": "#FFFFFF",
            "color_primary_container": "#D1E4FF",
            "color_on_primary_container": "#001D36",
            "color_secondary": "#535F70",
            "color_on_secondary": "#FFFFFF",
            "color_secondary_container": "#D7E3F7",
            "color_on_secondary_container": "#0E1D2A",
            "color_tertiary": "#B3261E",
            "color_on_tertiary": "#FFFFFF",
            "color_tertiary_container": "#FFDAD6",
            "color_on_tertiary_container": "#410002",
            "color_error": "#BA1A1A",
            "color_on_error": "#FFFFFF",
            "color_surface": "#FCFCFF",
            "color_on_surface": "#1A1C1E",
            "color_surface_variant": "#E0E3E8",
            "color_on_surface_variant": "#43474B",
            "color_surface_container": "#EEEDF1",
            "color_outline": "#74777C",
            "color_outline_variant": "#C4C7CC",
            "semantic_seat_available": "#D7E3F7",
            "semantic_seat_taken": "#C4C7CC",
            "semantic_seat_selected": "#1B5E9C",
            "semantic_seat_women": "#FFDAD6",
            "semantic_status_success": "#2E7D5B",
            "semantic_status_warning": "#9A6700",
        }

    @staticmethod
    def _preset_md3_red_andean():
        return {
            "color_primary": "#B3261E",
            "color_on_primary": "#FFFFFF",
            "color_primary_container": "#FFDAD6",
            "color_on_primary_container": "#410002",
            "color_tertiary": "#1B5E9C",
            "color_on_tertiary": "#FFFFFF",
            "color_tertiary_container": "#D1E4FF",
            "color_on_tertiary_container": "#001D36",
            "color_surface": "#FFFBFF",
            "color_on_surface": "#201A1A",
            "semantic_seat_selected": "#B3261E",
            "semantic_seat_women": "#FFDAD6",
        }

    @staticmethod
    def _preset_md3_green_route():
        return {
            "color_primary": "#2E7D5B",
            "color_on_primary": "#FFFFFF",
            "color_primary_container": "#A8F0C6",
            "color_on_primary_container": "#00210F",
            "color_tertiary": "#B3261E",
            "color_on_tertiary": "#FFFFFF",
            "color_surface": "#FBFDF8",
            "color_on_surface": "#191C1A",
            "semantic_seat_selected": "#2E7D5B",
            "semantic_status_success": "#2E7D5B",
        }

    @staticmethod
    def _preset_cream_patito():
        """Paleta original del frontend Rapitech (default actual)."""
        return {
            "color_primary": "#F2C53A",
            "color_on_primary": "#1A1815",
            "color_primary_container": "#FFF1B8",
            "color_on_primary_container": "#251A00",
            "color_secondary": "#1A1815",
            "color_on_secondary": "#FFFBEF",
            "color_secondary_container": "#3D3933",
            "color_on_secondary_container": "#FFFBEF",
            "color_tertiary": "#FF9E1B",
            "color_on_tertiary": "#FFFFFF",
            "color_tertiary_container": "#FFDDB3",
            "color_on_tertiary_container": "#2B1700",
            "color_error": "#DC2626",
            "color_on_error": "#FFFFFF",
            "color_surface": "#FFFBEF",
            "color_on_surface": "#1A1815",
            "color_surface_variant": "#F4EDDC",
            "color_on_surface_variant": "#4D4639",
            "color_surface_container_lowest": "#FFFFFF",
            "color_surface_container_low": "#FFF7E0",
            "color_surface_container": "#FCF3D5",
            "color_surface_container_high": "#F5ECCA",
            "color_surface_container_highest": "#EEE5BF",
            "color_outline": "#7F7768",
            "color_outline_variant": "#D0C7B4",
            "semantic_seat_available": "#FFF1B8",
            "semantic_seat_taken": "#D0C7B4",
            "semantic_seat_selected": "#F2C53A",
            "semantic_seat_women": "#FFDDB3",
            "semantic_status_success": "#15803D",
            "semantic_status_warning": "#D97706",
        }
