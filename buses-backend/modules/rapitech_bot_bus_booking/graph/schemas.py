# -*- coding: utf-8 -*-
"""
Schemas Pydantic para extracción NLU del dominio bus_booking.

14 schemas agrupados por área:

- **Trip / mega-extractor**: ``JourneyExtraction``,
  ``RecommendationCategory``, ``BookingIntake``, ``DateExtraction``,
  ``PaxCountExtraction``, ``FloorExtraction``.
- **Passenger**: ``SeatsExtraction``, ``DniExtraction``,
  ``NameExtraction``, ``NameConfirmation``.
- **Contact + payment**: ``EmailExtraction``, ``PhoneExtraction``,
  ``PaymentMethodExtraction``, ``OtpExtraction``.

Cada schema:

- Subclase de ``pydantic.BaseModel`` (v2).
- Atributo de clase ``NLU_EXAMPLES``: tuplas ``(input, expected_dict)``
  para few-shot del system prompt.
- Validaciones ``Field(pattern=..., ge=..., le=...)`` cuando el dato
  es estructurado (DNI 8 dígitos, OTP 6 dígitos, pax 1-20, etc).

NO contiene lógica de extracción — eso vive en
``rapitech_bot_engine.graph.nlu.extract_with_retry``.
"""

from __future__ import annotations

from typing import ClassVar, Literal

from pydantic import BaseModel, Field

# ---------------------------------------------------------------------------
# Trip / mega-extractor
# ---------------------------------------------------------------------------


class JourneyExtraction(BaseModel):
    """Origen y destino del viaje extraídos en una sola pasada.

    Si el mensaje solo menciona uno de los dos, el otro queda None.
    Si el mensaje da ambos ("de X a Y", "X a Y"), devolvemos los dos
    para evitar segunda llamada al LLM en el siguiente nodo.
    """

    origin: str | None = Field(
        None,
        description=(
            "Ciudad o terminal de ORIGEN (de dónde sale el cliente). "
            'En frases como "de X a Y", "X a Y", "desde X hasta Y", '
            "el ORIGEN es X. Solo el lugar canónico, sin preposiciones."
        ),
    )
    destination: str | None = Field(
        None,
        description=(
            "Ciudad o terminal de DESTINO (a dónde va el cliente). "
            'En frases como "de X a Y", "X a Y", "desde X hasta Y", '
            "el DESTINO es Y. Solo el lugar canónico, sin preposiciones."
        ),
    )
    is_greeting: bool = Field(
        False,
        description=(
            "true si el mensaje es solo un saludo o expresión genérica "
            'sin información de viaje ("hola", "buenas", "buen día", '
            '"qué tal", "info", "necesito ayuda"). false si el mensaje '
            "menciona ciudades o detalles de viaje."
        ),
    )
    wants_options: bool = Field(
        False,
        description=(
            "true cuando el cliente pide ver opciones del catálogo "
            'antes de decidir ("qué ciudades tienen", "qué destinos '
            'hay", "a dónde viajan", "qué opciones tengo", "cuáles '
            'destinos desde Lima"). false si el mensaje da info '
            "concreta de viaje."
        ),
    )
    recommendation_query: str | None = Field(
        None,
        description=(
            "Texto de búsqueda cuando el cliente pide RECOMENDACIONES "
            'por categoría/preferencia ("playas del norte", "sierra", '
            '"selva", "shopping", "cultural", "playas baratas"). Copiar '
            "la frase de categoría tal cual la dijo el cliente. None si "
            "no hay query de recomendación."
        ),
    )

    NLU_EXAMPLES: ClassVar[list] = [
        # Saludos
        ("hola", {"is_greeting": True}),
        ("buenas", {"is_greeting": True}),
        ("buen día", {"is_greeting": True}),
        ("qué tal", {"is_greeting": True}),
        ("necesito info", {"is_greeting": True}),
        # Ciudades sueltas / parciales
        ("lima", {"origin": "Lima"}),
        ("a tacna", {"destination": "Tacna"}),
        ("quiero ir a tacna", {"destination": "Tacna"}),
        ("desde plaza norte", {"origin": "Plaza Norte"}),
        ("cusco", {"origin": "Cusco"}),
        # Origen + destino en una frase
        ("lima a tacna", {"origin": "Lima", "destination": "Tacna"}),
        ("hola quiero ir de lima a tacna", {"origin": "Lima", "destination": "Tacna"}),
        ("a tacna desde lima", {"origin": "Lima", "destination": "Tacna"}),
        ("desde plaza norte hasta collasuyo", {"origin": "Plaza Norte", "destination": "Collasuyo"}),
        # Pide opciones del catálogo
        ("qué ciudades tienen", {"wants_options": True}),
        ("qué destinos hay", {"wants_options": True}),
        ("a dónde viajan", {"wants_options": True}),
        ("qué destinos tienes desde lima", {"origin": "Lima", "wants_options": True}),
        ("a qué ciudades llegas", {"wants_options": True}),
        # Recomendaciones por categoría
        ("qué destinos recomiendas para playas del norte", {"recommendation_query": "playas del norte"}),
        ("a dónde puedo ir si quiero sierra", {"recommendation_query": "sierra"}),
        ("algo cultural", {"recommendation_query": "cultural"}),
        ("quiero playa", {"recommendation_query": "playa"}),
        ("destinos para shopping", {"recommendation_query": "shopping"}),
    ]


