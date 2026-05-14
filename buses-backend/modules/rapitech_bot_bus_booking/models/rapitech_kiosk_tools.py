# -*- coding: utf-8 -*-
"""Handlers de function calling bus-específicos.

Cada función envuelve un método existente de `rapitech.kiosk.service`
y devuelve un dict serializable que se manda de vuelta al LLM como
`tool_result`. La forma del retorno es **siempre** un dict — el LLM
razona sobre la respuesta como datos estructurados, no como texto.

Convenciones:
* Errores de negocio (parámetros inválidos, viaje no encontrado) se
  devuelven como `{'error': '<mensaje>'}` para que el LLM reaccione
  pidiendo aclaración. Excepciones imprevistas las captura el
  `rapitech.ai.tool.registry.dispatch` y devuelve `{ok: False, error}`.
* Listas se truncan a tamaños razonables (top 5 viajes, asientos
  como compact strings) para no inflar el contexto del LLM.
* IDs (route_id, hold_id, trip_id) se devuelven como int. El LLM los
  pasa de vuelta tal cual en tools subsiguientes.

`KIOSK_TOOLS` es la lista declarativa que el dispatcher recorre para
registrar todo en una llamada. Para sumar una nueva tool: agregá un
dict con `{name, schema, handler, description, consumer}` y listo.
"""

from __future__ import annotations

import logging

from odoo.exceptions import UserError, ValidationError

_logger = logging.getLogger(__name__)


_CONSUMER_BUSES = "whatsapp_buses"


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _kiosk(env):
    """Atajo: servicio con sudo + compañía actual.

    El registry no fuerza permisos; cada tool decide. Usamos sudo
    porque el contacto de WhatsApp es público (no tiene usuario Odoo
    detrás), pero los handlers nunca devuelven datos sensibles que no
    pasen ya por los filtros del propio `rapitech.kiosk.service`.
    """
    return env["rapitech.kiosk.service"].sudo()


def _trim_iso_date(value):
    if not value:
        return None
    if isinstance(value, str):
        return value[:10]
    return str(value)[:10]


def _normalize_for_match(text):
    """Lowercase + strip + drop common prefixes para fuzzy/substring."""
    if not text:
        return ""
    out = str(text).lower().strip()
    # Quitar prefijos genéricos que ensucian similarity.
    for prefix in ("terminal terrestre ", "terminal internacional ", "terminal nacional ", "terminal "):
        if out.startswith(prefix):
            out = out[len(prefix) :]
            break
    return out


def _fuzzy_match_terminal(fragment, terminals):
    """Matchea `fragment` contra `terminals` (list[dict] con id+name).

    Estrategia (en orden, primero gana):
      1. Substring: fragment normalizado está contenido en el name
         normalizado de algún terminal (capta "collasuyo" vs
         "Terminal Internacional Collasuyo").
      2. difflib token-based: split por palabras, comparar mejor token
         del fragment vs mejor token del name.
      3. difflib full-string fallback con cutoff bajo.

    Returns: (matched_id, suggestions_names) — solo uno de los dos llena.
    """
    import difflib

    if not fragment or not terminals:
        return (None, [])
    frag_norm = _normalize_for_match(fragment)
    if not frag_norm:
        return (None, [])

    # 1) Substring contra nombre normalizado.
    for t in terminals:
        name_norm = _normalize_for_match(t.get("name"))
        if name_norm and (frag_norm in name_norm or name_norm in frag_norm):
            return (t["id"], [])

    # 2) Difflib fuzzy con cutoff razonable.
    name_index = {(_normalize_for_match(t.get("name"))): t for t in terminals if t.get("name")}
    candidates_norm = list(name_index.keys())
    matches = difflib.get_close_matches(frag_norm, candidates_norm, n=1, cutoff=0.6)
    if matches:
        return (name_index[matches[0]]["id"], [])

    # 3) Sugerencias para repregunta (cutoff más permisivo).
    sugg_matches = difflib.get_close_matches(frag_norm, candidates_norm, n=4, cutoff=0.4)
    suggestions = [name_index[m]["name"] for m in sugg_matches]
    return (None, suggestions)


def _terminal_parent_city(env, droping_id):
    """Dado un id de `bus.droping.point`, devuelve el nombre de su
    `bus.point` (ciudad) padre. Si no se encuentra, devuelve None.

    Necesario para reparar errores del LLM que pasa un terminal como
    `origin_city`/`destination_city` (ej. `destination_city='Terminal
    Terrestre Chiclayo'` en vez de `'Chiclayo'`).
    """
    if not droping_id:
        return None
    Point = env["bus.point"].sudo()
    point = Point.search([("dropping_point", "in", [int(droping_id)])], limit=1)
    return point.name if point else None


