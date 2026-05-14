# -*- coding: utf-8 -*-
"""Renderiza el plano de asientos de un viaje como PNG para WhatsApp.

Diseño:
* Ancho fijo 720px (WhatsApp recomprime cualquier cosa más grande sin
  beneficio).
* Por piso: header con título + recuento + grid de asientos.
* Cada asiento es un rectángulo redondeado con su código y un color
  según estado (libre / ocupado / piso filtrado).
* Si la respuesta de `bus_seat_map` trae estructura por filas
  (`floors[].rows[].leftSeats`/`rightSeats`), usamos esa geometría para
  respetar la orientación del bus (frente arriba, pasillo en el medio).
  Si no, caemos a un grid lineal por código.
* Footer con leyenda (libre, ocupado).

Output: bytes PNG. El caller lo manda a Evolution vía `send_image`.

Sin dependencias externas más allá de Pillow (ya en el imagen base de
Odoo).
"""

from __future__ import annotations

import io
import logging

from PIL import Image, ImageDraw, ImageFont

_logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Paleta y métricas
# ---------------------------------------------------------------------------
_BG_COLOR = (250, 250, 250)
_HEADER_COLOR = (30, 41, 59)  # slate-800
_SUBHEADER_COLOR = (71, 85, 105)  # slate-600
_AVAILABLE_FILL = (134, 239, 172)  # green-300
_AVAILABLE_STROKE = (22, 101, 52)  # green-800
_OCCUPIED_FILL = (203, 213, 225)  # slate-300
_OCCUPIED_STROKE = (100, 116, 139)  # slate-500
_AISLE_COLOR = (241, 245, 249)  # slate-100
_BUS_BODY_FILL = (255, 255, 255)  # white
_BUS_BODY_STROKE = (148, 163, 184)  # slate-400
_BATHROOM_FILL = (191, 219, 254)  # blue-200
_BATHROOM_STROKE = (37, 99, 235)  # blue-600
_STAIRS_FILL = (254, 215, 170)  # orange-200
_STAIRS_STROKE = (234, 88, 12)  # orange-600
_TV_FILL = (233, 213, 255)  # purple-200
_TV_STROKE = (147, 51, 234)  # purple-600
_BLOCKED_FILL = (254, 202, 202)  # red-200
_BLOCKED_STROKE = (220, 38, 38)  # red-600
_DRIVER_FILL = (51, 65, 85)  # slate-700
_DRIVER_STROKE = (15, 23, 42)  # slate-900

_WIDTH = 720
_PADDING = 24
_FLOOR_GAP = 32
_HEADER_HEIGHT = 48
_LEGEND_HEIGHT = 80
_CELL_W = 64
_CELL_H = 64
_CELL_GAP = 6
_BUS_BODY_PAD = 16


def _font(size=14, bold=False):
    """Carga una fuente del sistema; si no hay TrueType, usa la default
    bitmap de Pillow (más chica pero universal)."""
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
        if bold
        else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"
        if bold
        else "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    ]
    for path in candidates:
        try:
            return ImageFont.truetype(path, size)
        except (OSError, IOError):
            continue
    return ImageFont.load_default()


def _seat_state_colors(status):
    """Mapea status del asiento al par (fill, stroke)."""
    if (status or "").lower() == "available":
        return _AVAILABLE_FILL, _AVAILABLE_STROKE
    return _OCCUPIED_FILL, _OCCUPIED_STROKE


def _cell_colors(cell_type):
    """Mapea cell_type del template al par (fill, stroke)."""
    return {
        "aisle": (_AISLE_COLOR, _BUS_BODY_STROKE),
        "bathroom": (_BATHROOM_FILL, _BATHROOM_STROKE),
        "stairs": (_STAIRS_FILL, _STAIRS_STROKE),
        "television": (_TV_FILL, _TV_STROKE),
        "blocked": (_BLOCKED_FILL, _BLOCKED_STROKE),
        "empty": (_BG_COLOR, _BG_COLOR),
    }.get(cell_type, (_AISLE_COLOR, _BUS_BODY_STROKE))


def _cell_icon(cell_type):
    """Texto/icono ASCII para celdas no-asiento."""
    return {
        "bathroom": "WC",
        "stairs": "▲",
        "television": "TV",
        "blocked": "✕",
        "aisle": "",
        "empty": "",
    }.get(cell_type, "")