class RecommendationCategory(BaseModel):
    """Clasifica una query de recomendación a categorías canónicas
    del catálogo. Una query puede mapear a varias tags simultáneas.
    """

    tags: list[
        Literal[
            "playa_norte",
            "playa_sur",
            "sierra",
            "selva",
            "cultural",
            "shopping",
        ]
    ] = Field(
        default_factory=list,
        description=("Lista de categorías que coinciden con la query del cliente. Vacía si no se puede clasificar."),
    )

    NLU_EXAMPLES: ClassVar[list] = [
        ("playas del norte", {"tags": ["playa_norte"]}),
        ("playa norte", {"tags": ["playa_norte"]}),
        ("máncora", {"tags": ["playa_norte"]}),
        ("playas del sur", {"tags": ["playa_sur"]}),
        ("playa", {"tags": ["playa_norte", "playa_sur"]}),
        ("sierra", {"tags": ["sierra"]}),
        ("cusco arequipa", {"tags": ["sierra", "cultural"]}),
        ("selva", {"tags": ["selva"]}),
        ("algo cultural", {"tags": ["cultural"]}),
        ("shopping", {"tags": ["shopping"]}),
        ("cultural y playa", {"tags": ["cultural", "playa_norte"]}),
    ]


class BookingIntake(BaseModel):
    """Mega-extractor: captura TODOS los slots que el usuario haya
    mencionado en un solo mensaje. Cada campo opcional. Pilar 2: bot
    avanza tantos pasos como slots lleve el inbound.
    """

    # ----- Trip -----
    origin: str | None = Field(None, description="Ciudad de ORIGEN (de dónde sale).")
    destination: str | None = Field(None, description="Ciudad de DESTINO (a dónde va).")
    origin_terminal_hint: str | None = Field(
        None, description='Texto que sugiere terminal de salida ("plaza norte", "javier prado").'
    )
    destination_terminal_hint: str | None = Field(
        None, description='Texto que sugiere terminal de llegada ("collasuyo", "coyasuyo", "bolognesi").'
    )
    date_text: str | None = Field(
        None, description='Frase de fecha tal cual la dijo el usuario ("29 abril", "viernes que viene", "mañana").'
    )

    # ----- Booking -----
    passenger_count: int | None = Field(None, ge=1, le=20, description="Cantidad de pasajeros si la mencionó.")
    floor_preference: int | None = Field(
        None,
        ge=1,
        le=2,
        description="Preferencia de piso 1 o 2 cuando es UNIFORME para "
        "todos los pasajeros. Si el usuario quiere pisos "
        "distintos por pasajero, usar `floors` y dejar este "
        "campo en null.",
    )
    floors: list[int] = Field(
        default_factory=list,
        description="Piso por pasajero (1 o 2) cuando el usuario pide "
        'pisos MEZCLADOS. Ej: "dos en primer piso y uno en '
        'segundo" → [1, 1, 2]. La lista mantiene el orden de '
        "los pasajeros.",
    )
    seat_codes: list[str] = Field(default_factory=list, description="Códigos de asiento que el usuario eligió.")
    dni: str | None = Field(
        None,
        pattern=r"^\d{8}$",
        description="DNI peruano de 8 dígitos. Si el usuario da varios DNIs, dejar este vacío y usar `dnis`.",
    )
    dnis: list[str] = Field(
        default_factory=list,
        description="Lista de DNIs cuando el usuario da varios en el "
        'mismo mensaje (ej: "99999991 y 99999992"). Cada '
        "DNI con 8 dígitos.",
    )

    # ----- Contact -----
    email: str | None = Field(None, description="Email completo (con @) si lo dio.")
    phone: str | None = Field(None, description="Teléfono solo dígitos (9-11) si lo dio.")

    # ----- Confirmaciones (contexto-dependiente) -----
    confirm_yes: bool | None = Field(
        None,
        description=(
            'true si el mensaje afirma sin ambiguedad ("sí", "ese mismo", '
            '"está bien", "ok dale", "soy yo", "correcto"). false si '
            'niega ("no", "mejor otro", "cambia"). null si no es '
            "confirmación. El nodo activo decide a qué slot aplica."
        ),
    )

    # ----- Pago -----
    payment_method: Literal["yape", "card"] | None = Field(None, description="Método de pago si lo eligió.")
    otp_code: str | None = Field(None, pattern=r"^\d{6}$", description="Código OTP de 6 dígitos.")

    # ----- Off-flow intents -----
    is_greeting: bool = Field(False, description='true si solo es saludo ("hola", "buenas").')
    wants_options: bool = Field(
        False, description='true si pide ver opciones del catálogo ("qué ciudades hay", "qué destinos tienen").'
    )
    recommendation_query: str | None = Field(
        None, description='Frase de recomendación por categoría ("playas del norte", "sierra", "cultural").'
    )
    cancel: bool = Field(False, description="true si pide cancelar/empezar de nuevo.")
    inquiry_only: bool = Field(
        False,
        description=(
            "true cuando el cliente pregunta DISPONIBILIDAD/PRECIOS sin "
            'comprometerse a comprar todavía ("¿tienes buses a X?", '
            '"¿hay viajes para esa fecha?", "qué precio sale Lima a Y", '
            '"quisiera saber si hay viajes el viernes"). false cuando '
            'manifiesta intención de COMPRAR/RESERVAR ("quiero comprar", '
            '"reservame uno", "dale lo tomo", "okay procedamos").'
        ),
    )
    purchase_intent: bool = Field(
        False,
        description=(
            "true cuando el cliente confirma INICIAR compra/reserva tras "
            'una consulta previa ("dale lo compro", "quiero reservar", '
            '"sí lo tomo", "procedamos"). Sirve para salir del modo '
            "inquiry_only."
        ),
    )
    correction_intent: bool = Field(
        False,
        description=(
            "true cuando el cliente CORRIGE o CAMBIA un dato que ya "
            'había dado antes ("perdón me equivoqué era X", "no, mejor '
            'Y", "cambialo a Z", "ahora quiero W"). Cuando esto es true '
            "junto con un slot (origin/destination/date_text/etc), el "
            "sistema reemplaza el valor previo y limpia los slots "
            "derivados (ej: si cambia destino, limpia el terminal y "
            "trip_id). false si solo agrega información nueva."
        ),
    )

    NLU_EXAMPLES: ClassVar[list] = [
        ("hola", {"is_greeting": True}),
        ("lima", {"origin": "Lima"}),
        ("lima a tacna", {"origin": "Lima", "destination": "Tacna"}),
        ("29 abril", {"date_text": "29 abril"}),
        ("viernes que viene", {"date_text": "viernes que viene"}),
        ("mañana", {"date_text": "mañana"}),
        ("1 persona", {"passenger_count": 1}),
        ("para 2 personas", {"passenger_count": 2}),
        ("piso 2", {"floor_preference": 2}),
        ("primer piso", {"floor_preference": 1}),
        ("dos en primer piso y uno en segundo", {"floors": [1, 1, 2]}),
        ("uno arriba y dos abajo", {"floors": [2, 1, 1]}),
        ("todos en piso 2", {"floor_preference": 2}),
        ("plaza norte y coyasuyo", {"origin_terminal_hint": "plaza norte", "destination_terminal_hint": "coyasuyo"}),
        ("para el viernes que viene y solo 1 persona", {"date_text": "viernes que viene", "passenger_count": 1}),
        (
            "lima a tacna 29 abril 2 personas piso 2",
            {
                "origin": "Lima",
                "destination": "Tacna",
                "date_text": "29 abril",
                "passenger_count": 2,
                "floor_preference": 2,
            },
        ),
        ("saldré desde lima y quiero ir a tacna", {"origin": "Lima", "destination": "Tacna"}),
        (
            "plaza norte y quiero llegar a coyasuyo",
            {"origin_terminal_hint": "plaza norte", "destination_terminal_hint": "coyasuyo"},
        ),
        ("99999991", {"dni": "99999991"}),
        ("mi dni es 99999993", {"dni": "99999993"}),
        ("99999991 y 99999992", {"dnis": ["99999991", "99999992"]}),
        ("los dnis son 99999993, 99999994 y 99999995", {"dnis": ["99999993", "99999994", "99999995"]}),
        ("user@example.com", {"email": "user@example.com"}),
        ("mi correo es test@example.com", {"email": "test@example.com"}),
        ("si", {"confirm_yes": True}),
        ("sí ese mismo", {"confirm_yes": True}),
        ("correcto", {"confirm_yes": True}),
        ("no", {"confirm_yes": False}),
        ("yape", {"payment_method": "yape"}),
        ("123456", {"otp_code": "123456"}),
        # Números de prueba Mercado Pago (sandbox).
        ("usa el 111111111", {"phone": "111111111"}),
        ("cambia el yape a 111111112", {"phone": "111111112"}),
        ("mejor con el número 111111112", {"phone": "111111112", "correction_intent": True}),
        ("qué destinos hay", {"wants_options": True}),
        ("qué ciudades tienen", {"wants_options": True}),
        ("playas del norte", {"recommendation_query": "playas del norte"}),
        ("cancelar", {"cancel": True}),
        ("quiero empezar de nuevo", {"cancel": True}),
        # Preguntas abiertas de disponibilidad (no compra todavía).
        (
            "tienes buses para mañana a las 9pm hacia tacna",
            {"inquiry_only": True, "destination": "Tacna", "date_text": "mañana"},
        ),
        (
            "quisiera saber si tienes viajes a moquegua el 20 mayo",
            {"inquiry_only": True, "destination": "Moquegua", "date_text": "20 mayo"},
        ),
        ("qué precio sale lima a cusco", {"inquiry_only": True, "origin": "Lima", "destination": "Cusco"}),
        ("hay viajes el viernes", {"inquiry_only": True, "date_text": "viernes"}),
        # Confirmación explícita de compra tras consulta previa.
        ("dale lo compro", {"purchase_intent": True}),
        ("quiero reservar", {"purchase_intent": True}),
        ("sí lo tomo", {"purchase_intent": True}),
        ("procedamos con la compra", {"purchase_intent": True}),
        # Correcciones / cambios de slots ya capturados.
        ("perdón me equivoqué era tacna", {"correction_intent": True, "destination": "Tacna"}),
        ("no, mejor a cusco", {"correction_intent": True, "destination": "Cusco"}),
        ("cambialo a 3 personas", {"correction_intent": True, "passenger_count": 3}),
        ("mejor para el viernes", {"correction_intent": True, "date_text": "viernes"}),
        ("ahora quiero piso 1", {"correction_intent": True, "floor_preference": 1}),
        ("entonces de lima a tacna para esa misma fecha", {"correction_intent": True, "destination": "Tacna"}),
        ("y para tacna que tienes", {"correction_intent": True, "destination": "Tacna"}),
        ("mejor a cusco para esa misma fecha", {"correction_intent": True, "destination": "Cusco"}),
        ("ya te dije lima a tacna", {"correction_intent": True, "destination": "Tacna"}),
    ]