def _resolve_drop_ids(env, city_name, scope_city_name=None):
    """Mapea nombre de ciudad/terminal a `(drop_ids, suggestions, kind, terminals)`.

    Args:
        city_name: lo que el cliente escribió (ciudad o terminal).
        scope_city_name: opcional. Si está, restringe la búsqueda de
            terminales a los de esa ciudad — útil cuando ya sabemos que
            el cliente viaja a Tacna y solo nos falta saber el terminal
            específico (no queremos sugerirle terminales de otras
            ciudades).

    Estrategia:
      0. Si hay scope_city, intentamos primero matchear el fragment
         contra los terminales DE ESA CIUDAD (substring + fuzzy
         token-based). Esto evita "coyasuyo" → ofrecer terminales de
         Chiclayo.
      1. Match contra `bus.point.name` (ciudad agrupada).
      2. Match contra `bus.droping.point.name` global (terminal exacto).
      3. Fuzzy global como fallback final.
    """
    if not city_name:
        return ([], [], None, [])
    fragment = (city_name or "").strip()
    if not fragment:
        return ([], [], None, [])

    Dispatch = env["rapitech.whatsapp.dispatch"]
    Point = env["bus.point"].sudo()
    Droping = env["bus.droping.point"].sudo()
    points = Point.search([])
    cities_for_match = [{"id": p.id, "name": p.name} for p in points]

    # 0) Si tenemos scope_city, restringimos primero a sus terminales.
    if scope_city_name:
        scope_id = Dispatch._kiosk_match_city(scope_city_name, cities_for_match)
        if scope_id:
            scope_point = Point.browse(scope_id)
            scope_terms = [{"id": t.id, "name": t.name} for t in scope_point.dropping_point]
            matched_id, sugg = _fuzzy_match_terminal(fragment, scope_terms)
            if matched_id:
                rec = Droping.browse(matched_id)
                name = rec.name if rec.exists() else fragment
                return ([matched_id], [], "terminal", [{"id": matched_id, "name": name}])
            # Si no matcheamos pero sí hay terminales de la ciudad,
            # sugerimos SOLO de esa ciudad para no confundir.
            if sugg:
                return ([], sugg, None, [])
            # Sin sugerencias dentro de la ciudad, devolvemos los
            # terminales completos de la ciudad como propuesta — el LLM
            # repregunta al cliente cuál de la ciudad quiere.
            if scope_terms:
                return (
                    [],
                    [t["name"] for t in scope_terms],
                    None,
                    [],
                )

    # 1) Si el fragment parece un nombre de TERMINAL (empieza con
    # "Terminal " o tiene una palabra clave de terminal conocida),
    # priorizamos match contra bus.droping.point para evitar el falso
    # positivo de "Terminal Terrestre Chiclayo" matcheando ciudad
    # Chiclayo por substring.
    try:
        catalog = _kiosk(env).bus_catalog() or {}
    except Exception:
        catalog = {}
    droping_cities = catalog.get("cities") or []
    looks_like_terminal = fragment.lower().startswith("terminal ") or fragment.lower().startswith("terrapuerto ")
    if looks_like_terminal:
        direct = Dispatch._kiosk_match_city(fragment, droping_cities)
        if direct:
            rec = Droping.browse(direct)
            name = rec.name if rec.exists() else fragment
            return ([direct], [], "terminal", [{"id": direct, "name": name}])

    # 2) Match contra bus.point (ciudad agrupada).
    matched_point_id = Dispatch._kiosk_match_city(fragment, cities_for_match)
    if matched_point_id:
        point = Point.browse(matched_point_id)
        terminals_recs = point.dropping_point
        drop_ids = terminals_recs.ids
        if drop_ids:
            terminals = [{"id": t.id, "name": t.name} for t in terminals_recs]
            return (drop_ids, [], "city", terminals)

    # 3) Match contra droping_point (terminal) — fallback general.
    direct = Dispatch._kiosk_match_city(fragment, droping_cities)
    if direct:
        rec = Droping.browse(direct)
        name = rec.name if rec.exists() else fragment
        return ([direct], [], "terminal", [{"id": direct, "name": name}])

    # 4) Fuzzy global como fallback. Substring primero, luego difflib.
    all_terminals = [{"id": d.get("id"), "name": d.get("name") or ""} for d in droping_cities]
    matched_id, sugg = _fuzzy_match_terminal(fragment, all_terminals)
    if matched_id:
        rec = Droping.browse(matched_id)
        name = rec.name if rec.exists() else fragment
        return ([matched_id], [], "terminal", [{"id": matched_id, "name": name}])

    # Sin match: sugerencias mezcladas (ciudades + terminales).
    import difflib

    pool = [p.name for p in points] + [t["name"] for t in all_terminals if t["name"]]
    suggestions = difflib.get_close_matches(fragment, pool, n=4, cutoff=0.5)
    if not suggestions and sugg:
        suggestions = sugg
    return ([], suggestions, None, [])


# ---------------------------------------------------------------------------
# Tools
# ---------------------------------------------------------------------------


