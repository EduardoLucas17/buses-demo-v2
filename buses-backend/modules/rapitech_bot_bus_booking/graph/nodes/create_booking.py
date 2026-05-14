# -*- coding: utf-8 -*-
"""
Nodo CREATE_BOOKING — emisión final del ticket.

Pasos:

1. Crea HOLD de asientos (15 min ttl).
2. Si ``payment_method='yape'``: cobra via
   ``mercado_pago_whatsapp_yape_create_payment`` con email + phone +
   otp.

   - ``rejected`` → reset método+otp + mensaje de rechazo.
   - ``approved`` → bus_sell. Si bus_sell falla → refund automático.

3. Si ``payment_method='card'``: se asume que el webhook MP ya
   confirmó el pago y este nodo se invoca para emitir el ticket
   (path alternativo del webhook handler).

Sandbox MP (CLAUDE.md regla #6): teléfonos ``111111111`` (rechazo)
y ``111111112`` (aprobación) fuerzan resultados determinísticos en
el provider sandbox.

NOTA F-ARCH.5: este nodo divergerá por canal. WhatsApp envía PDF
voucher como attachment; kiosk muestra QR en pantalla + imprime
local.
"""

from __future__ import annotations

import logging

from odoo.addons.rapitech_bot_engine.graph.output_renderer import (
    get_renderer,
)

from ..helpers import env_from_config
from ..helpers.format import (
    compute_total_amount,
    normalize_phone_for_mp,
)
from ..helpers.mp import mp_external_reference, mp_provider
from ..state import passengers_as_models
from ..templating import render

_logger = logging.getLogger(__name__)