# Mapping categoría → ciudades canónicas del catálogo Perú.
# NO es regex de habla — es metadata estática del catálogo.
# En producción se moverá a modelo Odoo `bus.point.tag` con admin UI.
_DESTINATION_TAGS = {
    "playa_norte": ["Trujillo", "Chiclayo", "Piura", "Tumbes", "Máncora"],
    "playa_sur": ["Paracas", "Ica"],
    "sierra": ["Cusco", "Huaraz", "Ayacucho", "Huancayo", "Puno", "Arequipa"],
    "selva": ["Iquitos", "Pucallpa", "Tarapoto"],
    "cultural": ["Cusco", "Trujillo", "Arequipa", "Ayacucho"],
    "shopping": ["Lima", "Arequipa"],
}


# Alias backward-compat para imports antiguos / tests.
CityExtraction = JourneyExtraction


class DateExtraction(BaseModel):
    """Fecha de viaje en ISO YYYY-MM-DD."""

    iso_date: str | None = Field(
        None,
        description="Fecha en formato YYYY-MM-DD. Resolvé referencias como "
        '"hoy", "mañana", "el 29 abril" usando el año actual.',
    )

    NLU_EXAMPLES: ClassVar[list] = [
        ("29 abril", {"iso_date": "2026-04-29"}),
        ("mañana", {"iso_date": "2026-04-27"}),
        ("para el 5 de mayo", {"iso_date": "2026-05-05"}),
        ("15/05/2026", {"iso_date": "2026-05-15"}),
        ("hoy", {"iso_date": "2026-04-26"}),
    ]