def tool_search_trips(
    env,
    origin_city=None,
    destination_city=None,
    journey_date=None,
    origin_terminal=None,
    destination_terminal=None,
    **_,
):
    """Busca viajes disponibles para origen/destino/fecha.

    El cliente puede dar el nombre de la ciudad ("Lima") o el de un
    terminal específico ("Plaza Norte"). Para ciudades, expandimos a
    todos los droping_points asociados (bus.point) y agregamos
    resultados, deduplicando por trip_id.

    FASE 1 — disambiguación de terminal:
      Si el cliente dio solo ciudad y esa ciudad tiene >1 terminal,
      devolvemos `needs_terminal_choice` con la lista de opciones para
      que el LLM le pregunte cuál terminal prefiere antes de buscar.
      Si pasa `origin_terminal`/`destination_terminal` (override del
      LLM tras la repregunta), usamos esos en lugar de la ciudad.
    """
    if not (origin_city and destination_city and journey_date):
        return {"error": "origin_city, destination_city y journey_date son obligatorios."}

    # Si el LLM ya repreguntó y tiene el terminal específico, lo usamos como
    # nombre principal a resolver. Pasamos la ciudad como `scope_city_name`
    # para que el resolver SOLO considere terminales de esa ciudad (evita
    # sugerir terminales de Chiclayo cuando el cliente viaja a Tacna).
    if origin_terminal:
        origin_query = origin_terminal
        origin_scope = origin_city
    else:
        origin_query = origin_city
        origin_scope = None
    if destination_terminal:
        dest_query = destination_terminal
        dest_scope = destination_city
    else:
        dest_query = destination_city
        dest_scope = None

    origin_ids, origin_suggestions, origin_kind, origin_terminals = _resolve_drop_ids(
        env,
        origin_query,
        scope_city_name=origin_scope,
    )
    if not origin_ids:
        return {
            "error": f"No reconozco la ciudad/terminal de origen «{origin_query}».",
            "suggestions": origin_suggestions,
            "field": "origin_city",
            "hint": (
                "Ofrécele al cliente las alternativas en `suggestions` y pedile que "
                'elija una. NO digas "no lo tomo"; siempre dale opciones. Si '
                "el cliente ya te dijo la ciudad, las sugerencias YA son solo "
                "de esa ciudad — no le ofrezcas terminales de otras ciudades."
            ),
        }
    dest_ids, dest_suggestions, dest_kind, dest_terminals = _resolve_drop_ids(
        env,
        dest_query,
        scope_city_name=dest_scope,
    )
    if not dest_ids:
        return {
            "error": f"No reconozco la ciudad/terminal de destino «{dest_query}».",
            "suggestions": dest_suggestions,
            "field": "destination_city",
            "hint": (
                "Ofrécele al cliente las alternativas en `suggestions` y pedile que "
                'elija una. NO digas "no lo tomo"; siempre dale opciones. Si '
                "el cliente ya te dijo la ciudad, las sugerencias YA son solo "
                "de esa ciudad — no le ofrezcas terminales de otras ciudades."
            ),
        }

    # NORMALIZACIÓN CRÍTICA — siempre corre, nunca confiamos en lo que el
    # LLM/cliente pasó como string. Solo persistimos NOMBRES CANÓNICOS
    # de la BD. Razones:
    #   * LLM a veces pasa "Terminal Terrestre Chiclayo" como city.
    #   * LLM a veces abrevia "Epsel" en vez de "Terminal Epsel Chiclayo".
    #   * Cliente puede typear con tildes/mayúsculas/typos.
    # Al final esta sección, origin_city/destination_city son nombres
    # exactos de bus.point, y origin_terminal/destination_terminal son
    # nombres exactos de bus.droping.point (o vacío si solo dieron ciudad).

    # Origen.
    if origin_kind == "terminal" and origin_terminals:
        # Resolvió como terminal: usamos el nombre canónico del DB.
        canonical_terminal = origin_terminals[0]["name"]
        canonical_id = origin_terminals[0]["id"]
        origin_terminal = canonical_terminal
        # Si origin_city pasado por el LLM no era una ciudad real,
        # derivamos del padre.
        parent = _terminal_parent_city(env, canonical_id)
        if parent:
            origin_city = parent
    elif origin_kind == "city":
        # Resolvió como ciudad: usamos el nombre canónico de bus.point.
        # El terminal pasado por LLM (si vino) lo re-validamos contra
        # los terminales de esta ciudad para usar el nombre canónico.
        # origin_terminals contiene los terminales de la ciudad cuando
        # kind=='city'. Tomamos el padre del primero para canonical city.
        if origin_terminals:
            parent = _terminal_parent_city(env, origin_terminals[0]["id"])
            if parent:
                origin_city = parent
        if origin_terminal:
            # Re-resolver el terminal pasado dentro de la ciudad — saca
            # nombre canónico (ej. "Epsel" → "Terminal Epsel Chiclayo").
            sub_ids, _sg, sub_kind, sub_terms = _resolve_drop_ids(
                env,
                origin_terminal,
                scope_city_name=origin_city,
            )
            if sub_kind == "terminal" and sub_terms:
                origin_terminal = sub_terms[0]["name"]

    # Destino — misma lógica.
    if dest_kind == "terminal" and dest_terminals:
        canonical_terminal = dest_terminals[0]["name"]
        canonical_id = dest_terminals[0]["id"]
        destination_terminal = canonical_terminal
        parent = _terminal_parent_city(env, canonical_id)
        if parent:
            destination_city = parent
    elif dest_kind == "city":
        if dest_terminals:
            parent = _terminal_parent_city(env, dest_terminals[0]["id"])
            if parent:
                destination_city = parent
        if destination_terminal:
            sub_ids, _sg, sub_kind, sub_terms = _resolve_drop_ids(
                env,
                destination_terminal,
                scope_city_name=destination_city,
            )
            if sub_kind == "terminal" and sub_terms:
                destination_terminal = sub_terms[0]["name"]

    # FASE 1: si dio solo ciudad y hay >1 terminal, pedimos disambiguación
    # ANTES de buscar viajes — así el cliente sabe desde qué terminal sale
    # y a cuál llega (no asumimos por él).
    needs_origin_pick = not origin_terminal and origin_kind == "city" and len(origin_terminals) > 1
    needs_dest_pick = not destination_terminal and dest_kind == "city" and len(dest_terminals) > 1
    if needs_origin_pick or needs_dest_pick:
        return {
            "needs_terminal_choice": True,
            "origin_city": origin_city,
            "destination_city": destination_city,
            "journey_date": _trim_iso_date(journey_date),
            "origin_terminals": origin_terminals if needs_origin_pick else [],
            "destination_terminals": dest_terminals if needs_dest_pick else [],
            "hint": (
                "Preguntá al cliente desde qué terminal quiere SALIR "
                "(origin_terminals) y a cuál quiere LLEGAR (destination_terminals). "
                "Listá los nombres en una sola pregunta corta. Cuando responda, "
                "volvé a llamar `search_trips` pasando `origin_terminal` y/o "
                "`destination_terminal` con el nombre elegido."
            ),
        }

    seen_trips = {}
    for origin_id in origin_ids:
        for dest_id in dest_ids:
            try:
                result = _kiosk(env).bus_service_search(
                    origin_id,
                    dest_id,
                    journey_date,
                )
            except (ValidationError, UserError):
                continue
            for trip in (result or {}).get("outbound") or []:
                if (trip.get("seatsAvailable") or 0) <= 0:
                    continue
                key = int(trip.get("serviceId") or 0)
                if key and key not in seen_trips:
                    seen_trips[key] = trip

    trips_list = list(seen_trips.values())
    trips_list.sort(key=lambda t: t.get("departureTime") or "")
    trips = []
    for trip in trips_list[:5]:
        trips.append(
            {
                "trip_id": int(trip.get("serviceId") or 0),
                "route_id": int(trip.get("routeId") or 0),
                "company": trip.get("company") or "",
                "departure_time": trip.get("departureTime") or "",
                "arrival_time": trip.get("arrivalTime") or "",
                "origin_terminal": trip.get("originName") or "",
                "destination_terminal": trip.get("destinationName") or "",
                "price_pen": float((trip.get("price") or {}).get("standard") or 0.0),
                "seats_available": int(trip.get("seatsAvailable") or 0),
            }
        )
    return {
        "origin_city": origin_city,
        "destination_city": destination_city,
        "origin_terminal": origin_terminal or "",
        "destination_terminal": destination_terminal or "",
        "journey_date": _trim_iso_date(journey_date),
        "trips": trips,
        "count": len(trips),
    }


