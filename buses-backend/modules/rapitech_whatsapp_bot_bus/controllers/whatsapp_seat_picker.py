# -*- coding: utf-8 -*-
"""Mini-app web para que el cliente elija asiento desde un link en WhatsApp.

Flow:
1. Bot manda link `…/my/bus/seats/<trip_id>?token=…`. Token HMAC-firmado
   por la `rapitech.whatsapp.configuration` (mismo secret que handoff
   genérico) y contiene `{kind: 'seat_pick', trip_id, floor_preference,
   wap_id, remote_jid, exp}`.
2. Cliente abre el link → renderizamos HTML server-side con el plano y
   asientos como botones (forms POST).
3. Cliente toca asiento → POST a `/my/bus/seats/<trip_id>/select` con el
   mismo token + seat_code.
4. El POST valida token, escribe el `pax_seat_code` en el estado de la
   conversación y muestra confirmación. El cliente vuelve a WhatsApp.

Por qué server-side y no React: el bus-frontend está pensado para el
kiosko en local, no para clientes externos. Esta mini-app va al cliente
final desde el link de WhatsApp y debe abrir RÁPIDO en celulares con
poca señal — HTML plano sin JS pesado funciona mejor.
"""

from __future__ import annotations

import logging

from odoo import http
from odoo.exceptions import UserError
from odoo.http import request

_logger = logging.getLogger(__name__)


_SEAT_PICK_KIND = "seat_pick"


def _verify_token(token):
    """Verifica el token y devuelve `(payload, wap)` o lanza UserError."""
    if not token:
        raise UserError("Token faltante.")
    Config = request.env["rapitech.whatsapp.configuration"].sudo()
    # Multi-tenant: probamos cada wap activa hasta que una valide.
    waps = Config.search([])
    Token = request.env["rapitech.whatsapp.handoff.token"].sudo()
    last_err = ""
    for wap in waps:
        secret = (wap.web_handoff_secret or "").strip()
        if not secret:
            continue
        ok, payload_or_err = Token.verify(token, secret)
        if ok and isinstance(payload_or_err, dict):
            if payload_or_err.get("kind") != _SEAT_PICK_KIND:
                last_err = "kind inválido"
                continue
            return payload_or_err, wap
        last_err = payload_or_err if isinstance(payload_or_err, str) else "inválido"
    raise UserError(f"Token inválido o expirado ({last_err}).")


def _render_error(message):
    return request.make_response(
        f"""<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Error</title>
<style>
body{{font-family:system-ui,-apple-system,sans-serif;background:#fafafa;padding:24px;color:#0f172a}}
.box{{max-width:500px;margin:48px auto;padding:24px;background:#fff;border-radius:12px;
  border:1px solid #fca5a5;box-shadow:0 1px 3px rgba(0,0,0,.06)}}
h1{{font-size:20px;margin:0 0 12px;color:#dc2626}}
p{{font-size:15px;line-height:1.5;color:#334155;margin:0}}
</style></head><body>
<div class="box">
<h1>No pudimos abrir el plano</h1>
<p>{message}</p>
<p style="margin-top:12px"><strong>Volvé a WhatsApp</strong> y pedile al bot que te genere un link nuevo.</p>
</div></body></html>""",
        headers=[("Content-Type", "text/html; charset=utf-8")],
    )


def _render_picker(trip_id, payload, wap):
    """Renderiza la pantalla de elección de asientos.

    Una sola página con todos los asientos como botones (forms). Cada
    botón POSTea trip_id + seat_code + token. Mantiene el JID en el
    payload del token, no en cookies.
    """
    Service = request.env["rapitech.kiosk.service"].sudo()
    try:
        seat_map = Service.bus_seat_map(int(trip_id))
    except Exception:
        return _render_error("No pudimos cargar el plano del viaje.")

    floor_pref = payload.get("floor_preference")
    floors = list(seat_map.get("floors") or [])
    if floor_pref:
        floors = [f for f in floors if int(f.get("floorNumber", 0)) == int(floor_pref)]

    if not floors:
        return _render_error("No hay asientos disponibles en el piso elegido.")

    token = payload.get("_token") or ""  # se inyecta antes
    rows_html = []
    for floor in floors:
        floor_num = int(floor.get("floorNumber") or 1)
        rows_html.append(f'<h2 class="floor-title">Piso {floor_num}</h2>')
        rows_html.append('<div class="bus">')
        for row in floor.get("rows") or []:
            rows_html.append('<div class="row">')
            rows_html.append('<div class="block left">')
            for seat in row.get("leftSeats") or []:
                rows_html.append(_seat_button_html(seat, trip_id, floor_num, token))
            rows_html.append("</div>")
            rows_html.append('<div class="aisle"></div>')
            rows_html.append('<div class="block right">')
            for seat in row.get("rightSeats") or []:
                rows_html.append(_seat_button_html(seat, trip_id, floor_num, token))
            rows_html.append("</div>")
            rows_html.append("</div>")
        rows_html.append("</div>")

    body = "".join(rows_html)
    html = f"""<!DOCTYPE html>
<html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Elegí tu asiento</title>
<style>
*{{box-sizing:border-box}}
body{{font-family:system-ui,-apple-system,sans-serif;background:#fafafa;color:#0f172a;
  margin:0;padding:16px}}
h1{{font-size:18px;margin:8px 0 16px;color:#0f172a}}
.floor-title{{font-size:16px;margin:18px 0 8px;color:#334155}}
.bus{{background:#fff;border:2px solid #94a3b8;border-radius:14px;padding:16px;
  max-width:480px;margin:0 auto}}
.row{{display:flex;justify-content:center;gap:6px;margin-bottom:6px}}
.block{{display:flex;gap:6px}}
.aisle{{width:14px;background:#f1f5f9;border-radius:4px;margin:0 4px}}
.seat-btn{{width:54px;height:54px;border:2px solid #166534;background:#86efac;
  border-radius:10px;font-weight:600;font-size:14px;color:#0f172a;cursor:pointer;
  font-family:inherit;padding:0}}
.seat-btn:active{{transform:scale(.96)}}
.seat-btn.occupied{{background:#cbd5e1;border-color:#64748b;color:#94a3b8;
  cursor:not-allowed}}
form{{display:inline}}
.legend{{display:flex;gap:14px;margin:14px auto;max-width:480px;font-size:13px;
  color:#64748b}}
.legend span{{display:flex;align-items:center;gap:6px}}
.swatch{{width:20px;height:14px;border-radius:3px;border:2px solid}}
.swatch.libre{{background:#86efac;border-color:#166534}}
.swatch.occ{{background:#cbd5e1;border-color:#64748b}}
.tip{{max-width:480px;margin:6px auto 0;font-size:13px;color:#64748b;text-align:center}}
</style></head>
<body>
<h1>Elegí tu asiento</h1>
<p class="tip">Tocá un asiento verde para reservarlo. Después volvé al chat de WhatsApp.</p>
<div class="legend">
<span><span class="swatch libre"></span> Libre</span>
<span><span class="swatch occ"></span> Ocupado</span>
</div>
{body}
</body></html>"""
    return request.make_response(
        html,
        headers=[("Content-Type", "text/html; charset=utf-8")],
    )