class PaxCountExtraction(BaseModel):
    count: int | None = Field(None, ge=1, le=20)

    NLU_EXAMPLES: ClassVar[list] = [
        ("1", {"count": 1}),
        ("solo yo", {"count": 1}),
        ("somos 2", {"count": 2}),
        ("para 3 personas", {"count": 3}),
        ("cinco pasajeros", {"count": 5}),
    ]


class FloorExtraction(BaseModel):
    floor: int | None = Field(None, ge=1, le=2)

    NLU_EXAMPLES: ClassVar[list] = [
        ("1", {"floor": 1}),
        ("piso 1", {"floor": 1}),
        ("primero", {"floor": 1}),
        ("primer piso", {"floor": 1}),
        ("arriba", {"floor": 2}),
        ("segundo piso", {"floor": 2}),
        ("piso 2", {"floor": 2}),
    ]


# ---------------------------------------------------------------------------
# Passenger
# ---------------------------------------------------------------------------


class SeatsExtraction(BaseModel):
    """Lista de códigos de asiento que el cliente mencionó."""

    seats: list[str] = Field(default_factory=list, description="Códigos en el orden mencionado.")

    NLU_EXAMPLES: ClassVar[list] = [
        ("46", {"seats": ["46"]}),
        ("quiero el 11 y el 12", {"seats": ["11", "12"]}),
        ("asientos 5, 7 y 9", {"seats": ["5", "7", "9"]}),
        ("dame 1A", {"seats": ["1A"]}),
    ]