def _seat_map_floor_summary(seats):
    """Agrupa lista plana de seats por piso, calcula contadores + rangos
    de precio. Devuelve dict `{floor_num: {available, occupied, prices}}`.
    """
    by_floor = {}
    for seat in seats:
        code = str(seat.get("id") or "").strip()
        if not code:
            continue
        try:
            floor_num = int(seat.get("floor") or 1)
        except (TypeError, ValueError):
            floor_num = 1
        bucket = by_floor.setdefault(
            floor_num,
            {"available": [], "occupied": [], "prices": []},
        )
        try:
            price = float(seat.get("price") or 0.0)
        except (TypeError, ValueError):
            price = 0.0
        if price > 0:
            bucket["prices"].append(price)
        if (seat.get("status") or "") == "available":
            bucket["available"].append(code)
        else:
            bucket["occupied"].append(code)
    return by_floor


def tool_get_seat_map(env, trip_id=None, floor_preference=None, **_):
    """Plano de asientos en dos modos según `floor_preference`.

    Modo SUMMARY (sin `floor_preference`):
      Devolvemos solo contadores + rangos de precio + status de cada piso
      ("available" o "full"). NO devolvemos lista de códigos ni adjunto
      PNG. El LLM debe ofrecer al cliente: «Piso 1: 15 libres desde
      S/130. Piso 2: lleno. ¿Cuál?». Una vez el cliente elige, el LLM
      llama de nuevo con `floor_preference=N`.

    Modo DETAIL (con `floor_preference`):
      Devolvemos la lista de códigos del piso elegido (filtrada). En este
      modo es seguro mostrarle al cliente el mapa visual (PNG). El
      dispatcher detecta el flag `attach_seat_map_png` y manda la imagen
      antes del texto.

    Razón del split: si dibujamos los 2 pisos juntos en un PNG,
    saturamos al cliente. Mejor preguntar primero, dibujar después solo
    el piso elegido.
    """
    if not trip_id:
        return {"error": "trip_id es obligatorio."}
    try:
        result = _kiosk(env).bus_seat_map(int(trip_id))
    except (ValidationError, UserError, ValueError) as error:
        return {"error": str(error)}
    seats = (result or {}).get("seats") or []
    by_floor = _seat_map_floor_summary(seats)

    has_multiple = len(by_floor) > 1

    # Normalizar filtro de piso.
    floor_filter = None
    if floor_preference not in (None, 0, ""):
        try:
            floor_filter = int(floor_preference)
        except (TypeError, ValueError):
            floor_filter = None

    # Construir resumen por piso (siempre, lo necesitamos para summary y
    # para metadata cuando estamos en detail).
    summary_floors = []
    for floor_num in sorted(by_floor.keys()):
        bucket = by_floor[floor_num]
        avail_count = len(bucket["available"])
        total = avail_count + len(bucket["occupied"])
        prices = bucket["prices"]
        price_min = round(min(prices), 2) if prices else 0.0
        price_max = round(max(prices), 2) if prices else 0.0
        summary_floors.append(
            {
                "floor": floor_num,
                "available_count": avail_count,
                "total_count": total,
                "price_min": price_min,
                "price_max": price_max,
                "status": "available" if avail_count > 0 else "full",
            }
        )

    # ---- MODO SUMMARY ----
    # Si el bus tiene 2 pisos y el cliente todavía no eligió, devolvemos
    # solo el resumen para que el LLM le pregunte al cliente cuál piso
    # prefiere antes de generar la imagen.
    if has_multiple and floor_filter is None:
        return {
            "trip_id": int(trip_id),
            "has_multiple_floors": True,
            "needs_floor_choice": True,
            "summary": summary_floors,
            "total_available": sum(f["available_count"] for f in summary_floors),
            "total_seats": len(seats),
            "hint": (
                "NO mandes imagen aún. Presentá al cliente el resumen por "
                "piso (libres + precio desde) y preguntá cuál prefiere. "
                "Si un piso está `status=full`, decílo claro («piso N "
                "lleno, te queda solo el otro»). Cuando elija, llamá "
                '`set_slot(key="pax_floor_preference", value=1|2)` y '
                "volvé a llamar `get_seat_map(trip_id, floor_preference=N)` "
                "— ahí sí adjuntamos el plano visual."
            ),
        }

    # ---- MODO DETAIL ----
    # Bus mono-piso (single floor) o ya eligió el cliente.
    floors = []
    total_available = 0
    for floor_num in sorted(by_floor.keys()):
        if floor_filter is not None and floor_num != floor_filter:
            continue
        bucket = by_floor[floor_num]
        floors.append(
            {
                "floor": floor_num,
                "available": bucket["available"][:60],
                "occupied": bucket["occupied"][:60],
                "available_count": len(bucket["available"]),
                "total_count": len(bucket["available"]) + len(bucket["occupied"]),
            }
        )
        total_available += len(bucket["available"])

    # Link al picker web (deep-link). Útil para clientes que prefieren
    # tocar el asiento en una pantalla en vez de escribir el código.
    web_picker_url = ""
    try:
        company = env.company
        wap = env["rapitech.whatsapp.configuration"].sudo().search([("company_id", "=", company.id)], limit=1)
        remote_jid = (env.context or {}).get("rapitech_wa_remote_contact") or ""
        if wap and remote_jid:
            web_picker_url = (
                env["rapitech.whatsapp.dispatch"]
                .sudo()
                ._wa_build_seat_picker_link(
                    wap,
                    int(trip_id),
                    floor_filter,
                    remote_jid,
                )
            )
    except Exception:
        # Sin link no rompemos la respuesta — solo se pierde la opción
        # de elegir desde la web.
        web_picker_url = ""

    return {
        "trip_id": int(trip_id),
        "has_multiple_floors": has_multiple,
        "floor_preference": floor_filter,
        "floors": floors,
        "summary": summary_floors,
        "total_available": total_available,
        "total_seats": len(seats),
        "web_picker_url": web_picker_url,
        # Bandera para el dispatcher: sí, mandá imagen del piso elegido.
        "attach_seat_map_png": {
            "trip_id": int(trip_id),
            "floor_preference": floor_filter,
            "web_picker_url": web_picker_url,
        },
    }


