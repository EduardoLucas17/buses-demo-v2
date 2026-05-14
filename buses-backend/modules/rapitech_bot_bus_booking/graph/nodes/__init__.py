# -*- coding: utf-8 -*-
"""
Nodos del grafo bus_booking.

23 nodos del flujo, 1 archivo cada uno. ``NODE_HANDLERS`` es el
diccionario que el AbstractModel ``rapitech.bot.bus_booking`` registra
en LangGraph.

Estado de migración (F-ARCH.3):

- F-ARCH.3.a (current): estructura inicial, NODE_HANDLERS vacío.
- F-ARCH.3.d1: + intake, collect_origin, collect_destination, collect_date.
- F-ARCH.3.d2: + inquiry, search_trips, collect_pax_count, collect_floor.
- F-ARCH.3.d3: + show_seat_map, collect_seats.
- F-ARCH.3.d4: + pax_loop_dni, pax_loop_lookup, pax_loop_confirm_name.
- F-ARCH.3.d5: + collect_email, confirm_cellphone, summary_verifier.
- F-ARCH.3.d6: + choose_payment, confirm_yape_phone, yape_instructions,
  collect_otp, card_checkout_url.
- F-ARCH.3.d7: + create_booking.
- F-ARCH.3.d8: + complete, needs_human.

Mientras la migración progresa, ``rapitech_whatsapp_memory.graph.nodes``
sigue siendo el origen autoritativo. Al final F-ARCH.3.f, los nodos
viejos quedan como shim re-export.
"""

from .card_checkout_url import card_checkout_url
from .choose_payment import choose_payment_method
from .collect_date import collect_date
from .collect_destination import collect_destination_city
from .collect_email import collect_email
from .collect_floor import collect_floor
from .collect_origin import collect_origin_city
from .collect_pax_count import collect_pax_count
from .collect_seats import collect_seats
from .complete import complete_node
from .confirm_cellphone import confirm_cellphone
from .confirm_yape_phone import confirm_yape_phone
from .create_booking import create_booking
from .disambig_terminal import (
    disambig_terminal_dest,
    disambig_terminal_origin,
)
from .inquiry import inquiry
from .intake import intake
from .needs_human import needs_human_node
from .pax_loop_confirm_name import pax_loop_confirm_name
from .pax_loop_dni import pax_loop_dni
from .pax_loop_lookup import pax_loop_lookup
from .pick_trip import pick_trip
from .search_trips import search_trips
from .show_seat_map import show_seat_map
from .summary_verifier import summary_verifier
from .yape_instructions import yape_instructions_or_otp

NODE_HANDLERS: dict = {
    "INTAKE": intake,
    "COLLECT_ORIGIN_CITY": collect_origin_city,
    "COLLECT_DESTINATION_CITY": collect_destination_city,
    "COLLECT_DATE": collect_date,
    "INQUIRY": inquiry,
    "SEARCH_TRIPS": search_trips,
    "COLLECT_PAX_COUNT": collect_pax_count,
    "COLLECT_FLOOR": collect_floor,
    "DISAMBIG_TERMINAL_ORIGIN": disambig_terminal_origin,
    "DISAMBIG_TERMINAL_DEST": disambig_terminal_dest,
    "PICK_TRIP": pick_trip,
    "SHOW_SEAT_MAP": show_seat_map,
    "COLLECT_SEATS": collect_seats,
    "PAX_LOOP_DNI": pax_loop_dni,
    "PAX_LOOP_LOOKUP": pax_loop_lookup,
    "PAX_LOOP_CONFIRM_NAME": pax_loop_confirm_name,
    "COLLECT_EMAIL": collect_email,
    "CONFIRM_CELLPHONE": confirm_cellphone,
    "SUMMARY_VERIFIER": summary_verifier,
    "CHOOSE_PAYMENT_METHOD": choose_payment_method,
    "CONFIRM_YAPE_PHONE": confirm_yape_phone,
    "YAPE_INSTRUCTIONS": yape_instructions_or_otp,
    "COLLECT_OTP": yape_instructions_or_otp,
    "CARD_CHECKOUT_URL": card_checkout_url,
    "CREATE_BOOKING": create_booking,
    "COMPLETE": complete_node,
    "NEEDS_HUMAN": needs_human_node,
}