class DniExtraction(BaseModel):
    dni: str | None = Field(None, pattern=r"^\d{8}$", description="DNI Perú: exactamente 8 dígitos.")

    NLU_EXAMPLES: ClassVar[list] = [
        ("99999991", {"dni": "99999991"}),
        ("mi dni es 99999993", {"dni": "99999993"}),
        ("el documento es 99999994", {"dni": "99999994"}),
    ]


class NameExtraction(BaseModel):
    """Nombre del cliente split en nombres + apellidos."""

    first_name: str | None = None
    paternal_surname: str | None = None
    maternal_surname: str | None = None

    NLU_EXAMPLES: ClassVar[list] = [
        (
            "soy primero apellidouno apellidodos",
            {"first_name": "Primero", "paternal_surname": "Apellidouno", "maternal_surname": "Apellidodos"},
        ),
        (
            "segunda apellidotres apellidocuatro",
            {"first_name": "Segunda", "paternal_surname": "Apellidotres", "maternal_surname": "Apellidocuatro"},
        ),
        (
            "mi nombre es nombregenérico",
            {"first_name": "Nombregenérico"},
        ),
    ]


class NameConfirmation(BaseModel):
    """Cliente confirma nombre traído por lookup, o provee nombre nuevo."""

    intent: Literal["confirm", "provide_new", "unknown"] = Field(
        "unknown",
        description=(
            "confirm = cliente acepta el nombre que le mostramos "
            '(afirmaciones coloquiales: "sí", "ese soy", "soy yo", '
            '"correcto", "ok", "dale"). '
            "provide_new = cliente da nombre y apellidos distintos. "
            "unknown = ambiguo o vacío."
        ),
    )
    first_name: str | None = None
    paternal_surname: str | None = None
    maternal_surname: str | None = None

    NLU_EXAMPLES: ClassVar[list] = [
        ("sí ese soy", {"intent": "confirm"}),
        ("soy yo", {"intent": "confirm"}),
        ("correcto", {"intent": "confirm"}),
        ("ya dale", {"intent": "confirm"}),
        (
            "soy primero apellidouno apellidodos",
            {
                "intent": "provide_new",
                "first_name": "Primero",
                "paternal_surname": "Apellidouno",
                "maternal_surname": "Apellidodos",
            },
        ),
        (
            "mi nombre es segunda apellidotres",
            {"intent": "provide_new", "first_name": "Segunda", "paternal_surname": "Apellidotres"},
        ),
    ]


