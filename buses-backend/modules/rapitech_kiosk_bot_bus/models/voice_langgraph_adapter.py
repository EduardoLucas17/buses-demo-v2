# -*- coding: utf-8 -*-
"""Adapter LangGraph → Voice planner del kiosko.

El kiosko táctil tiene un voice planner que recibe transcripciones y
devuelve `{message, actions[]}` donde `actions` son `VoiceAction[]` que
el frontend React ejecuta (set_screen, set_origin_search, mark_seat,
etc).

Reusamos el mismo ``BookingState`` + grafo del dominio ``bus_booking``
via ``rapitech.bot.kiosk.bus.invoke()``. La diferencia: en lugar de
mandar ``last_outbound`` por chat, computamos el delta del state vs
el snapshot previo y mapeamos cada cambio a una ``VoiceAction``.

Beneficios:
- Una sola FSM mantenida (vs duplicar lógica entre WhatsApp y kiosk).
- Validators/lookup compartidos (DNI cascada, terminal canonical).
- Voice planner queda libre de loops igual que WhatsApp.

Activación: feature flag `ir.config_parameter` `rapitech.kiosk_voice.use_langgraph`
(default `'false'`). Cuando está `'true'`, el endpoint
`/rapitech/kiosk/voice/plan` enruta acá.
"""

from __future__ import annotations

import logging

from odoo import api, models

_logger = logging.getLogger(__name__)


# Step → screen válido del frontend (voicePlanTypes.ts).
# Solo se emite `set_screen` cuando el step CAMBIA en este turno
# y el nuevo step está mapeado a un screen conocido por el kiosk.
_STEP_TO_SCREEN = {
    "COLLECT_ORIGIN_CITY": "SEARCH",
    "COLLECT_DESTINATION_CITY": "SEARCH",
    "DISAMBIG_TERMINAL_ORIGIN": "TERMINAL_SELECT",
    "DISAMBIG_TERMINAL_DEST": "TERMINAL_SELECT",
    "COLLECT_DATE": "TERMINAL_SELECT",
    "SEARCH_TRIPS": "BUS_LISTING",
    "PICK_TRIP": "BUS_LISTING",
    "COLLECT_PAX_COUNT": None,
    "COLLECT_FLOOR": "SEAT_SELECTION",
    "SHOW_SEAT_MAP": "SEAT_SELECTION",
    "COLLECT_SEATS": "SEAT_SELECTION",
    "PAX_LOOP_DNI": "PASSENGER_DATA",
    "PAX_LOOP_LOOKUP": "PASSENGER_DATA",
    "PAX_LOOP_CONFIRM_NAME": "PASSENGER_DATA",
    "COLLECT_EMAIL": "PAYMENT",
    "CONFIRM_CELLPHONE": "PAYMENT",
    "CHOOSE_PAYMENT_METHOD": "PAYMENT",
    "YAPE_INSTRUCTIONS": "PAYMENT",
    "COLLECT_OTP": "PAYMENT",
    "CREATE_BOOKING": "PAYMENT",
    "COMPLETE": None,
    "NEEDS_HUMAN": None,
}

# Pantallas donde aplicar brevedad extrema TTS (≤ 22 palabras).
_TTS_BREVITY_SCREENS = frozenset({
    "SEARCH", "TERMINAL_SELECT", "BUS_LISTING",
    "SEAT_SELECTION", "PASSENGER_DATA",
})

# Frases WhatsApp que deben reemplazarse para TTS de kiosk.
_TTS_FIXES = [
    ("¿Cuál es tu DNI?", "Escanea el DNI por la parte de atrás en el lector del kiosco."),
    ("¿Cuál es tu número de DNI?", "Escanea el DNI por el reverso en el lector del kiosco."),
    ("dime tu DNI", "escanea tu DNI en el lector"),
    ("dicta tu DNI", "escanea tu DNI en el lector"),
    ("ingresa tu DNI", "escanea tu DNI en el lector"),
    ("¿Cuál es tu nombre", "Confirma tu nombre en pantalla,"),
    ("¿Cómo te llamas", "Confirma tu nombre en pantalla,"),
]