def _draw_seat(draw, x, y, seat_payload, font_seat):
    """Dibuja un asiento individual (rect + código)."""
    status = "available"
    code = ""
    if isinstance(seat_payload, dict):
        if seat_payload.get("booked"):
            status = "occupied"
        elif seat_payload.get("status"):
            status = seat_payload.get("status")
        code = str(seat_payload.get("seat_number") or seat_payload.get("id") or seat_payload.get("label") or "").strip()
    fill, stroke = _seat_state_colors(status)
    draw.rounded_rectangle(
        [x, y, x + _CELL_W, y + _CELL_H],
        radius=10,
        fill=fill,
        outline=stroke,
        width=2,
    )
    if code:
        bbox = draw.textbbox((0, 0), code, font=font_seat)
        text_w = bbox[2] - bbox[0]
        text_h = bbox[3] - bbox[1]
        tx = x + (_CELL_W - text_w) // 2
        ty = y + (_CELL_H - text_h) // 2 - 2
        draw.text((tx, ty), code, fill=_HEADER_COLOR, font=font_seat)


def _draw_special_cell(draw, x, y, cell_type, font_special):
    """Dibuja celda no-seat (baño, escalera, TV, blocked, aisle)."""
    fill, stroke = _cell_colors(cell_type)
    if cell_type == "aisle":
        # Pasillo: rectángulo más fino vertical en el centro.
        cx = x + _CELL_W // 2
        draw.rectangle(
            [cx - 6, y + 4, cx + 6, y + _CELL_H - 4],
            fill=_AISLE_COLOR,
        )
        return
    if cell_type == "empty":
        return
    draw.rounded_rectangle(
        [x, y, x + _CELL_W, y + _CELL_H],
        radius=10,
        fill=fill,
        outline=stroke,
        width=2,
    )
    icon = _cell_icon(cell_type)
    if icon:
        bbox = draw.textbbox((0, 0), icon, font=font_special)
        text_w = bbox[2] - bbox[0]
        text_h = bbox[3] - bbox[1]
        tx = x + (_CELL_W - text_w) // 2
        ty = y + (_CELL_H - text_h) // 2 - 2
        draw.text((tx, ty), icon, fill=stroke, font=font_special)


def _measure_grid_size(table_rows):
    """Devuelve (n_rows, n_cols) usables del grid (descartando colas vacías)."""
    if not table_rows:
        return 0, 0
    n_rows = len(table_rows)
    n_cols = max((len(r.get("cells") or []) for r in table_rows), default=0)
    return n_rows, n_cols


def _draw_bus_body(draw, x0, y0, w, h):
    """Carrocería del bus: rect redondeado + indicador frontal (parabrisas)."""
    draw.rounded_rectangle(
        [x0, y0, x0 + w, y0 + h],
        radius=18,
        fill=_BUS_BODY_FILL,
        outline=_BUS_BODY_STROKE,
        width=3,
    )
    # Frente del bus (línea curva = parabrisas) — barra superior.
    nose_h = 18
    draw.rounded_rectangle(
        [x0 + 8, y0 + 6, x0 + w - 8, y0 + 6 + nose_h],
        radius=8,
        fill=_BUS_BODY_STROKE,
        outline=_BUS_BODY_STROKE,
    )


def _draw_driver_indicator(draw, x, y, font_label):
    """Volante / posición del conductor en la fila superior."""
    # Volante: círculo pequeño con cruz.
    cx = x + _CELL_W // 2
    cy = y + _CELL_H // 2
    r = 18
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=_DRIVER_FILL, outline=_DRIVER_STROKE, width=2)
    # Líneas internas (volante).
    draw.line([cx - r + 4, cy, cx + r - 4, cy], fill=_BG_COLOR, width=2)
    draw.line([cx, cy - r + 4, cx, cy + r - 4], fill=_BG_COLOR, width=2)