# ---------------------------------------------------------------------------
# Contact + payment
# ---------------------------------------------------------------------------


class EmailExtraction(BaseModel):
    """Intención del cliente sobre el email de contacto."""

    intent: Literal["confirm", "provide_new", "unknown"] = Field(
        "unknown",
        description=(
            "confirm = cliente acepta el email previo (afirmaciones "
            'coloquiales: "sí", "ese mismo", "está bien", "ok", "dale", '
            '"perfecto", etc). '
            "provide_new = cliente da un email nuevo (siempre con @). "
            "unknown = ambiguo o vacío."
        ),
    )
    email: str | None = Field(
        None,
        description="Email completo solo si intent=provide_new.",
    )

    NLU_EXAMPLES: ClassVar[list] = [
        ("sí ese mismo", {"intent": "confirm"}),
        ("está bien", {"intent": "confirm"}),
        ("ok dale", {"intent": "confirm"}),
        ("mi correo es user@example.com", {"intent": "provide_new", "email": "user@example.com"}),
        ("no, mejor test@example.com", {"intent": "provide_new", "email": "test@example.com"}),
        ("user@example.com", {"intent": "provide_new", "email": "user@example.com"}),
    ]


class PhoneExtraction(BaseModel):
    """Intención del cliente sobre el celular de contacto."""

    intent: Literal["confirm", "change", "unknown"] = Field(
        "unknown",
        description=(
            "confirm = cliente acepta el número detectado del chat "
            '(cualquier afirmación coloquial: "sí", "ese mismo", '
            '"ese está bien", "ok", "dale", "ya", "perfecto"). '
            "change = cliente quiere usar otro número, generalmente "
            "provee el nuevo. "
            "unknown = ambiguo o vacío."
        ),
    )
    new_phone: str | None = Field(
        None,
        description="9-11 dígitos solo cuando intent=change.",
    )

    NLU_EXAMPLES: ClassVar[list] = [
        ("sí ese mismo", {"intent": "confirm"}),
        ("ese está bien", {"intent": "confirm"}),
        ("si", {"intent": "confirm"}),
        ("ya dale", {"intent": "confirm"}),
        ("perfecto", {"intent": "confirm"}),
        ("no, mejor 999999994", {"intent": "change", "new_phone": "999999994"}),
        ("cambialo a 951234567", {"intent": "change", "new_phone": "951234567"}),
    ]


class PaymentMethodExtraction(BaseModel):
    method: Literal["yape", "card"] | None = None

    NLU_EXAMPLES: ClassVar[list] = [
        ("yape", {"method": "yape"}),
        ("por yape", {"method": "yape"}),
        ("con tarjeta", {"method": "card"}),
        ("tarjeta de crédito", {"method": "card"}),
        ("quiero pagar con visa", {"method": "card"}),
    ]


class OtpExtraction(BaseModel):
    code: str | None = Field(None, pattern=r"^\d{6}$", description="Código de 6 dígitos numéricos.")

    NLU_EXAMPLES: ClassVar[list] = [
        ("123456", {"code": "123456"}),
        ("mi código es 654321", {"code": "654321"}),
        ("aquí va: 111222", {"code": "111222"}),
    ]
