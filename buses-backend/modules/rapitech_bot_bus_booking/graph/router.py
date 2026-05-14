# -*- coding: utf-8 -*-
"""Router determinístico — decide el próximo nodo SOLO leyendo state.

Esta función es 100% Python, NO invoca LLM. Eso elimina los loops de
reconfirmación porque una vez que un slot está completo, NUNCA volvemos
a su nodo de captura (a menos que el cliente explícitamente pivotee y
limpie el slot vía un nodo dedicado).

Reglas:
1. Mirar slots en orden de dependencia (origen → destino → fecha → ...).
2. Devolver el primer nodo con slot vacío.
3. Si todo está completo → SUMMARY_VERIFIER → CHOOSE_PAYMENT_METHOD.
4. Errores graves → NEEDS_HUMAN.
"""

from __future__ import annotations

from .state import BookingState, NodeName, passengers_as_models


def route(state: BookingState) -> NodeName:
    """Devuelve el próximo nodo a ejecutar.

    El orden refleja la secuencia obligatoria del flujo de compra:
    1. Datos básicos del viaje (origen, destino, fecha).
    2. Resolución de viaje específico (search → terminal disambig → trip pick).
    3. Cantidad de pasajeros + piso.
    4. Imagen del plano + selección de asientos.
    5. Datos por pasajero (DNI loop).
    6. Contacto (email + celular).
    7. Validación final + pago.
    """
    if state.get("needs_human"):
        return "NEEDS_HUMAN"

    if (state.get("error_count") or 0) > 5:
        return "NEEDS_HUMAN"

    # ---- Modo INQUIRY (consulta sin compra) ----
    # El cliente pregunta disponibilidad/precios sin querer reservar
    # todavía. Atendemos en INQUIRY y NO avanzamos al flujo de compra
    # hasta que confirme purchase_intent (INTAKE resetea inquiry_mode).
    if state.get("inquiry_mode"):
        return "INQUIRY"

    # ---- Datos del viaje ----
    if not state.get("origin_city"):
        return "COLLECT_ORIGIN_CITY"
    if not state.get("destination_city"):
        return "COLLECT_DESTINATION_CITY"
    if not state.get("travel_date"):
        return "COLLECT_DATE"

    # ---- Resolver el viaje específico ----
    if not state.get("trip_id"):
        # Disambig PRIMERO: si search_trips ya descubrió que hay múltiples
        # terminales, atendemos esa elección antes de re-buscar. Sin esto
        # el router cae en bucle SEARCH_TRIPS → SEARCH_TRIPS.
        if state.get("has_multiple_origin_terminals") and not state.get("origin_terminal"):
            return "DISAMBIG_TERMINAL_ORIGIN"
        if state.get("has_multiple_dest_terminals") and not state.get("destination_terminal"):
            return "DISAMBIG_TERMINAL_DEST"
        # >1 viaje en la fecha → cliente elige horario.
        if state.get("trip_options"):
            return "PICK_TRIP"
        # Primera búsqueda con los datos disponibles.
        return "SEARCH_TRIPS"

    # ---- Cantidad + piso ----
    if not state.get("passenger_count"):
        return "COLLECT_PAX_COUNT"
    if not state.get("floor_preference"):
        return "COLLECT_FLOOR"

    # ---- Imagen del plano ----
    if not state.get("seat_map_sent"):
        return "SHOW_SEAT_MAP"

    # ---- Asientos ----
    pax = passengers_as_models(state)
    pcount = int(state.get("passenger_count") or 0)
    # Asegurar que la lista tenga el largo correcto.
    while len(pax) < pcount:
        from .state import Passenger

        pax.append(Passenger(seq=len(pax) + 1))
    if any(not p.seat_code for p in pax[:pcount]):
        return "COLLECT_SEATS"

    # ---- DNI loop por pasajero ----
    for _i, p in enumerate(pax[:pcount]):
        if not p.dni:
            return "PAX_LOOP_DNI"
        if not p.name_complete:
            # DNI presente pero nombres no — falta lookup o confirmación.
            if p.name_source is None:
                return "PAX_LOOP_LOOKUP"
            return "PAX_LOOP_CONFIRM_NAME"
        # Nombre completo pero aún no ratificado por el cliente
        # (vino de partner/booking/migo automáticamente).
        if not p.name_confirmed:
            return "PAX_LOOP_CONFIRM_NAME"

    # ---- Contacto global ----
    if not state.get("email"):
        return "COLLECT_EMAIL"
    if not state.get("cellphone_confirmed"):
        return "CONFIRM_CELLPHONE"

    # ---- Verificación + pago ----
    # SUMMARY_VERIFIER corre UNA vez (idempotente): valida state package
    # y deja `verifier_passed=True`. Después de eso, router va directo a
    # CHOOSE_PAYMENT_METHOD para no caer en bucle.
    if not state.get("verifier_passed"):
        return "SUMMARY_VERIFIER"
    if not state.get("payment_method"):
        return "CHOOSE_PAYMENT_METHOD"

    if state.get("payment_method") == "yape":
        if state.get("booking_code"):
            return "COMPLETE"
        # Confirmar número Yape antes de pedir OTP.
        if not state.get("yape_phone_confirmed"):
            return "CONFIRM_YAPE_PHONE"
        # Capturar OTP de la app Yape.
        if not state.get("yape_otp"):
            return "COLLECT_OTP"
        # OTP capturado → cobrar via MP + bus_sell.
        return "CREATE_BOOKING"

    if state.get("payment_method") == "card":
        if state.get("booking_code"):
            return "COMPLETE"
        # Si todavía no enviamos URL → CARD_CHECKOUT_URL.
        if not state.get("payment_link_url"):
            return "CARD_CHECKOUT_URL"
        # URL enviada y esperando webhook — re-enviamos URL al cliente.
        return "CARD_CHECKOUT_URL"

    # ---- Booking creado ----
    if state.get("booking_code"):
        return "COMPLETE"

    return "CREATE_BOOKING"
