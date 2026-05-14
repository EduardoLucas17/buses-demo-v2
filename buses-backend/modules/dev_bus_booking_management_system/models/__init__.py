# -*- coding: utf-8 -*-

# noqa: I001 — orden NO alfabético intencional: bus_type DEBE importarse antes
# que bus_portal_layout y bus_seat_layout (define los modelos `bus.type` y
# `bus.seat.layout` que los otros extienden con `_inherit`).
# fmt: off
from . import (  # noqa: I001
    account_payment,
    bus_amenities,
    bus_point,
    bus_type,
    bus_portal_layout,
    bus_seat_layout,
    bus_seatmap_template,
    cancel_ticket_history,
    cancellation_Policy,
    fleet_vehicle,
    image_gallery,
    rapitech_kiosk_seat_hold,
    rapitech_kiosk_service,
    rapitech_kiosk_whatsapp_yape,
    res_config,
    res_config_settings,
    route_route,
    route_seat_pricing,
    text_message_history,
    text_message_template,
    textlocal_integration,
    trip_booking_line,
    trip_booking_line_kiosk,
    trip_information,
    trip_information_kiosk,
    whatsapp_template,
)
