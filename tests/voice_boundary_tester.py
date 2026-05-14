#!/usr/bin/env python3
"""
Voice Boundary Tester — Kiosk Voice Planner (Moqi / Rumi)

Prueba el endpoint ``/rapitech/kiosk/voice_plan`` con distintos
patrones de habla del usuario. Verifica que el plan devuelto tenga
tipos de acción válidos (``voicePlanTypes.ts``) y mensajes coherentes.

Uso:
    python3 tests/voice_boundary_tester.py [--langraph]

Requiere Docker con Odoo corriendo en localhost:8019 y credenciales
de kiosk configuradas (admin / admin por defecto).
"""

import json
import subprocess
import sys
import time
from urllib.request import Request, urlopen
from urllib.error import URLError
from http.cookiejar import CookieJar

# ── Config ──────────────────────────────────────────────────────────
BASE = "http://localhost:8019"
DB = "buses_db"
LOGIN = "admin"
PASSWORD = "admin"
VOICE_ENDPOINT = "/rapitech/kiosk/voice_plan"
AUTH_ENDPOINT = "/web/session/authenticate"

# Contexto mínimo que el endpoint requiere (simula un kiosk recién booteado
# con catálogo cargado). El backend usa el context_json para validar JSON
# y para el adapter LangGraph (voiceSession). El path legacy lo parsea
# solo como string; el LangGraph extrae voiceSession + screen.
MINIMAL_CONTEXT = json.dumps({
    "voiceSession": {
        "moqiAlreadyIntroduced": False,
        "voiceProfileId": "seller-pe",
    },
    "screen": "WELCOME",
    "origin": None,
    "destination": None,
    "originStopId": None,
    "destinationStopId": None,
    "date": None,
    "searchCityNames": ["Lima", "Tacna", "Moquegua", "Arequipa", "Cusco", "Trujillo",
                        "Piura", "Mancora", "Tumbes", "Ica", "Puno", "Juliaca"],
    "catalogStopNames": ["Terminal Internacional Collasuyo",
                         "Terminal Moquegua", "Centro Moquegua",
                         "Terminal Terrestre Arequipa", "Terminal Cusco"],
    "passengersCount": 1,
    "bookingFlow": "WELCOME → SEARCH → TERMINAL_SELECT → BUS_LISTING → ...",
})

# ── Tipos de acción válidos según voicePlanTypes.ts ─────────────────
VALID_ACTION_TYPES = frozenset({
    "set_screen", "set_origin", "set_destination",
    "set_departure_date", "set_one_way", "run_service_search",
    "select_bus_by_index", "select_bus_by_departure_time",
    "select_first_available_seats", "select_seats_by_preference",
    "confirm_seats_with_hold", "set_passengers",
    "go_to_payment", "open_yape_modal", "open_card_payment",
    "highlight_search_field",
})

VALID_SCREENS = frozenset({
    "WELCOME", "SEARCH", "TERMINAL_SELECT",
    "BUS_LISTING", "SEAT_SELECTION", "PASSENGER_DATA", "PAYMENT",
})

# ── Helpers ──────────────────────────────────────────────────────────

_cj = CookieJar()
_session_ok = False