def tool_create_hold(env, trip_id=None, seat_ids=None, ttl_minutes=15, **_):
    """Bloquea asientos por `ttl_minutes` (default 15). Devuelve el
    `hold_id` que el LLM usa para `tool_create_booking`."""
    if not trip_id or not seat_ids:
        return {"error": "trip_id y seat_ids son obligatorios."}
    if not isinstance(seat_ids, list):
        seat_ids = [seat_ids]
    try:
        result = _kiosk(env).bus_hold_create(
            int(trip_id),
            [str(s) for s in seat_ids],
            ttl_minutes=int(ttl_minutes or 15),
        )
    except (ValidationError, UserError, ValueError) as error:
        return {"error": str(error)}
    return {
        "hold_id": int((result or {}).get("hold_id") or 0),
        "expires_at": (result or {}).get("expires_at") or "",
        "seats": seat_ids,
    }


def tool_release_hold(env, hold_id=None, **_):
    """Libera un hold previo. Útil cuando el cliente cambia de viaje."""
    if not hold_id:
        return {"error": "hold_id es obligatorio."}
    try:
        _kiosk(env).bus_hold_release(int(hold_id))
    except (ValidationError, UserError, ValueError) as error:
        return {"error": str(error)}
    return {"released": True, "hold_id": int(hold_id)}


def tool_create_booking(env, hold_id=None, passengers=None, payment_method=None, payer_email=None, **_):
    """Cierra la venta sobre un hold vigente. `passengers` es lista de
    dicts con `seat_id`, `dni`, `nombre`, etc."""
    if not hold_id or not passengers:
        return {"error": "hold_id y passengers son obligatorios."}
    try:
        result = _kiosk(env).bus_sell(
            hold_id=int(hold_id),
            passengers=passengers,
            payment_method=payment_method or "pending",
            payer_email=payer_email or "",
        )
    except (ValidationError, UserError, ValueError) as error:
        return {"error": str(error)}
    return {
        "booking_code": (result or {}).get("booking_code") or "",
        "amount_pen": float((result or {}).get("total_amount") or 0.0),
        "payment_url": (result or {}).get("payment_url") or "",
    }


# ---------------------------------------------------------------------------
# Slot setter genérico (whitelisted)
# ---------------------------------------------------------------------------

# Slots que el LLM puede escribir explícitamente vía `tool_set_slot`. Cualquier
# otra clave es rechazada para evitar que el modelo arruine el estado con
# basura. Las claves con prefijo `pax_` se mapean al pasajero actual
# (`passengers[current_pax_index]`) en `_wa_apply_tool_results_to_state`.
SET_SLOT_WHITELIST = frozenset(
    {
        # Globales por reserva
        "cellphone",
        "cellphone_confirmed",
        "email",
        "email_source",
        "current_pax_index",
        "trip_id",  # cuando hay >1 viaje disponible y el cliente eligió uno
        # Por pasajero (se mapean a passengers[current_pax_index].<sufijo>)
        "pax_first_name",
        "pax_paternal_surname",
        "pax_maternal_surname",
        "pax_dni",
        "pax_floor_preference",
        "pax_seat_code",
        "pax_name_source",
    }
)


_RESET_SCOPES = {
    # Cambio quirúrgico: SOLO destino. Mantiene origen, fecha, contacto,
    # pasajeros (sus DNIs siguen). Borra trip_id/hold/seats porque ya no
    # corresponden al destino nuevo.
    "destination": [
        "destination_city",
        "destination_terminal",
        "trip_id",
        "route_id",
        "selected_route_id",
        "hold_id",
        "seats",
    ],
    # Cambio quirúrgico: SOLO origen. Idem.
    "origin": [
        "origin_city",
        "origin_terminal",
        "trip_id",
        "route_id",
        "selected_route_id",
        "hold_id",
        "seats",
    ],
    # Cambio quirúrgico: SOLO fecha.
    "date": [
        "travel_date",
        "trip_id",
        "route_id",
        "selected_route_id",
        "hold_id",
        "seats",
    ],
    # Reset completo del viaje. Mantiene contacto.
    "trip": [
        "origin_city",
        "destination_city",
        "travel_date",
        "origin_terminal",
        "destination_terminal",
        "trip_id",
        "route_id",
        "selected_route_id",
        "seats",
        "hold_id",
        "passenger_count",
        "current_pax_index",
        "passengers",
        "booking_code",
        "payment_method",
    ],
    # Reset total: viaje + contacto. Solo si cambia de cliente.
    "all": None,  # se calcula abajo (trip + contact)
}
_CONTACT_KEYS = ["dni", "dni_list", "email", "email_source", "cellphone", "cellphone_confirmed", "cellphone_jid_raw"]


