# -*- coding: utf-8 -*-
"""Schema tipado del estado de la conversación.

Diseño:
- `BookingState` es el TypedDict principal (LangGraph friendly).
- `Passenger` es Pydantic v2 — validación al construir.
- Los slots se agrupan por etapa: viaje, multi-pax, contacto, pago.
- `current_step` es EXPLÍCITO. El router lo lee, no lo infiere.
- Cada slot tiene un default sentinel (`None`, `[]`, `False`) para que el
  router pueda detectar "vacío" sin ambigüedad.

Diferencia con `slots_json` viejo:
- Antes: dict libre, set_slot whitelist, merge_patch conservativo.
- Ahora: schema fijo, validación Pydantic, reducers determinísticos.
"""

from __future__ import annotations

from operator import add
from typing import Annotated, Literal, TypedDict

from pydantic import BaseModel, ConfigDict, Field

NameSource = Literal["partner", "booking", "migo", "user"]
PaymentMethod = Literal["yape", "card", "pending"]
EmailSource = Literal["partner", "user_typed"]


# ---------------------------------------------------------------------------
# Pasajero
# ---------------------------------------------------------------------------


class Passenger(BaseModel):
    """Datos de un pasajero individual. Validados al construir."""

    model_config = ConfigDict(extra="forbid", validate_assignment=True)

    seq: int = Field(..., ge=1, description="Posición 1-indexed en la reserva.")
    dni: str | None = Field(None, pattern=r"^\d{8}$", description="DNI Perú 8 dígitos.")
    first_name: str | None = None
    paternal_surname: str | None = None
    maternal_surname: str | None = None
    name_source: NameSource | None = None
    name_confirmed: bool = Field(
        False,
        description=(
            "True cuando el cliente confirmó/proveyó el nombre actual. "
            "False cuando viene de lookup automático (partner/booking/"
            "migo) y aún no fue ratificado."
        ),
    )
    seat_code: str | None = None
    floor: int | None = Field(None, ge=1, le=2)

    @property
    def full_name(self) -> str:
        parts = [self.first_name, self.paternal_surname, self.maternal_surname]
        return " ".join(p for p in parts if p).strip()

    @property
    def name_complete(self) -> bool:
        return bool(self.first_name and self.paternal_surname)

    @property
    def is_ready(self) -> bool:
        """Pasajero listo para incluir en booking."""
        return bool(self.dni and self.name_complete and self.seat_code)


# ---------------------------------------------------------------------------
# Steps enum (string literals, evita imports circulares)
# ---------------------------------------------------------------------------

NodeName = Literal[
    "INTAKE",
    "INQUIRY",
    "CONFIRM_YAPE_PHONE",
    "CARD_CHECKOUT_URL",
    "COLLECT_ORIGIN_CITY",
    "COLLECT_DESTINATION_CITY",
    "COLLECT_DATE",
    "SEARCH_TRIPS",
    "DISAMBIG_TERMINAL_ORIGIN",
    "DISAMBIG_TERMINAL_DEST",
    "PICK_TRIP",
    "COLLECT_PAX_COUNT",
    "COLLECT_FLOOR",
    "SHOW_SEAT_MAP",
    "COLLECT_SEATS",
    "PAX_LOOP_DNI",
    "PAX_LOOP_LOOKUP",
    "PAX_LOOP_CONFIRM_NAME",
    "COLLECT_EMAIL",
    "CONFIRM_CELLPHONE",
    "SUMMARY_VERIFIER",
    "CHOOSE_PAYMENT_METHOD",
    "YAPE_INSTRUCTIONS",
    "COLLECT_OTP",
    "CREATE_BOOKING",
    "COMPLETE",
    "NEEDS_HUMAN",
]


# ---------------------------------------------------------------------------
# Estado principal
# ---------------------------------------------------------------------------