def _req(method, path, body=None):
    """HTTP request con cookie jar (mantiene sesión Odoo)."""
    url = BASE + path
    data = json.dumps(body).encode("utf-8") if body else None
    req = Request(url, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    _cj.add_cookie_header(req)
    try:
        resp = urlopen(req, timeout=30)
        _cj.extract_cookies(resp, req)
        raw = resp.read().decode("utf-8")
        return json.loads(raw) if raw else {}
    except URLError as e:
        return {"error": str(e), "status": getattr(e, "code", None)}
    except json.JSONDecodeError:
        return {"error": "JSON inválido en respuesta"}


def authenticate():
    """Inicia sesión Odoo y guarda la cookie."""
    global _session_ok
    result = _req("POST", AUTH_ENDPOINT, {
        "jsonrpc": "2.0",
        "method": "call",
        "params": {
            "db": DB,
            "login": LOGIN,
            "password": PASSWORD,
        },
    })
    if result.get("result") and result["result"].get("uid"):
        _session_ok = True
        return True
    print(f"  AUTH FAIL: {result}")
    return False


def voice_plan(transcript, context=None):
    """Llama al endpoint de voz y devuelve el plan."""
    ctx = context or MINIMAL_CONTEXT
    body = {
        "jsonrpc": "2.0",
        "method": "call",
        "params": {
            "transcript": transcript,
            "context_json": ctx,
            "voice_profile_id": "seller-pe",
        },
    }
    result = _req("POST", VOICE_ENDPOINT, body)
    if "result" in result:
        return result["result"]
    return result


def validate_plan(plan, scenario_name):
    """Valida que el plan tenga el formato correcto."""
    errors = []

    if not isinstance(plan, dict):
        return [f"{scenario_name}: plan no es dict → {plan}"]

    message = plan.get("message")
    actions = plan.get("actions")

    if not isinstance(message, str):
        errors.append(f"{scenario_name}: 'message' no es string → {type(message)}")
    if not isinstance(actions, list):
        errors.append(f"{scenario_name}: 'actions' no es list → {type(actions)}")

    if isinstance(actions, list):
        for i, a in enumerate(actions):
            if not isinstance(a, dict):
                errors.append(f"{scenario_name}: action[{i}] no es dict")
                continue
            atype = a.get("type")
            if atype not in VALID_ACTION_TYPES:
                errors.append(
                    f"{scenario_name}: action[{i}] type '{atype}' NO es válido"
                )
            if atype == "set_screen":
                screen = a.get("screen")
                if screen not in VALID_SCREENS:
                    errors.append(
                        f"{scenario_name}: set_screen con screen '{screen}' inválido"
                    )

    return errors


# ── Escenarios ───────────────────────────────────────────────────────

SCENARIOS = {
    "1_destino_ciudad": {
        "desc": "Usuario dice destino como ciudad (sin terminal específica)",
        "transcript": "Hola quisiera ir de Lima a Tacna",
        "expect": lambda p: any(
            a.get("type") == "set_destination" for a in p.get("actions", [])
        ),
    },
    "2_destino_terminal": {
        "desc": "Usuario nombra una terminal/parada concreta",
        "transcript": "quiero llegar a Terminal Internacional Collasuyo",
        "expect": lambda p: any(
            a.get("type") == "set_destination" for a in p.get("actions", [])
        ),
    },
    "3_destino_y_fecha": {
        "desc": "Usuario da destino + fecha (hoy implícito o explícito)",
        "transcript": "a Moquegua mañana por favor",
        "expect": lambda p: any(
            a.get("type") == "set_destination" for a in p.get("actions", [])
        ),
    },
    "4_bus_por_hora": {
        "desc": "Usuario pide bus por hora de salida (estando en BUS_LISTING)",
        "transcript": "dame el bus de las 9 de la noche",
        "expect": lambda p: any(
            a.get("type") in ("select_bus_by_departure_time", "run_service_search")
            for a in p.get("actions", [])
        ),
    },
    "5_asiento_ventana": {
        "desc": "Usuario pide asiento ventana primer piso",
        "transcript": "quiero ventana en el primer piso",
        "expect": lambda p: any(
            a.get("type") in ("select_seats_by_preference", "select_first_available_seats")
            for a in p.get("actions", [])
        ),
    },
    "6_pago_yape": {
        "desc": "Usuario elige pagar con Yape",
        "transcript": "pago con yape",
        "expect": lambda p: any(
            a.get("type") in ("open_yape_modal", "go_to_payment")
            for a in p.get("actions", [])
        ),
    },
    "7_transcript_vacio": {
        "desc": "Transcript vacío (error de ASR, micrófono roto)",
        "transcript": "",
        "expect": lambda p: True,  # Debe devolver mensaje de error, actions vacías
    },
    "8_repite_mensaje": {
        "desc": "Usuario pide repetir (debe ser manejado localmente sin Gemini)",
        "transcript": "repíteme por favor",
        "expect": lambda p: True,  # Puede tener actions o no, pero no debe crashear
    },
    "9_ruido_asr": {
        "desc": "Transcript con ruido/errores de ASR (letras faltantes)",
        "transcript": "mñn quieo i a Taaaaacnaaaaa porfis",
        "expect": lambda p: len(p.get("message", "") or "") > 0,
    },
    "10_ciudad_fuera_catalogo": {
        "desc": "Usuario dice una ciudad que no está en el catálogo",
        "transcript": "quiero ir a Santiago de Chile",
        "expect": lambda p: len(p.get("message", "") or "") > 0,
    },
    "11_solo_saludo": {
        "desc": "Usuario solo saluda (sin pedido de viaje)",
        "transcript": "hola buenos días",
        "expect": lambda p: len(p.get("message", "") or "") > 0,
    },
    "12_cambia_destino": {
        "desc": "Usuario cambia de opinión sobre el destino",
        "transcript": "no mejor quiero ir a Cusco",
        "expect": lambda p: any(
            a.get("type") == "set_destination" for a in p.get("actions", [])
        ),
    },
    "13_transcript_muy_largo": {
        "desc": "Transcript > 1200 caracteres (debe truncarse sin crashear)",
        "transcript": "quiero ir a Lima " * 150,
        "expect": lambda p: len(p.get("message", "") or "") > 0,
    },
    "14_contexto_roto": {
        "desc": "Contexto JSON inválido (debe fallar graceful)",
        "transcript": "a Tacna",
        "context_override": "esto no es json {{{",
        "expect": lambda p: True,  # El endpoint debe devolver error
    },
    "15_sin_contexto": {
        "desc": "Contexto vacío (debe fallar graceful)",
        "transcript": "a Tacna",
        "context_override": "",
        "expect": lambda p: True,
    },
}

# ── Runner ────────────────────────────────────────────────────────────

PASS = 0
FAIL = 0
ERRORS = []


def run_scenario(key, spec):
    global PASS, FAIL
    desc = spec["desc"]
    transcript = spec.get("transcript", "")
    ctx = spec.get("context_override", MINIMAL_CONTEXT)
    expect_fn = spec.get("expect", lambda p: True)

    plan = voice_plan(transcript, ctx)

    # Si es un error HTTP / no-JSON
    if not isinstance(plan, dict) or "error" in plan:
        if key in ("14_contexto_roto", "15_sin_contexto"):
            PASS += 1
            print(f"  ✅ {key}: {desc} → error esperado (graceful)")
        else:
            FAIL += 1
            err = f"  ❌ {key}: {desc} → error inesperado: {plan.get('error', plan)}"
            print(err)
            ERRORS.append(err)
        return

    valid_errors = validate_plan(plan, key)
    if valid_errors:
        FAIL += 1
        for e in valid_errors:
            print(f"  ❌ {e}")
            ERRORS.append(e)
        return

    ok = expect_fn(plan)
    if ok:
        PASS += 1
        msg = plan.get("message", "")[:80].replace("\n", " ")
        actions = [a.get("type") for a in plan.get("actions", [])]
        print(f"  ✅ {key}: {desc}")
        print(f"     message: {msg}")
        print(f"     actions: {actions}")
    else:
        FAIL += 1
        err = f"  ❌ {key}: {desc} → expect falló. Plan: {json.dumps(plan, ensure_ascii=False)[:200]}"
        print(err)
        ERRORS.append(err)


def main():
    global PASS, FAIL, ERRORS

    print("=" * 60)
    print("Voice Boundary Tester — Kiosk Voice Planner")
    print("=" * 60)
    print()

    if not authenticate():
        print("❌ No se pudo autenticar con Odoo. ¿Está corriendo en :8019?")
        sys.exit(1)
    print("✅ Autenticado con Odoo.\n")

    for key in sorted(SCENARIOS):
        run_scenario(key, SCENARIOS[key])
        time.sleep(1.5)  # Respetar rate-limit

    print()
    print("=" * 60)
    print(f"Resultados: {PASS} OK, {FAIL} fallos, {len(ERRORS)} errores")
    if ERRORS:
        print("Errores:")
        for e in ERRORS:
            print(f"  - {e}")
    print("=" * 60)

    return 0 if FAIL == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