def create_booking(state, config):
    env = env_from_config(config)
    if not env:
        return {"last_outbound": "Error de configuración.", "needs_human": True}
    pax = passengers_as_models(state)
    pcount = int(state.get("passenger_count") or 1)
    trip_id = state.get("trip_id")
    method = state.get("payment_method")
    if not trip_id or not all(p.is_ready for p in pax[:pcount]):
        return {
            "needs_human": True,
            "last_outbound": render("needs_human"),
            "current_step": "CREATE_BOOKING",
        }

    Service = env["rapitech.kiosk.service"].sudo()

    # 1. HOLD asientos.
    try:
        seat_codes = [p.seat_code for p in pax[:pcount]]
        hold_result = Service.bus_hold_create(
            int(trip_id),
            seat_codes,
            ttl_minutes=15,
        )
        hold_id = (hold_result or {}).get("hold_id")
        if not hold_id:
            raise RuntimeError("hold_id vacío")
    except Exception as error:
        _logger.exception("create_booking hold falló: %s", error)
        return {
            "needs_human": True,
            "last_outbound": render("needs_human"),
            "current_step": "CREATE_BOOKING",
        }

    # 2. Cobro Yape via Mercado Pago (si method='yape').
    mp_payment_id = None
    amount = 0.0
    if method == "yape":
        provider = mp_provider(env)
        if not provider:
            return {
                "needs_human": True,
                "last_outbound": "No tengo configurado el cobro Yape. Te paso con un asesor.",
                "current_step": "CREATE_BOOKING",
            }
        amount_str = compute_total_amount(state)
        try:
            amount = float(amount_str)
        except (TypeError, ValueError):
            amount = 0.0
        ext_ref = state.get("mp_external_reference") or mp_external_reference(state)
        phone_mp = normalize_phone_for_mp(
            state.get("yape_phone") or state.get("cellphone"),
        )
        try:
            mp_result = provider.mercado_pago_whatsapp_yape_create_payment(
                transaction_amount=amount,
                currency_name="PEN",
                payer_email=state.get("email") or "",
                phone_number=phone_mp,
                otp=state.get("yape_otp") or "",
                external_reference=ext_ref,
                description=(
                    f"Pasajes {state.get('origin_city')} → {state.get('destination_city')} ({state.get('travel_date')})"
                ),
            )
        except Exception as error:
            from odoo.exceptions import ValidationError as _ValidationError

            if isinstance(error, _ValidationError):
                detail = str(error.args[0] if error.args else error)[:200]
            else:
                _logger.exception("MP yape create_payment: %s", error)
                detail = "no pudimos contactar Mercado Pago"
            return {
                "last_outbound": render("payment_rejected", detail=detail),
                "payment_method": None,
                "yape_otp": None,
                "current_step": "CREATE_BOOKING",
            }
        mp_status = (mp_result or {}).get("status") or "error"
        mp_payment_id = (mp_result or {}).get("id")
        if mp_status != "approved":
            detail = (mp_result or {}).get("status_detail") or mp_status
            return {
                "last_outbound": render("payment_rejected", detail=detail),
                "payment_method": None,
                "yape_otp": None,
                "mp_payment_id": str(mp_payment_id or ""),
                "current_step": "CREATE_BOOKING",
            }

    # 3. bus_sell (cobro confirmado o card-via-webhook).
    try:
        passengers_payload = [
            {
                "seat_id": p.seat_code,
                "dni": p.dni,
                "nombre": p.first_name,
                "apellido_paterno": p.paternal_surname,
                "apellido_materno": p.maternal_surname,
                "email": state.get("email"),
                "cellphone": state.get("cellphone"),
            }
            for p in pax[:pcount]
        ]
        sell_result = Service.bus_sell(
            hold_id=int(hold_id),
            passengers=passengers_payload,
        )
        booking_code = (sell_result or {}).get("booking_code") or (sell_result or {}).get("ticket_number") or ""
        total = (sell_result or {}).get("total_amount") or (sell_result or {}).get("total") or 0
    except Exception as error:
        _logger.exception("bus_sell falló post-pago: %s", error)
        # Refund automático si ya cobramos via Yape.
        if mp_payment_id and method == "yape":
            try:
                provider = mp_provider(env)
                if provider:
                    provider.mercado_pago_whatsapp_yape_refund(
                        mp_payment_id,
                        None,
                    )
                    _logger.info("Refund automático MP id=%s", mp_payment_id)
            except Exception as refund_err:
                _logger.exception("refund automático falló: %s", refund_err)
                return {
                    "needs_human": True,
                    "last_outbound": "Hubo un error al emitir el ticket "
                    "y el refund también falló. Un "
                    "asesor te contactará.",
                    "current_step": "CREATE_BOOKING",
                }
        return {
            "needs_human": True,
            "last_outbound": "Hubo un error al emitir el ticket. Tu pago fue reembolsado."
            if mp_payment_id
            else "Hubo un error al emitir el ticket.",
            "current_step": "CREATE_BOOKING",
        }

    # 4. Registrar payment contable (si fue Yape).
    if method == "yape" and mp_payment_id:
        try:
            Service.whatsapp_yape_register_collected_payment(
                amount=amount,
                route_id=None,
                mercado_pago_payment_identifier=str(mp_payment_id),
                booking_reference=booking_code,
                payer_email=state.get("email") or "",
                trip_id=trip_id,
            )
        except Exception as error:
            _logger.warning("register_collected_payment: %s", error)

    # Delegar render del booking_complete al canal.
    base_update = {
        "hold_id": int(hold_id),
        "booking_code": booking_code,
        "mp_payment_id": str(mp_payment_id) if mp_payment_id else None,
    }
    renderer = get_renderer(config)
    if renderer is None:
        _logger.error("CREATE_BOOKING: sin renderer en config.")
        base_update["last_outbound"] = f"Reserva creada: {booking_code}. Total: S/ {total}."
        base_update["current_step"] = "COMPLETE"
        return base_update

    render_update = renderer.create_booking(
        state,
        booking_code,
        total,
        pax[:pcount],
    )
    base_update.update(render_update)
    return base_update