def tool_reset_booking(env, scope="trip", **_):
    """Limpia slots cuando el cliente cambia parte (o todo) del viaje.

    Scopes (de menos a más invasivo):
      - `'destination'`: SOLO destino + trip_id/hold/seats (cliente dijo
        "me equivoqué, era Tacna no Chiclayo"). Mantiene origen, fecha,
        pasajeros, contacto.
      - `'origin'`: SOLO origen + trip_id/hold/seats.
      - `'date'`: SOLO fecha + trip_id/hold/seats.
      - `'trip'` (default): borra todo el viaje en curso (origen + destino
        + fecha + asientos + pasajeros). Mantiene contacto.
      - `'all'`: borra TODO incluso contacto.

    Tip: para cambios chicos preferí scopes quirúrgicos — perdés menos
    contexto. Si el cliente dijo solo "cambio el destino", `destination`
    alcanza; no hace falta `trip` completo.
    """
    scope = (scope or "trip").strip().lower()
    if scope not in _RESET_SCOPES:
        valid = ", ".join(sorted(_RESET_SCOPES.keys()))
        return {"error": f"scope debe ser uno de: {valid}."}
    if scope == "all":
        keys = _RESET_SCOPES["trip"] + _CONTACT_KEYS
    else:
        keys = list(_RESET_SCOPES[scope])
    return {
        "ok": True,
        "scope": scope,
        "slot_clears": keys,
    }


def tool_assign_seats(env, seats=None, **_):
    """Asigna múltiples asientos a múltiples pasajeros en orden.

    Caso de uso: cliente con N pasajeros dice "quiero los asientos 11 y
    12". Esta tool toma `seats=[11, 12]` y los asigna en orden:
    `passengers[0].seat_code=11`, `passengers[1].seat_code=12`. Avanza
    `current_pax_index` automáticamente al final (apunta al pasajero
    que sigue completándose).

    Si `len(seats) > passenger_count` da error. Si menos, asigna lo que
    haya y deja el resto para set_slot individual después.

    Args:
        seats: lista de códigos (strings) de asientos en el ORDEN que
            corresponde a los pasajeros (#1 → seats[0], #2 → seats[1]).
    """
    if not isinstance(seats, list) or not seats:
        return {"error": "seats debe ser una lista no vacía de códigos."}
    seat_codes = [str(s).strip() for s in seats if str(s).strip()]
    if not seat_codes:
        return {"error": "No hay códigos válidos en seats."}
    # Devolvemos las escrituras como un dict por pasajero. El apply en
    # `_wa_apply_tool_results_to_state` se encarga de iterar y persistir.
    return {
        "ok": True,
        "seat_assignments": [{"pax_index": i, "seat_code": code} for i, code in enumerate(seat_codes)],
        "count": len(seat_codes),
    }


def tool_set_slot(env, key=None, value=None, **_):
    """Persiste un slot del estado de la conversación.

    El LLM lo invoca cuando el cliente confirma un dato que no vino de otra
    tool (ej. confirma su celular, elige piso, da nombres y apellidos).

    Whitelist obligatoria — claves no permitidas devuelven error y se loggean.
    El handler NO escribe en estado directo; devuelve `slot_writes` y el
    dispatcher lo aplica en `_wa_apply_tool_results_to_state`.
    """
    if not key:
        return {"error": "key es obligatorio."}
    key = str(key).strip()
    if key not in SET_SLOT_WHITELIST:
        allowed = ", ".join(sorted(SET_SLOT_WHITELIST))
        return {
            "error": (f"Slot «{key}» no está permitido. Solo podés escribir: {allowed}."),
        }
    # Normalización mínima por tipo de slot.
    if key == "cellphone_confirmed":
        if isinstance(value, str):
            value = value.strip().lower() in ("true", "1", "sí", "si", "yes")
        else:
            value = bool(value)
    elif key in ("current_pax_index", "pax_floor_preference", "trip_id"):
        try:
            value = int(value)
        except (TypeError, ValueError):
            return {"error": f"`{key}` debe ser entero."}
    else:
        if value is None:
            return {"error": f"`{key}` no puede ser None."}
        value = str(value).strip()
        if not value:
            return {"error": f"`{key}` no puede ser vacío."}
    return {"ok": True, "slot_writes": {key: value}}


def _split_apellido(apellido):
    """Parte un string de apellido en (paterno, materno).

    Convención peruana: primer token = paterno, resto = materno.
    Si el string viene vacío o es una sola palabra, materno queda en None.
    """
    raw = (apellido or "").strip()
    if not raw:
        return ("", None)
    parts = raw.split()
    if len(parts) == 1:
        return (parts[0], None)
    return (parts[0], " ".join(parts[1:]))


def tool_lookup_passenger(env, dni=None, **_):
    """Busca pasajero por DNI con cascada partner → booking → Migo.

    Devuelve nombre, apellidos splitteados (paterno/materno), email y la
    fuente del dato (`source`) para que el LLM decida cuánto confiar:
    - `odoo_partner` / `odoo_booking` → cliente recurrente, datos de
      confianza alta (confirmación implícita).
    - `migo` → datos del registro nacional, nombre/apellido OK pero email
      siempre None y conviene reconfirmar ortografía.
    - `null` → no encontrado, hay que pedir nombre+apellidos al cliente.
    """
    if not dni:
        return {"error": "dni es obligatorio."}
    try:
        result = _kiosk(env).bus_passenger_lookup(
            document_type="DNI",
            document_number=str(dni),
        )
    except (ValidationError, UserError, ValueError) as error:
        return {"error": str(error)}
    if not result or not result.get("found"):
        return {
            "found": False,
            "dni": dni,
            "source": None,
            "hint": (
                "No tenemos datos previos de este DNI. Pedile al cliente "
                "su nombre completo (nombres y apellidos), splitteá vos "
                "internamente y guardá con `set_slot` claves "
                "`pax_first_name`, `pax_paternal_surname`, "
                "`pax_maternal_surname`."
            ),
        }
    paternal, maternal = _split_apellido(result.get("apellido") or "")
    return {
        "found": True,
        "dni": dni,
        "source": result.get("source") or None,
        "first_name": (result.get("nombre") or "").strip(),
        "paternal_surname": paternal,
        "maternal_surname": maternal,
        "email": (result.get("email") or "") or None,
    }


