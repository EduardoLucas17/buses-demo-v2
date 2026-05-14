# -*- coding: utf-8 -*-
"""Catálogo enriquecido para el kiosco y el asistente de voz.

Extiende `rapitech.kiosk.service` con un método `bus_catalog_rich()` que,
además de todo lo que devuelve `bus_catalog()`, anota cada ciudad con
etiquetas temáticas (playa, sierra, frontera…) y devuelve listas curadas
de destinos por tema y una selección de rutas populares. El asistente
de voz lo usa para recomendar viajes cuando el usuario habla en términos
abiertos («playas del norte», «algo barato al sur», «sierra»).

La curación está hardcodeada en este archivo para evitar migraciones y
XML data files — es pequeña, legible, y cualquier dev puede ajustar las
listas al agregar ciudades nuevas. Si una ciudad del catálogo no aparece
aquí, simplemente no se tagea (no rompe nada).
"""

from __future__ import annotations

import logging

from odoo import api, models

_logger = logging.getLogger(__name__)


# ──────────────────────────────────────────────────────────────────────────────
# Curación temática — normalizada (sin tildes, minúsculas, sin puntuación).
# El matcher compara contra el nombre de la ciudad del catálogo también
# normalizado, así «Máncora» matchea con «mancora».
# ──────────────────────────────────────────────────────────────────────────────

THEMED_DESTINATIONS = {
    "playa_norte": [
        "mancora",
        "punta sal",
        "zorritos",
        "tumbes",
        "piura",
        "chiclayo",
        "pimentel",
        "huanchaco",
        "trujillo",
    ],
    "playa_sur": [
        "paracas",
        "pisco",
        "ica",
        "chincha",
        "asia",
        "cañete",
    ],
    "sierra_sur": [
        "arequipa",
        "puno",
        "juliaca",
        "cusco",
        "ayacucho",
        "abancay",
    ],
    "sierra_central": [
        "huancayo",
        "tarma",
        "jauja",
        "huancavelica",
        "cerro de pasco",
    ],
    "selva": [
        "pucallpa",
        "tarapoto",
        "iquitos",
        "tingo maria",
        "oxapampa",
    ],
    "frontera_chile": ["tacna", "arica"],
    "frontera_bolivia": ["desaguadero", "puno", "copacabana"],
    "turistico": [
        "cusco",
        "mancora",
        "paracas",
        "arequipa",
        "ica",
        "trujillo",
        "puno",
        "tacna",
    ],
    "economico": [
        "ica",
        "nazca",
        "chincha",
        "pisco",
        "huacho",
        "barranca",
    ],
}


POPULAR_ROUTES_BY_ORIGIN = {
    # Curado — los pares origen→destino más comunes según la flota Rapitech.
    # Si el origen del tótem no está acá, devolvemos una lista genérica.
    "lima": [
        {"destination": "Tacna", "reason": "frontera con Chile", "hours": 20},
        {"destination": "Arequipa", "reason": "ciudad blanca del sur", "hours": 16},
        {"destination": "Mancora", "reason": "playas del norte", "hours": 18},
        {"destination": "Cusco", "reason": "Machu Picchu", "hours": 22},
        {"destination": "Ica", "reason": "Huacachina y Paracas", "hours": 5},
    ],
    "tacna": [
        {"destination": "Lima", "reason": "capital", "hours": 20},
        {"destination": "Arequipa", "reason": "la ciudad blanca", "hours": 6},
        {"destination": "Arica", "reason": "cruce de frontera a Chile", "hours": 2},
        {"destination": "Puno", "reason": "Titicaca", "hours": 8},
    ],
    "arequipa": [
        {"destination": "Lima", "reason": "capital", "hours": 16},
        {"destination": "Tacna", "reason": "frontera", "hours": 6},
        {"destination": "Puno", "reason": "Titicaca", "hours": 5},
        {"destination": "Cusco", "reason": "Machu Picchu", "hours": 10},
    ],
    "moquegua": [
        {"destination": "Tacna", "reason": "frontera", "hours": 3},
        {"destination": "Arequipa", "reason": "ciudad blanca", "hours": 4},
        {"destination": "Lima", "reason": "capital", "hours": 18},
    ],
}


