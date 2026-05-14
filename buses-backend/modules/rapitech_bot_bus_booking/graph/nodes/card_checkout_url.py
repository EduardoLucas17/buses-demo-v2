# -*- coding: utf-8 -*-
"""
Nodo CARD_CHECKOUT_URL.

Genera URL de Mercado Pago Checkout Pro para pago con tarjeta.
Setea ``payment_link_url`` y ``payment_pending=True``. El bot
termina turn esperando el webhook MP que confirmará el pago y
disparará el envío de mensaje + voucher al cliente.

NOTA F-ARCH.5: este nodo NO aplica a kiosko (POS local). En kiosk
el router debe excluir CARD_CHECKOUT_URL — ``CHOOSE_PAYMENT_METHOD``
solo ofrece Yape o efectivo.
"""

from __future__ import annotations

import logging

from odoo.addons.rapitech_bot_engine.graph.output_renderer import (
    get_renderer,
)

from ..helpers import env_from_config
from ..helpers.format import compute_total_amount
from ..helpers.mp import mp_external_reference, mp_provider
from ..state import passengers_as_models

_logger = logging.getLogger(__name__)


def card_checkout_url(state, config):
    env = env_from_config(config)
    provider = mp_provider(env)
    if not provider:
        return {
            "needs_human": True,
            "last_outbound": "No tengo configurado el pago con tarjeta. Te paso con un asesor.",
            "current_step": "CARD_CHECKOUT_URL",
        }
    if state.get("payment_link_url"):
        # Reenviar URL si el cliente la perdió. Delegar al canal.
        renderer = get_renderer(config)
        if renderer is None:
            _logger.error("CARD_CHECKOUT_URL: sin renderer en config.")
            return {
                "last_outbound": f"Enlace de pago: {state['payment_link_url']}",
                "current_step": "CARD_CHECKOUT_URL",
            }
        try:
            return renderer.card_checkout_url(
                state,
                state["payment_link_url"],
            )
        except NotImplementedError:
            return {
                "needs_human": True,
                "last_outbound": "Este canal no soporta pago con tarjeta vía URL. Te paso con un asesor.",
                "current_step": "CARD_CHECKOUT_URL",
            }

    pax = passengers_as_models(state)
    pcount = int(state.get("passenger_count") or 1)
    payer_name = ""
    if pax and pax[0].full_name:
        payer_name = pax[0].full_name
    total_str = compute_total_amount(state)
    try:
        amount = float(total_str)
    except (TypeError, ValueError):
        amount = 0.0
    item_title = f"Pasajes {state.get('origin_city')} → {state.get('destination_city')} ({pcount}p)"
    ext_ref = mp_external_reference(state)
    try:
        url = provider.mercado_pago_whatsapp_checkout_pro_url(
            amount=amount,
            currency_name="PEN",
            external_reference=ext_ref,
            item_title=item_title,
            payer_email=state.get("email") or "",
            payer_name=payer_name,
        )
    except Exception as error:
        _logger.warning("card_checkout_url MP call: %s", error)
        return {
            "needs_human": True,
            "last_outbound": "No pude generar el enlace de pago. Te paso con un asesor.",
            "current_step": "CARD_CHECKOUT_URL",
        }

    if not url:
        return {
            "needs_human": True,
            "last_outbound": "No pude generar el enlace de pago. Te paso con un asesor.",
            "current_step": "CARD_CHECKOUT_URL",
        }

    base_update = {
        "payment_link_url": url,
        "payment_pending": True,
        "mp_external_reference": ext_ref,
    }
    # Delegar render al canal.
    renderer = get_renderer(config)
    if renderer is None:
        _logger.error("CARD_CHECKOUT_URL: sin renderer en config.")
        base_update.update(
            {
                "last_outbound": f"Enlace de pago: {url}",
                "current_step": "CARD_CHECKOUT_URL",
            }
        )
        return base_update
    try:
        render_update = renderer.card_checkout_url(state, url)
        base_update.update(render_update)
        return base_update
    except NotImplementedError:
        return {
            "needs_human": True,
            "last_outbound": "Este canal no soporta pago con tarjeta vía URL. Te paso con un asesor.",
            "current_step": "CARD_CHECKOUT_URL",
        }