def tool_offer_web_handoff(
    env,
    origin_city=None,
    destination_city=None,
    journey_date=None,
    route_id=None,
    passenger_count=1,
    dni=None,
    email=None,
    cellphone=None,
    **_,
):
    """Genera link firmado al portal Odoo para que el cliente complete
    la compra en la web (selección de asientos + pago Mercado Pago).

    Reutiliza la mecánica del token de `rapitech_whatsapp_memory`:
    busca la wap activa, firma con su secret, devuelve URL + ttl.
    """
    if not route_id:
        return {"error": "route_id es obligatorio para armar el link."}
    company = env.company
    wap = env["rapitech.whatsapp.configuration"].sudo().search([("company_id", "=", company.id)], limit=1)
    if not wap or not wap.enable_web_handoff:
        return {"error": "Handoff a la web no está habilitado en este canal."}
    Dispatch = env["rapitech.whatsapp.dispatch"].sudo()
    slots = {
        "origin_city": origin_city,
        "destination_city": destination_city,
        "travel_date": journey_date,
        "selected_route_id": int(route_id),
        "passenger_count": int(passenger_count or 1),
    }
    if dni:
        slots["dni"] = str(dni)
    if email:
        slots["email"] = str(email)
    if cellphone:
        slots["cellphone"] = str(cellphone)
    link = Dispatch._wa_build_handoff_link(wap, slots)
    if not link:
        return {"error": "No se pudo generar el link (config incompleta)."}
    return {
        "link": link,
        "ttl_minutes": int(wap.web_handoff_ttl_minutes or 15),
    }


# ---------------------------------------------------------------------------
# Schema declarativo + registro
# ---------------------------------------------------------------------------