def _normalize(name: str) -> str:
    import unicodedata

    t = unicodedata.normalize("NFD", (name or "").strip().lower())
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return " ".join(t.replace("-", " ").replace("'", " ").split())


class RapitechKioskServiceRich(models.AbstractModel):
    _inherit = "rapitech.kiosk.service"

    @api.model
    def _kiosk_city_theme_tags(self, city_name: str) -> list[str]:
        """Devuelve los temas (playa_norte, sierra_sur…) que aplican a la ciudad."""
        norm = _normalize(city_name)
        if not norm:
            return []
        tags: list[str] = []
        for theme, members in THEMED_DESTINATIONS.items():
            if norm in members or any(m in norm or norm in m for m in members):
                tags.append(theme)
        return tags

    @api.model
    def _kiosk_popular_routes_for(self, origin_name: str) -> list[dict]:
        """Rutas populares filtradas para el origen del tótem."""
        norm = _normalize(origin_name)
        if not norm:
            return []
        # Buscar match directo primero, luego por substring.
        direct = POPULAR_ROUTES_BY_ORIGIN.get(norm)
        if direct:
            return list(direct)
        for key, routes in POPULAR_ROUTES_BY_ORIGIN.items():
            if key in norm or norm in key:
                return list(routes)
        return []

    @api.model
    def bus_catalog_rich(self) -> dict:
        """Catálogo base + anotaciones temáticas + rutas populares.

        La estructura base (`cities`, `location_zones`, `default_origin`,
        `date_window`, `document_types`, …) se mantiene idéntica a
        `bus_catalog()` — el frontend sigue funcionando sin cambios si
        ignora los campos nuevos.
        """
        base = self.bus_catalog()
        cities = base.get("cities") or []

        # 1) Etiquetar cada ciudad con sus temas.
        city_tags: dict[int, list[str]] = {}
        themes_present: set[str] = set()
        for c in cities:
            name = c.get("name") or ""
            tags = self._kiosk_city_theme_tags(name)
            if tags:
                city_tags[int(c.get("id"))] = tags
                themes_present.update(tags)

        # 2) Para cada tema presente, listar ciudades disponibles en el catálogo
        #    (filtrando los nombres curados contra lo que HOY tiene la BD).
        by_theme: dict[str, list[dict]] = {}
        available_names = {_normalize(c.get("name") or ""): c for c in cities}
        for theme, members in THEMED_DESTINATIONS.items():
            rows: list[dict] = []
            for member in members:
                match = available_names.get(member)
                if match is None:
                    # Match por substring (p. ej. «mancora» vs «Máncora, Piura»).
                    for nm, c in available_names.items():
                        if member in nm or nm in member:
                            match = c
                            break
                if match is not None:
                    rows.append(
                        {
                            "id": match.get("id"),
                            "name": match.get("name"),
                            "code": match.get("code"),
                        }
                    )
            if rows:
                by_theme[theme] = rows

        # 3) Rutas populares anotadas desde el origen por defecto del tótem.
        default_origin = base.get("default_origin") or {}
        origin_label = default_origin.get("city_label") or default_origin.get("name") or ""
        popular = self._kiosk_popular_routes_for(origin_label)
        # Cruzar cada popular con ciudades del catálogo real (id incluido).
        for p in popular:
            norm_dest = _normalize(p.get("destination") or "")
            match = available_names.get(norm_dest)
            if match is None:
                for nm, c in available_names.items():
                    if norm_dest and (norm_dest in nm or nm in norm_dest):
                        match = c
                        break
            if match is not None:
                p["destination_id"] = match.get("id")
                # Reemplazamos con el nombre oficial del catálogo para consistencia.
                p["destination"] = match.get("name")

        # Descartamos populares sin id (no los sirve la BD actual).
        popular_available = [p for p in popular if p.get("destination_id")]

        return {
            **base,
            "city_theme_tags": city_tags,
            "themed_destinations": by_theme,
            "popular_routes": popular_available,
            "available_themes": sorted(themes_present),
            # Versión corta para que el frontend detecte cambios y refresque.
            "rich_version": "1",
        }