class RapitechKioskVoiceLanggraphAdapter(models.AbstractModel):
    _name = "rapitech.kiosk.voice.langgraph.adapter"
    _description = "Adapter LangGraph para voice planner del kiosko"

    @api.model
    def is_enabled(self):
        """Lee la flag global del config parameter."""
        param = (
            self.env["ir.config_parameter"]
            .sudo()
            .get_param(
                "rapitech.kiosk_voice.use_langgraph",
                "false",
            )
        )
        return str(param).strip().lower() in ("1", "true", "yes", "sí", "si")

    @api.model
    def plan_voice_turn(self, transcript, context_json, session_id, **_):
        """Punto de entrada — invoca grafo y mapea state delta → actions.

        Args:
            transcript: texto transcripto del usuario.
            context_json: JSON con info del kiosko (voiceSession,
                screen actual, etc.).
            session_id: identifica la conversación. Se usa como
                ``thread_id`` del checkpointer.

        Returns:
            dict ``{message: str, actions: list[dict]}`` para el frontend.
        """
        import json

        Bot = self.env["rapitech.bot.kiosk.bus"]
        sid = session_id or "kiosk-voice-default"
        thread_id = f"kiosk:unknown:{sid}"

        # Extraer voiceSession del context_json para TTS post-proceso.
        ctx = {}
        try:
            ctx = json.loads(context_json or "{}")
        except (json.JSONDecodeError, TypeError):
            pass
        voice_session = ctx.get("voiceSession") or {}
        moqi_introduced = bool(voice_session.get("moqiAlreadyIntroduced"))
        kiosk_screen = (ctx.get("screen") or "").strip()

        before = Bot._get_snapshot(thread_id)

        try:
            after = Bot.invoke(
                transcript,
                state_extra={
                    "session_uuid": sid,
                },
                config_extra={"recursion_limit": 30},
            )
        except Exception as error:
            _logger.exception("LangGraph invoke falló (voice): %s", error)
            return {
                "message": "Disculpa, tuve un problema procesando.",
                "actions": [],
            }

        actions = self._compute_actions(before, after)
        raw_message = (after.get("last_outbound") or "").strip()
        new_step = after.get("current_step") or ""
        message = self._adapt_message_for_tts(
            raw_message,
            current_step=new_step,
            moqi_introduced=moqi_introduced,
            kiosk_screen=kiosk_screen,
        )
        return {
            "message": message,
            "actions": actions,
        }

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _parse_iso_date(iso_str):
        """Convierte ``YYYY-MM-DD`` → (day, monthIndex 0-based)."""
        if not iso_str:
            return None, None
        parts = str(iso_str).strip().split("-")
        if len(parts) >= 3:
            try:
                return int(parts[2]), int(parts[1]) - 1
            except (ValueError, TypeError):
                pass
        return None, None

    @api.model
    def _adapt_message_for_tts(
        self,
        message,
        current_step="",
        moqi_introduced=False,
        kiosk_screen="",
    ):
        """Post-procesa el ``last_outbound`` de LangGraph para que suene
        natural en TTS (brevedad, sin markdown residual, sin pedir dictar
        DNI, sin repetir presentación)."""
        text = (message or "").strip()
        if not text:
            return ""

        # 1. Si el usuario ya conoce a Rumi, eliminar autopresentación.
        if moqi_introduced:
            import re
            text = re.sub(
                r"\b(soy|me llamo|yo soy)\s+(Rumi|Moqi|Sofi|Sofia)\b[^.]*\.?\s*",
                "",
                text,
                flags=re.IGNORECASE,
            ).strip()

        # 2. Reemplazar frases WhatsApp-inapropiadas para TTS kiosk.
        for pattern, replacement in _TTS_FIXES:
            if pattern.lower() in text.lower():
                text = replacement
                break

        # 3. Brevedad extrema: truncar a ~25 palabras salvo en PAYMENT.
        step_screen = _STEP_TO_SCREEN.get(current_step)
        if step_screen and step_screen in _TTS_BREVITY_SCREENS:
            words = text.split()
            if len(words) > 25:
                text = " ".join(words[:22]) + "."

        # 4. Si el mensaje es muy largo incluso en PAYMENT, acotar.
        if len(text) > 380:
            text = text[:377].rsplit(" ", 1)[0] + "."

        return text.strip()

    @api.model
    def _compute_actions(self, before, after):
        """Diff state → VoiceAction[] con tipos y payloads válidos
        según ``voicePlanTypes.ts`` del frontend React.

        Produce acciones que el ``voiceActionHandlerRegistry`` del
        kiosk puede ejecutar directamente.
        """
        actions = []
        # Helpers para evitar ruido.
        _get = lambda d, k: (d or {}).get(k)

        # ── 1. Origen ──
        new_city_o = _get(after, "origin_city")
        old_city_o = _get(before, "origin_city")
        new_term_o = _get(after, "origin_terminal")
        old_term_o = _get(before, "origin_terminal")
        if new_city_o and new_city_o != old_city_o:
            actions.append({"type": "set_origin", "city": str(new_city_o)})
        elif new_term_o and new_term_o != old_term_o:
            actions.append({"type": "set_origin", "city": str(new_term_o)})

        # ── 2. Destino ──
        new_city_d = _get(after, "destination_city")
        old_city_d = _get(before, "destination_city")
        new_term_d = _get(after, "destination_terminal")
        old_term_d = _get(before, "destination_terminal")
        if new_city_d and new_city_d != old_city_d:
            actions.append({"type": "set_destination", "city": str(new_city_d)})
        elif new_term_d and new_term_d != old_term_d:
            actions.append({"type": "set_destination", "city": str(new_term_d)})

        # ── 3. Fecha ──
        new_date = _get(after, "travel_date")
        old_date = _get(before, "travel_date")
        if new_date and new_date != old_date:
            day, month_idx = self._parse_iso_date(new_date)
            if day is not None:
                actions.append({
                    "type": "set_departure_date",
                    "day": day,
                    "monthIndex": month_idx,
                })

        # ── 4. Búsqueda de servicios ──
        new_trips = _get(after, "trip_options") or []
        old_trips = _get(before, "trip_options") or []
        if new_trips and new_trips != old_trips:
            actions.append({"type": "run_service_search"})

        # ── 5. Cambio de pantalla ──
        new_step = _get(after, "current_step")
        old_step = _get(before, "current_step")
        if new_step and new_step != old_step:
            screen = _STEP_TO_SCREEN.get(new_step)
            if screen:
                actions.append({"type": "set_screen", "screen": screen})

        # ── 6. Asientos ──
        new_floor = _get(after, "floor_preference")
        old_floor = _get(before, "floor_preference")
        new_pax = _get(after, "passengers") or []
        pax_count = len(new_pax) or (_get(after, "passenger_count") or 1)

        has_seat_change = False
        old_pax = _get(before, "passengers") or []
        old_seats = {p.get("seq"): p.get("seat_code") for p in old_pax if isinstance(p, dict)}
        for p in new_pax:
            if not isinstance(p, dict):
                continue
            ns_ = p.get("seat_code")
            os_ = old_seats.get(p.get("seq"))
            if ns_ and ns_ != os_:
                has_seat_change = True
                break

        if new_floor and new_floor != old_floor:
            actions.append({
                "type": "select_seats_by_preference",
                "floor": int(new_floor),
                "count": min(pax_count, 5),
                "preference": "any",
            })
        elif has_seat_change and not (new_floor and new_floor != old_floor):
            actions.append({
                "type": "select_first_available_seats",
                "count": min(pax_count, 5),
            })

        # ── 7. Método de pago ──
        new_pm = _get(after, "payment_method")
        old_pm = _get(before, "payment_method")
        if new_pm and new_pm != old_pm:
            pm = str(new_pm).lower()
            if pm == "yape":
                actions.append({"type": "open_yape_modal"})
            elif pm == "card":
                actions.append({"type": "open_card_payment"})

        # ── 8. Booking confirmado ──
        if _get(after, "booking_code") and not _get(before, "booking_code"):
            actions.append({"type": "go_to_payment"})

        return actions