class BookingState(TypedDict, total=False):
    """Estado completo de la conversación.

    `total=False` permite que cualquier campo esté ausente al inicio. El
    router maneja eso devolviendo el primer nodo con slot vacío.

    `messages` usa `Annotated[list, add]` para que LangGraph haga merge
    automático (append). Los demás campos se sobreescriben por nodo.
    """

    # ----- I/O por turno -----
    last_inbound: str  # mensaje crudo del cliente, este turno
    last_outbound: str  # texto a enviar al cliente al final del turno
    attachments: list[dict]  # [{type: 'image', bytes: ..., caption: ...}]
    messages: Annotated[list[dict], add]  # historial reciente para LLM

    # ----- Identidad / canal -----
    company_id: int
    remote_jid: str  # thread_id en LangGraph

    # ----- Viaje -----
    origin_city: str | None
    origin_terminal: str | None
    destination_city: str | None
    destination_terminal: str | None
    travel_date: str | None  # ISO YYYY-MM-DD
    trip_id: int | None
    trip_price_pen: float | None  # precio per-pasajero del viaje resuelto
    trip_options: list[dict]  # cuando >1 viaje en la fecha
    has_multiple_origin_terminals: bool
    has_multiple_dest_terminals: bool
    # Lista de terminales que el bot acaba de ofrecer al usuario.
    # El INTAKE las usa como contexto para resolver hints como
    # "el terrestre" o "la segunda opción".
    last_offered_origin_terminals: list[str]
    last_offered_dest_terminals: list[str]
    # Modo "consulta" — cliente solo pregunta disponibilidad/precios
    # sin querer comprar todavía. INQUIRY responde breve y NO avanza
    # al disambig de terminales ni captura datos personales.
    inquiry_mode: bool

    # ----- Multi-pasajero -----
    passenger_count: int | None
    passengers: list[dict]  # serializable; usar Passenger.model_validate
    current_pax_index: int

    # ----- Asientos -----
    floor_preference: int | None  # 1 o 2 (puede ser per-pax en futuro)
    seat_map_sent: bool  # ya mostramos el plano de este piso

    # ----- Contacto (globales por reserva) -----
    email: str | None
    email_source: EmailSource | None
    cellphone_jid_raw: str  # crudo del JID
    cellphone: str | None  # confirmado
    cellphone_confirmed: bool

    # ----- Pago -----
    payment_method: PaymentMethod | None
    hold_id: int | None
    booking_code: str | None
    yape_otp: str | None
    # Yape: número que el cliente confirmó usar para el cobro MP.
    # Default: state.cellphone. Puede pedir cambiar a otro.
    yape_phone: str | None
    yape_phone_confirmed: bool
    # Tarjeta: URL de checkout MP enviada al cliente. Bot espera webhook
    # de confirmación.
    payment_link_url: str | None
    payment_pending: bool
    # MP payment id (auditoría — útil para refund y reportes).
    mp_payment_id: str | None
    # MP external_reference (matching webhook ↔ conversación).
    mp_external_reference: str | None

    # ----- Meta / control -----
    current_step: NodeName | None
    needs_human: bool
    error_count: int  # para circuit breaker
    verifier_passed: bool  # SUMMARY_VERIFIER ya validó el state


def empty_state(company_id: int, remote_jid: str) -> BookingState:
    """Constructor del estado inicial."""
    return BookingState(
        last_inbound="",
        last_outbound="",
        attachments=[],
        messages=[],
        company_id=company_id,
        remote_jid=remote_jid,
        origin_city=None,
        origin_terminal=None,
        destination_city=None,
        destination_terminal=None,
        travel_date=None,
        trip_id=None,
        trip_price_pen=None,
        trip_options=[],
        has_multiple_origin_terminals=False,
        has_multiple_dest_terminals=False,
        passenger_count=None,
        passengers=[],
        current_pax_index=0,
        floor_preference=None,
        seat_map_sent=False,
        email=None,
        email_source=None,
        cellphone_jid_raw="",
        cellphone=None,
        cellphone_confirmed=False,
        payment_method=None,
        hold_id=None,
        booking_code=None,
        yape_otp=None,
        current_step=None,
        needs_human=False,
        error_count=0,
        verifier_passed=False,
    )


def passengers_as_models(state: BookingState) -> list[Passenger]:
    """Convierte la lista serializada `state['passengers']` a modelos
    Pydantic (para usar `.is_ready`, `.full_name`, etc).
    """
    raw = state.get("passengers") or []
    return [Passenger.model_validate(p) for p in raw if isinstance(p, dict)]


def passengers_to_dicts(passengers: list[Passenger]) -> list[dict]:
    """Inversa: usar antes de escribir en state."""
    return [p.model_dump(exclude_none=False) for p in passengers]