def _seat_button_html(seat, trip_id, floor_num, token):
    code = str(seat.get("id") or "").strip()
    if not code:
        return ""
    status = (seat.get("status") or "").lower()
    occupied = status != "available"
    klass = "seat-btn occupied" if occupied else "seat-btn"
    disabled_attr = "disabled" if occupied else ""
    # Form POST con token+seat hidden.
    return (
        f'<form action="/my/bus/seats/{int(trip_id)}/select" method="post">'
        f'<input type="hidden" name="token" value="{token}">'
        f'<input type="hidden" name="seat_code" value="{code}">'
        f'<input type="hidden" name="floor" value="{int(floor_num)}">'
        f'<button type="submit" class="{klass}" {disabled_attr}>{code}</button>'
        f"</form>"
    )


def _render_confirmation(seat_code, floor_num):
    return request.make_response(
        f"""<!DOCTYPE html>
<html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Asiento elegido</title>
<style>
body{{font-family:system-ui,-apple-system,sans-serif;background:#fafafa;padding:24px;
  color:#0f172a;text-align:center}}
.card{{max-width:420px;margin:48px auto;padding:32px 24px;background:#fff;
  border-radius:14px;border:2px solid #86efac;box-shadow:0 1px 3px rgba(0,0,0,.06)}}
h1{{font-size:22px;margin:0 0 8px;color:#166534}}
.seat{{font-size:42px;font-weight:700;color:#0f172a;margin:16px 0}}
p{{font-size:15px;line-height:1.5;color:#334155;margin:0}}
</style></head>
<body>
<div class="card">
<h1>¡Asiento reservado!</h1>
<div class="seat">{seat_code}</div>
<p>Piso {floor_num}.</p>
<p style="margin-top:14px">Volvé al chat de WhatsApp para terminar la compra.</p>
</div></body></html>""",
        headers=[("Content-Type", "text/html; charset=utf-8")],
    )


class RapitechWhatsappSeatPicker(http.Controller):
    @http.route("/my/bus/seats/<int:trip_id>", type="http", auth="public", methods=["GET"], csrf=False)
    def seat_picker(self, trip_id, token=None, **_):
        """Pantalla de elección de asiento. Token obligatorio."""
        try:
            payload, wap = _verify_token(token)
        except UserError as error:
            return _render_error(str(error))
        if int(payload.get("trip_id") or 0) != int(trip_id):
            return _render_error("Token no corresponde a este viaje.")
        # Pasamos el token al renderer para los hidden fields del POST.
        payload = dict(payload)
        payload["_token"] = token
        return _render_picker(trip_id, payload, wap)

    @http.route("/my/bus/seats/<int:trip_id>/select", type="http", auth="public", methods=["POST"], csrf=False)
    def seat_select(self, trip_id, token=None, seat_code=None, floor=None, **_):
        """Confirma elección: escribe `pax_seat_code` en el estado y
        responde HTML con confirmación."""
        try:
            payload, wap = _verify_token(token)
        except UserError as error:
            return _render_error(str(error))
        if int(payload.get("trip_id") or 0) != int(trip_id):
            return _render_error("Token no corresponde a este viaje.")
        seat_code = (seat_code or "").strip()
        if not seat_code:
            return _render_error("Falta el código de asiento.")
        try:
            floor_num = int(floor or 0) or int(payload.get("floor_preference") or 1)
        except (TypeError, ValueError):
            floor_num = 1
        # Persistencia en la conversation_state del cliente.
        remote_jid = payload.get("remote_jid") or ""
        if remote_jid and wap and wap.company_id:
            State = request.env["rapitech.whatsapp.conversation.state"].sudo()
            state = State.search(
                [
                    ("company_id", "=", wap.company_id.id),
                    ("remote_jid", "=", remote_jid),
                ],
                limit=1,
            )
            if state:
                Dispatch = request.env["rapitech.whatsapp.dispatch"].sudo()
                Dispatch._wa_apply_explicit_slot_writes(
                    state,
                    {
                        "pax_seat_code": seat_code,
                        "pax_floor_preference": floor_num,
                    },
                )
            else:
                _logger.info("seat_picker: state no encontrado jid=%s", remote_jid)
        return _render_confirmation(seat_code, floor_num)
