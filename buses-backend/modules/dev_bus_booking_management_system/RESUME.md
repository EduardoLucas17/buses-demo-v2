# Bus Booking Management System | Bus Ticket Reservation

## Purpose

Bus Booking Management Website Booking Website Booking Management Advance Bus Booking Online Bus Booking Bus Seat Reservation Management Bus Ticket Booking Management Bus Ticket Reservation

## Models

- `account.payment` — extiende en `models/account_payment.py`.
- `bus.amenities` — define en `models/bus_amenities.py`.
- `mail.thread.cc` — extiende en `models/bus_amenities.py`.
- `mail.activity.mixin` — extiende en `models/bus_amenities.py`.
- `bus.droping.point` — define en `models/bus_point.py`.
- `bus.point` — define en `models/bus_point.py`.
- `mail.thread` — extiende en `models/bus_point.py`.
- `mail.activity.mixin` — extiende en `models/bus_point.py`.
- `bus.type` — extiende en `models/bus_portal_layout.py`.
- `bus.seat.layout` — extiende en `models/bus_seat_layout.py`.
- `bus.seatmap.template` — define en `models/bus_seatmap_template.py`.
- `mail.thread` — extiende en `models/bus_seatmap_template.py`.
- `mail.activity.mixin` — extiende en `models/bus_seatmap_template.py`.
- `bus.seatmap.template.cell` — define en `models/bus_seatmap_template.py`.
- `bus.type` — define en `models/bus_type.py`.
- `mail.thread` — extiende en `models/bus_type.py`.
- `mail.activity.mixin` — extiende en `models/bus_type.py`.
- `bus.seat.layout` — define en `models/bus_type.py`.
- `cancel.ticket.history` — define en `models/cancel_ticket_history.py`.
- `bus.cancellation.policy` — define en `models/cancellation_Policy.py`.
- `fleet.vehicle` — extiende en `models/fleet_vehicle.py`.
- `dev.image.gallery` — define en `models/image_gallery.py`.
- `rapitech.kiosk.seat.hold` — define en `models/rapitech_kiosk_seat_hold.py`.
- `rapitech.kiosk.seat.hold.line` — define en `models/rapitech_kiosk_seat_hold.py`.
- `rapitech.kiosk.service` — define en `models/rapitech_kiosk_service.py`.
- `rapitech.kiosk.service` — extiende en `models/rapitech_kiosk_whatsapp_yape.py`.
- `res.company` — extiende en `models/res_config.py`.
- `res.config.settings` — extiende en `models/res_config.py`.
- `res.company` — extiende en `models/res_config_settings.py`.
- `res.config.settings` — extiende en `models/res_config_settings.py`.
- `route.route` — define en `models/route_route.py`.
- `mail.thread` — extiende en `models/route_route.py`.
- `mail.activity.mixin` — extiende en `models/route_route.py`.
- `route.line` — define en `models/route_route.py`.
- `route.seat.fare` — define en `models/route_seat_pricing.py`.
- `route.line` — extiende en `models/route_seat_pricing.py`.
- `textlocal.sms.history` — define en `models/text_message_history.py`.
- `textlocal.sms.template` — define en `models/text_message_template.py`.
- `textlocal.sms` — define en `models/textlocal_integration.py`.
- `trip.booking.line` — define en `models/trip_booking_line.py`.
- `trip.booking.line` — extiende en `models/trip_booking_line_kiosk.py`.
- `trip.information` — define en `models/trip_information.py`.
- `trip.information` — extiende en `models/trip_information_kiosk.py`.
- `bus.whatsapp.template` — define en `models/whatsapp_template.py`.
- `mail.thread` — extiende en `models/whatsapp_template.py`.
- `mail.activity.mixin` — extiende en `models/whatsapp_template.py`.

## Dependencies

- `mail`
- `fleet`
- `account`
- `website`
- `portal`

## Tests

- `tests/test_dev_bus_booking_management_system.py` — smoke test placeholder. Reemplazar por tests reales del módulo.
