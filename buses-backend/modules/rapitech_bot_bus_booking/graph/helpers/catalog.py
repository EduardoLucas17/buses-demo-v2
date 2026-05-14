# -*- coding: utf-8 -*-
"""
Helpers de catálogo bus.

- ``list_cities(env)``: catálogo canónico de ciudades (``bus.point``).
- ``resolve_city_canonical(env, fragment)``: fuzzy match → ciudad +
  terminal canónico.
- ``terminals_of_city(env, city_name)``: terminales (``bus.droping
  point``) de una ciudad.
- ``resolve_terminal_canonical(env, fragment, scope_city)``: fuzzy
  match terminal restringido a la ciudad.
- ``list_destinations_from(env, origin_city)``: destinos alcanzables
  desde un origen vía ``bus.route``.
- ``recommend_destinations(env, query_text, origin_city=None)``:
  recomendación por categoría (``RecommendationCategory`` schema)
  intersectada con catálogo real.

Defensive: si los modelos del catálogo no están instalados (tests
sin DB completa), retornan listas vacías o ``None`` sin lanzar.

NOTA: estos helpers reusan ``rapitech_context_kiosk`` (tools del
dominio bus). En F-ARCH.6 (futuro), esas tools se moverán a este
módulo y el import directo desaparecerá.
"""

from __future__ import annotations

import logging

_logger = logging.getLogger(__name__)


def list_cities(env) -> list[str]:
    """Catálogo de ciudades canónicas (``bus.point``) para hint NLU.

    Returns:
        Lista de nombres ordenada o ``[]`` si el modelo no está.
    """
    if not env:
        return []
    try:
        Point = env["bus.point"].sudo()
    except KeyError:
        return []
    try:
        return [p.name for p in Point.search([]) if p.name]
    except Exception as error:
        _logger.warning("list_cities: %s", error)
        return []


def resolve_city_canonical(env, fragment: str):
    """Resuelve un fragment a ciudad/terminal canónico.

    Args:
        env: Odoo Environment.
        fragment: texto a resolver (ej: "lima", "plaza norte").

    Returns:
        ``dict {city, terminal, has_multiple_terminals}`` o ``None``.
    """
    if not env or not fragment:
        return None
    try:
        from odoo.addons.rapitech_bot_bus_booking.models.rapitech_kiosk_tools import (
            _resolve_drop_ids,
            _terminal_parent_city,
        )
    except Exception:
        return None
    drop_ids, _sugg, kind, terms = _resolve_drop_ids(env, fragment)
    if not drop_ids:
        return None
    if kind == "city":
        if terms:
            parent = _terminal_parent_city(env, terms[0]["id"])
            return {
                "city": parent,
                "terminal": None,
                "has_multiple_terminals": len(terms) > 1,
            }
    elif kind == "terminal":
        canonical_terminal = terms[0]["name"] if terms else fragment
        parent = _terminal_parent_city(env, terms[0]["id"]) if terms else None
        return {
            "city": parent,
            "terminal": canonical_terminal,
            "has_multiple_terminals": False,
        }
    return None


def terminals_of_city(env, city_name):
    """Lista canónica de terminales de una ciudad ``bus.point``.

    Returns:
        Lista de nombres de terminales o ``[]``.
    """
    if not env or not city_name:
        return []
    try:
        Point = env["bus.point"].sudo()
        Dispatch = env["rapitech.whatsapp.dispatch"]
    except KeyError:
        return []
    try:
        cities = [{"id": p.id, "name": p.name} for p in Point.search([])]
        pid = Dispatch._kiosk_match_city(city_name, cities)
        if not pid:
            return []
        point = Point.browse(pid)
        return [t.name for t in point.dropping_point if t.name]
    except Exception as error:
        _logger.warning("terminals_of_city: %s", error)
        return []


def resolve_terminal_canonical(env, fragment, scope_city):
    """Resuelve un hint de terminal a su nombre canónico, restringido
    al scope de la ciudad.

    Returns:
        Nombre canónico o ``None``.
    """
    if not env or not fragment or not scope_city:
        return None
    try:
        from odoo.addons.rapitech_bot_bus_booking.models.rapitech_kiosk_tools import (
            _resolve_drop_ids,
        )
    except Exception:
        return None
    try:
        _drops, _sg, kind, terms = _resolve_drop_ids(
            env,
            fragment,
            scope_city_name=scope_city,
        )
    except Exception as error:
        _logger.warning("resolve_terminal_canonical: %s", error)
        return None
    if kind == "terminal" and terms:
        return terms[0]["name"]
    return None


def list_destinations_from(env, origin_city):
    """Ciudades destino disponibles desde ``origin_city``.

    Estrategia:

    1. Buscar viajes en ``bus.route`` con origen=origin_city y
       agrupar por destino → set único.
    2. Si no hay route_id o no existe modelo → fallback al catálogo
       general (menos el propio origen).

    NO infiere ni regex — usa SOLO datos del sistema.

    Returns:
        Lista de nombres de destinos.
    """
    if not env or not origin_city:
        return []
    try:
        Route = env["bus.route"].sudo()
        Point = env["bus.point"].sudo()
        origin_pt = Point.search(
            [("name", "=ilike", origin_city)],
            limit=1,
        )
        if origin_pt:
            routes = Route.search([("source_id", "=", origin_pt.id)])
            if routes:
                dests = sorted({r.destination_id.name for r in routes if r.destination_id and r.destination_id.name})
                if dests:
                    return dests
    except Exception as error:
        _logger.warning("list_destinations_from(rutas): %s", error)
    # Fallback: catálogo menos el origen.
    cities = list_cities(env)
    return [c for c in cities if c.lower() != origin_city.lower()]


def recommend_destinations(env, query_text, origin_city=None):
    """Mapea query de categoría a destinos del catálogo real.

    1. NLU clasifica ``query_text`` → tags
       (``RecommendationCategory``).
    2. Une las ciudades de cada tag (``_DESTINATION_TAGS``).
    3. Intersecta con catálogo real — solo retornamos ciudades que
       VENDEMOS.
    4. Si ``origin_city`` dado, filtra por destinos alcanzables.
    5. Si vacío → ``None``.

    Returns:
        Lista ordenada de destinos o ``None``.
    """
    if not env or not query_text:
        return None
    from odoo.addons.rapitech_bot_engine.graph.nlu import extract

    from ..schemas import _DESTINATION_TAGS, RecommendationCategory

    parsed = extract(env, query_text, RecommendationCategory)
    if not parsed or not parsed.tags:
        return None
    candidate_cities = set()
    for tag in parsed.tags:
        for city in _DESTINATION_TAGS.get(tag, []):
            candidate_cities.add(city)
    catalog = {c.lower() for c in list_cities(env)}
    available = [c for c in candidate_cities if c.lower() in catalog]
    if origin_city:
        reachable = {d.lower() for d in list_destinations_from(env, origin_city)}
        available = [c for c in available if c.lower() in reachable]
    return sorted(available) or None