def _draw_floor_from_malla(draw, floor_payload, top_y, font_seat, font_special, font_label):
    """Dibuja un piso usando las filas (`tableRows`) del template malla.

    `floor_payload` formato:
        {floorKey, floorTitle, tableRows: [{key, cells: [{cellType, isSeat,
        seatNum, data: {dashboard_seat: {booked, price, ...}}, isHole}]}]}
    """
    rows = floor_payload.get("tableRows") or []
    if not rows:
        return top_y

    n_rows, n_cols = _measure_grid_size(rows)
    grid_w = n_cols * _CELL_W + max(n_cols - 1, 0) * _CELL_GAP
    bus_w = grid_w + 2 * _BUS_BODY_PAD + 8
    bus_h = n_rows * _CELL_H + max(n_rows - 1, 0) * _CELL_GAP + 2 * _BUS_BODY_PAD + 28

    start_x = max(_PADDING, (_WIDTH - bus_w) // 2)
    body_x0 = start_x
    body_y0 = top_y
    _draw_bus_body(draw, body_x0, body_y0, bus_w, bus_h)

    # Etiqueta "Frente" arriba del nose.
    front_label = "Frente"
    bbox = draw.textbbox((0, 0), front_label, font=font_label)
    draw.text(
        (body_x0 + (bus_w - (bbox[2] - bbox[0])) // 2, body_y0 + 30),
        front_label,
        fill=_BG_COLOR,
        font=font_label,
    )

    grid_x0 = body_x0 + _BUS_BODY_PAD + 4
    grid_y0 = body_y0 + _BUS_BODY_PAD + 28
    is_first_floor = int(floor_payload.get("floorKey") or 1) == 1
    driver_drawn = False

    for r_idx, row in enumerate(rows):
        cells = row.get("cells") or []
        for c_idx, cell in enumerate(cells):
            x = grid_x0 + c_idx * (_CELL_W + _CELL_GAP)
            y = grid_y0 + r_idx * (_CELL_H + _CELL_GAP)
            if cell.get("isHole"):
                continue
            if cell.get("isSeat"):
                seat_data = (cell.get("data") or {}).get("dashboard_seat") or {}
                if not seat_data:
                    seat_data = {"seat_number": cell.get("seatNum")}
                _draw_seat(draw, x, y, seat_data, font_seat)
            else:
                cell_type = cell.get("cellType") or "empty"
                _draw_special_cell(draw, x, y, cell_type, font_special)

        # Conductor: si es el primer piso y todavía no dibujamos volante,
        # lo ponemos en la primera fila a la izquierda (col 0) si el slot
        # está vacío (isHole).
        if is_first_floor and not driver_drawn and r_idx == 0 and cells:
            first = cells[0] if cells else None
            if first and first.get("isHole"):
                _draw_driver_indicator(
                    draw,
                    grid_x0,
                    grid_y0,
                    font_label,
                )
                driver_drawn = True

    return body_y0 + bus_h + 8


def _draw_floor_from_rows_fallback(draw, floor_dict, top_y, font_seat, font_special, font_label):
    """Fallback cuando solo tenemos `floors[].rows[].leftSeats/rightSeats`
    sin malla. Construimos un grid sencillo de col_left + aisle + col_right.
    """
    rows = floor_dict.get("rows") or []
    if not rows:
        return top_y
    max_left = max((len(r.get("leftSeats") or []) for r in rows), default=0)
    max_right = max((len(r.get("rightSeats") or []) for r in rows), default=0)
    n_cols = max_left + 1 + max_right  # +1 = aisle col
    n_rows = len(rows)

    grid_w = n_cols * _CELL_W + max(n_cols - 1, 0) * _CELL_GAP
    bus_w = grid_w + 2 * _BUS_BODY_PAD + 8
    bus_h = n_rows * _CELL_H + max(n_rows - 1, 0) * _CELL_GAP + 2 * _BUS_BODY_PAD + 28
    start_x = max(_PADDING, (_WIDTH - bus_w) // 2)

    _draw_bus_body(draw, start_x, top_y, bus_w, bus_h)
    front_label = "Frente"
    bbox = draw.textbbox((0, 0), front_label, font=font_label)
    draw.text(
        (start_x + (bus_w - (bbox[2] - bbox[0])) // 2, top_y + 30),
        front_label,
        fill=_BG_COLOR,
        font=font_label,
    )
    grid_x0 = start_x + _BUS_BODY_PAD + 4
    grid_y0 = top_y + _BUS_BODY_PAD + 28
    aisle_col = max_left

    for r_idx, row in enumerate(rows):
        left = row.get("leftSeats") or []
        right = row.get("rightSeats") or []
        for i, seat in enumerate(left):
            x = grid_x0 + i * (_CELL_W + _CELL_GAP)
            y = grid_y0 + r_idx * (_CELL_H + _CELL_GAP)
            seat_payload = {
                "seat_number": seat.get("id") or seat.get("label"),
                "status": seat.get("status"),
            }
            _draw_seat(draw, x, y, seat_payload, font_seat)
        ax = grid_x0 + aisle_col * (_CELL_W + _CELL_GAP)
        ay = grid_y0 + r_idx * (_CELL_H + _CELL_GAP)
        _draw_special_cell(draw, ax, ay, "aisle", font_special)
        for i, seat in enumerate(right):
            x = grid_x0 + (aisle_col + 1 + i) * (_CELL_W + _CELL_GAP)
            y = grid_y0 + r_idx * (_CELL_H + _CELL_GAP)
            seat_payload = {
                "seat_number": seat.get("id") or seat.get("label"),
                "status": seat.get("status"),
            }
            _draw_seat(draw, x, y, seat_payload, font_seat)
    return top_y + bus_h + 8


def _floor_height_estimate(floor_payload, mode):
    if mode == "malla":
        rows = floor_payload.get("tableRows") or []
        return _HEADER_HEIGHT + len(rows) * (_CELL_H + _CELL_GAP) + 2 * _BUS_BODY_PAD + 36
    rows = floor_payload.get("rows") or []
    if rows:
        return _HEADER_HEIGHT + len(rows) * (_CELL_H + _CELL_GAP) + 2 * _BUS_BODY_PAD + 36
    avail = floor_payload.get("available") or []
    occ = floor_payload.get("occupied") or []
    n = len(avail) + len(occ)
    cols = max(1, (_WIDTH - 2 * _PADDING) // (_CELL_W + _CELL_GAP))
    rows_count = max(1, (n + cols - 1) // cols)
    return _HEADER_HEIGHT + rows_count * (_CELL_H + _CELL_GAP) + 2 * _BUS_BODY_PAD + 36


def _draw_header(draw, y, title, subtitle, font_title, font_sub):
    draw.text((_PADDING, y), title, fill=_HEADER_COLOR, font=font_title)
    if subtitle:
        bbox = draw.textbbox((0, 0), title, font=font_title)
        draw.text(
            (_PADDING, y + (bbox[3] - bbox[1]) + 4),
            subtitle,
            fill=_SUBHEADER_COLOR,
            font=font_sub,
        )


def _draw_legend(draw, y, font_legend):
    """Leyenda en 2 filas: estados (libre/ocupado) + íconos (WC, escalera)."""
    swatch_w = 24
    swatch_h = 18
    items = [
        ("Libre", _AVAILABLE_FILL, _AVAILABLE_STROKE, ""),
        ("Ocupado", _OCCUPIED_FILL, _OCCUPIED_STROKE, ""),
        ("Baño", _BATHROOM_FILL, _BATHROOM_STROKE, "WC"),
        ("Escalera", _STAIRS_FILL, _STAIRS_STROKE, "▲"),
    ]
    x = _PADDING
    swatch_y = y + 6
    for label, fill, stroke, icon in items:
        draw.rounded_rectangle(
            [x, swatch_y, x + swatch_w, swatch_y + swatch_h],
            radius=4,
            fill=fill,
            outline=stroke,
            width=2,
        )
        if icon:
            bbox = draw.textbbox((0, 0), icon, font=font_legend)
            draw.text(
                (x + (swatch_w - (bbox[2] - bbox[0])) // 2, swatch_y + (swatch_h - (bbox[3] - bbox[1])) // 2 - 1),
                icon,
                fill=stroke,
                font=font_legend,
            )
        bbox = draw.textbbox((0, 0), label, font=font_legend)
        draw.text(
            (x + swatch_w + 6, swatch_y + 1),
            label,
            fill=_HEADER_COLOR,
            font=font_legend,
        )
        x += swatch_w + 12 + (bbox[2] - bbox[0]) + 18


def _select_floors_to_draw(seat_map, floor_preference):
    """Elige las floors a dibujar y el modo (malla vs rows) según lo que
    traiga el seat_map.

    Returns:
        tupla (floors_to_draw, mode) donde mode ∈ {'malla', 'rows'}.
        floors_to_draw es lista alineada al modo.
    """
    # Filtro de piso normalizado.
    floor_filter = None
    if floor_preference not in (None, 0, ""):
        try:
            floor_filter = int(floor_preference)
        except (TypeError, ValueError):
            floor_filter = None

    malla = seat_map.get("malla") or {}
    if malla.get("has_template"):
        malla_floors = list(malla.get("floors") or [])
        if floor_filter is not None:
            malla_floors = [f for f in malla_floors if int(f.get("floorKey") or 1) == floor_filter]
        if malla_floors:
            return malla_floors, "malla"

    # Fallback: floors[].rows
    floors_rows = list(seat_map.get("floors") or [])
    if floor_filter is not None:
        floors_rows = [f for f in floors_rows if int(f.get("floorNumber", f.get("floor", 0))) == floor_filter]
    if floors_rows:
        return floors_rows, "rows"

    # Último recurso: `available`/`occupied` planos del modo summary.
    flat_avail = seat_map.get("available") or []
    flat_occ = seat_map.get("occupied") or []
    if flat_avail or flat_occ:
        return [
            {
                "floorNumber": 1,
                "available": flat_avail,
                "occupied": flat_occ,
            }
        ], "rows"
    return [], "rows"


def _floor_meta_for_header(floor_payload, mode):
    """Calcula (floor_num, available_count, total_count) para el header."""
    if mode == "malla":
        floor_num = int(floor_payload.get("floorKey") or 1)
        available = 0
        total = 0
        for row in floor_payload.get("tableRows") or []:
            for cell in row.get("cells") or []:
                if not cell.get("isSeat"):
                    continue
                total += 1
                seat = (cell.get("data") or {}).get("dashboard_seat") or {}
                if not seat.get("booked"):
                    available += 1
        return floor_num, available, total
    floor_num = int(floor_payload.get("floorNumber", floor_payload.get("floor", 1)))
    if floor_payload.get("rows"):
        seats = [
            seat
            for row in floor_payload["rows"]
            for seat in (row.get("leftSeats") or []) + (row.get("rightSeats") or [])
        ]
        total = len(seats)
        available = sum(1 for s in seats if (s.get("status") or "").lower() == "available")
    else:
        available = len(floor_payload.get("available") or [])
        total = available + len(floor_payload.get("occupied") or [])
    return floor_num, available, total


def render_seat_map_png(seat_map, floor_preference=None, title="Plano de asientos"):
    """Renderiza el plano del bus a PNG.

    Prefiere usar `seat_map['malla']` (grid completo con celdas — pasillo,
    baño, escalera, blocked) cuando está disponible, ya que reproduce el
    layout visual del kiosko táctil. Si no hay malla, cae a los `rows`
    simples (left/right blocks) y por último a las listas planas
    `available`/`occupied`.

    Args:
        seat_map: dict de `bus_seat_map` o de `tool_get_seat_map`.
        floor_preference: si se pasa, dibujamos solo ese piso.
        title: texto del header principal.

    Returns:
        bytes PNG, o None si no hay nada que dibujar.
    """
    if not seat_map:
        return None
    floors, mode = _select_floors_to_draw(seat_map, floor_preference)
    if not floors:
        return None

    font_title = _font(22, bold=True)
    font_sub = _font(14)
    font_seat = _font(15, bold=True)
    font_special = _font(13, bold=True)
    font_legend = _font(12)
    font_label = _font(13, bold=True)

    height = _PADDING + 36
    for floor in floors:
        height += _floor_height_estimate(floor, mode) + _FLOOR_GAP
    height += _LEGEND_HEIGHT + _PADDING

    img = Image.new("RGB", (_WIDTH, height), _BG_COLOR)
    draw = ImageDraw.Draw(img)

    y = _PADDING
    draw.text((_PADDING, y), title, fill=_HEADER_COLOR, font=font_title)
    y += 38

    for floor in floors:
        floor_num, available, total = _floor_meta_for_header(floor, mode)
        floor_label_text = f"Piso {floor_num}"
        sub = f"{available} de {total} libres"
        draw.text((_PADDING, y), floor_label_text, fill=_HEADER_COLOR, font=font_sub)
        bbox = draw.textbbox((0, 0), floor_label_text, font=font_sub)
        draw.text(
            (_PADDING + (bbox[2] - bbox[0]) + 12, y),
            sub,
            fill=_SUBHEADER_COLOR,
            font=font_sub,
        )
        y += 24

        if mode == "malla":
            y = _draw_floor_from_malla(
                draw,
                floor,
                y,
                font_seat,
                font_special,
                font_label,
            )
        else:
            y = _draw_floor_from_rows_fallback(
                draw,
                floor,
                y,
                font_seat,
                font_special,
                font_label,
            )
        y += _FLOOR_GAP // 2

    _draw_legend(draw, y, font_legend)

    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return buf.getvalue()