KIOSK_TOOLS = [
    {
        "name": "search_trips",
        "description": (
            "Busca viajes de bus disponibles para origen, destino y fecha. "
            "Llamala en cuanto tengas los tres datos. Si la ciudad agrupa "
            "varios terminales, la respuesta vendrá con `needs_terminal_choice` "
            "— preguntá al cliente cuál terminal y volvé a llamar pasando "
            "`origin_terminal` y/o `destination_terminal`. Devuelve hasta 5 "
            "viajes con horario, precio y trip_id."
        ),
        "consumer": _CONSUMER_BUSES,
        "handler": tool_search_trips,
        "schema": {
            "type": "object",
            "properties": {
                "origin_city": {"type": "string", "description": 'Ciudad de origen (ej. "Lima", "Tacna").'},
                "destination_city": {"type": "string", "description": "Ciudad de destino."},
                "journey_date": {"type": "string", "description": "Fecha ISO YYYY-MM-DD."},
                "origin_terminal": {
                    "type": "string",
                    "description": (
                        "OPCIONAL. Nombre del terminal específico de origen elegido "
                        'por el cliente (ej. "Plaza Norte"). Pásalo solo después de '
                        "que el cliente eligió de la lista que te dimos en "
                        "`needs_terminal_choice`."
                    ),
                },
                "destination_terminal": {
                    "type": "string",
                    "description": (
                        "OPCIONAL. Nombre del terminal específico de destino elegido "
                        "por el cliente. Mismo flujo que `origin_terminal`."
                    ),
                },
            },
            "required": ["origin_city", "destination_city", "journey_date"],
        },
    },
    {
        "name": "get_seat_map",
        "description": (
            "Devuelve los asientos del viaje agrupados por piso (1 = abajo, "
            "2 = arriba en buses bicama). Si el bus tiene 2 pisos y no pasás "
            "`floor_preference`, la respuesta vendrá con "
            "`needs_floor_choice: true` — preguntá al cliente qué piso "
            "prefiere ANTES de pedirle código de asiento, guardá su elección "
            "con `set_slot(pax_floor_preference, 1|2)` y volvé a llamar a "
            "esta tool con el piso filtrado."
        ),
        "consumer": _CONSUMER_BUSES,
        "handler": tool_get_seat_map,
        "schema": {
            "type": "object",
            "properties": {
                "trip_id": {"type": "integer", "description": "ID del viaje (de search_trips)."},
                "floor_preference": {
                    "type": "integer",
                    "description": (
                        "Opcional. Piso que el cliente eligió (1 o 2). Pasalo "
                        "solo después de que él dijo cuál prefiere. Si lo "
                        "omitís y el bus tiene 2 pisos, te devolvemos "
                        "`needs_floor_choice` para que repreguntés."
                    ),
                },
            },
            "required": ["trip_id"],
        },
    },
    {
        "name": "create_hold",
        "description": (
            "Bloquea N asientos por un viaje durante ttl_minutes. Devuelve "
            "hold_id que se usa luego para create_booking."
        ),
        "consumer": _CONSUMER_BUSES,
        "handler": tool_create_hold,
        "schema": {
            "type": "object",
            "properties": {
                "trip_id": {"type": "integer"},
                "seat_ids": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": 'Códigos de asiento (ej. ["12","14"]).',
                },
                "ttl_minutes": {
                    "type": "integer",
                    "description": "Minutos de bloqueo. Default 15. Máx 120.",
                },
            },
            "required": ["trip_id", "seat_ids"],
        },
    },
    {
        "name": "release_hold",
        "description": "Libera un hold previo (cliente cambia de viaje).",
        "consumer": _CONSUMER_BUSES,
        "handler": tool_release_hold,
        "schema": {
            "type": "object",
            "properties": {
                "hold_id": {"type": "integer"},
            },
            "required": ["hold_id"],
        },
    },
    {
        "name": "create_booking",
        "description": (
            "Cierra la venta sobre un hold. Requiere lista de pasajeros con "
            "DNI + nombre + asiento, y método de pago. Devuelve booking_code "
            "y URL de pago si aplica."
        ),
        "consumer": _CONSUMER_BUSES,
        "handler": tool_create_booking,
        "schema": {
            "type": "object",
            "properties": {
                "hold_id": {"type": "integer"},
                "passengers": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "seat_id": {"type": "string"},
                            "dni": {"type": "string"},
                            "nombre": {"type": "string"},
                        },
                        "required": ["seat_id", "dni", "nombre"],
                    },
                },
                "payment_method": {"type": "string", "enum": ["yape", "card", "pending"]},
                "payer_email": {"type": "string"},
            },
            "required": ["hold_id", "passengers"],
        },
    },
    {
        "name": "lookup_passenger",
        "description": (
            "Busca un pasajero registrado por DNI. Si lo encuentra devuelve "
            "nombre + email + celular para autocompletar la conversación."
        ),
        "consumer": _CONSUMER_BUSES,
        "handler": tool_lookup_passenger,
        "schema": {
            "type": "object",
            "properties": {
                "dni": {"type": "string", "description": "DNI 8 dígitos."},
            },
            "required": ["dni"],
        },
    },
    {
        "name": "offer_web_handoff",
        "description": (
            "Genera un link firmado al portal Odoo para que el cliente "
            "elija asientos y complete la compra en la web. Útil cuando el "
            "cliente prefiere terminar la transacción visualmente."
        ),
        "consumer": _CONSUMER_BUSES,
        "handler": tool_offer_web_handoff,
        "schema": {
            "type": "object",
            "properties": {
                "origin_city": {"type": "string"},
                "destination_city": {"type": "string"},
                "journey_date": {"type": "string"},
                "route_id": {"type": "integer"},
                "passenger_count": {"type": "integer"},
                "dni": {"type": "string"},
                "email": {"type": "string"},
                "cellphone": {"type": "string"},
            },
            "required": ["route_id"],
        },
    },
    {
        "name": "reset_booking",
        "description": (
            "Limpia slots del viaje cuando el cliente cambia de opinión. "
            "Usá scopes QUIRÚRGICOS para perder lo mínimo: "
            "`destination` solo borra el destino, `origin` solo el origen, "
            "`date` solo la fecha (los demás scopes son más invasivos). "
            "Llamala ANTES de re-llamar `search_trips` con los datos "
            'nuevos. Frases gatillo: "me equivoqué, era X no Y", '
            '"mejor a Z", "cambio el destino", "ya no a A, ahora a B".'
        ),
        "consumer": _CONSUMER_BUSES,
        "handler": tool_reset_booking,
        "schema": {
            "type": "object",
            "properties": {
                "scope": {
                    "type": "string",
                    "enum": ["destination", "origin", "date", "trip", "all"],
                    "description": (
                        "`destination` borra solo el destino + trip_id/"
                        "hold/asientos. `origin` borra solo origen. `date` "
                        "solo fecha. `trip` (default) borra el viaje "
                        "entero pero mantiene contacto. `all` borra todo. "
                        "Preferí los quirúrgicos para no perder contexto."
                    ),
                },
            },
            "required": [],
        },
    },
    {
        "name": "assign_seats",
        "description": (
            "Asigna múltiples códigos de asiento a múltiples pasajeros en "
            "orden. Usalo cuando el cliente diga los asientos en una sola "
            'frase (ej. "quiero los asientos 11 y 12" con 2 pasajeros). '
            "seats[0] va al pasajero #1, seats[1] al #2, etc. Si el cliente "
            "da MENOS asientos que pasajeros, esta tool asigna los que haya y "
            "el resto los pedís uno por uno. Reemplaza varios `set_slot("
            "pax_seat_code, ...)` consecutivos."
        ),
        "consumer": _CONSUMER_BUSES,
        "handler": tool_assign_seats,
        "schema": {
            "type": "object",
            "properties": {
                "seats": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": (
                        "Lista de códigos de asiento en el orden que "
                        "corresponde a los pasajeros. Solo códigos reales "
                        "del piso elegido — la tool NO valida contra el "
                        "plano (vos hacelo antes con `get_seat_map`)."
                    ),
                },
            },
            "required": ["seats"],
        },
    },
    {
        "name": "set_slot",
        "description": (
            "Persiste un slot del estado de la conversación. Usalo cuando el "
            "cliente confirma o aclara un dato (ej. confirma su celular, "
            "elige piso 1 o 2, te dice nombres y apellidos). Claves "
            "permitidas: `cellphone`, `cellphone_confirmed`, `email`, "
            "`email_source`, `current_pax_index`, y por pasajero actual: "
            "`pax_first_name`, `pax_paternal_surname`, `pax_maternal_surname`, "
            "`pax_dni`, `pax_floor_preference` (1 o 2), `pax_seat_code`, "
            "`pax_name_source`. Las claves `pax_*` escriben sobre el pasajero "
            "apuntado por `current_pax_index` (default 0)."
        ),
        "consumer": _CONSUMER_BUSES,
        "handler": tool_set_slot,
        "schema": {
            "type": "object",
            "properties": {
                "key": {
                    "type": "string",
                    "description": "Nombre del slot a escribir (whitelist).",
                },
                "value": {
                    "description": (
                        "Valor a guardar. String para datos de contacto y "
                        "nombres; entero para `current_pax_index` y "
                        "`pax_floor_preference`; boolean para "
                        "`cellphone_confirmed`."
                    ),
                },
            },
            "required": ["key", "value"],
        },
    },
]


def register_kiosk_tools(env):
    """Registra todas las tools bus-específicas en el registry global.

    Idempotente: si la tool ya existe con el mismo handler no hace
    nada. Llamada desde `_register_hook` del modelo dispatch para que
    se ejecute al cargar el módulo, y desde el primer turno como red de
    seguridad por si el hook no corrió (multi-worker, restart parcial).
    """
    Registry = env["rapitech.ai.tool.registry"]
    for tool in KIOSK_TOOLS:
        if Registry.has(tool["name"]):
            continue
        Registry.register(
            name=tool["name"],
            schema=tool["schema"],
            handler=tool["handler"],
            consumer=tool.get("consumer"),
            description=tool.get("description"),
        )
    _logger.debug(
        "rapitech_context_kiosk: %d kiosk tools registered",
        len(KIOSK_TOOLS),
    )
