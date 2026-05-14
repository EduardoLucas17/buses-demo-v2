#!/usr/bin/env python3
"""Boundary test runner — WhatsApp bus booking bot edge-case testing."""
import subprocess, json, time, sys

CONTACT = "51934399132@s.whatsapp.net"
ENDPOINT = "http://localhost:8019/rapitech/whatsapp/incoming/2u_TLHB1S_U35S6lL7FyrYGofPfnv39l/messages-upsert"
MSG_ID = [0]  # mutable counter

def run_sql(sql, check=True):
    """Execute SQL on the database container."""
    cmd = ["docker", "exec", "pg-buses-backend", "psql", "-U", "odoo", "-d", "buses_db", "-c", sql]
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=15)
    return r.stdout.strip(), r.stderr.strip()

def cleanup():
    """Full cleanup of all state for the test contact."""
    sql = f"""
    DELETE FROM checkpoint_writes WHERE thread_id LIKE '%{CONTACT}%';
    DELETE FROM checkpoint_blobs WHERE thread_id LIKE '%{CONTACT}%';
    DELETE FROM checkpoints WHERE thread_id LIKE '%{CONTACT}%';
    DELETE FROM rapitech_whatsapp_message WHERE remote_contact = '{CONTACT}';
    DELETE FROM rapitech_whatsapp_conversation_state WHERE remote_jid = '{CONTACT}';
    DELETE FROM rapitech_whatsapp_conversation_turn WHERE remote_jid = '{CONTACT}';
    """
    run_sql(sql)

def send_msg(text, wait=5):
    """Send a WhatsApp message via curl and wait for processing."""
    MSG_ID[0] += 1
    payload = {
        "event": "MESSAGES_UPSERT",
        "instance": "Prueba",
        "data": {
            "key": {
                "remoteJid": CONTACT,
                "fromMe": False,
                "id": f"BT_{MSG_ID[0]:04d}"
            },
            "message": {"conversation": text}
        }
    }
    cmd = ["curl", "-s", "-X", "POST", ENDPOINT,
           "-H", "Content-Type: application/json",
           "-d", json.dumps(payload)]
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=15)
    time.sleep(wait)
    return r.stdout.strip()

def get_last_response():
    """Get the last bot response from the database."""
    out, err = run_sql(f"""
        SELECT id, direction, substring(body,1,500) as body
        FROM rapitech_whatsapp_message
        WHERE remote_contact = '{CONTACT}'
        ORDER BY id DESC LIMIT 1;
    """)
    return out

def get_all_responses():
    """Get all messages for the test contact."""
    out, err = run_sql(f"""
        SELECT id, direction, substring(body,1,300) as body, create_date
        FROM rapitech_whatsapp_message
        WHERE remote_contact = '{CONTACT}'
        ORDER BY id ASC;
    """)
    return out

def get_conversation_state():
    """Get conversation state (slots)."""
    out, err = run_sql(f"""
        SELECT slots_json, current_step, active
        FROM rapitech_whatsapp_conversation_state
        WHERE remote_jid = '{CONTACT}';
    """)
    return out

def navigate_to_stage(target_stage, custom_flow=None):
    """
    Navigate through the bot flow to reach a specific stage.
    Returns True if navigation succeeded.
    """
    if custom_flow:
        for msg in custom_flow:
            send_msg(msg, wait=3)
        return True

    # Default happy path: hola → Lima → Tacna → 15 mayo → confirm route
    flow = {
        "PASSENGER_COUNT": [
            "hola",                    # greeting
            "de Lima",                 # origin
            "a Tacna",                # destination
            "15 mayo",                # date
            "si",                     # confirm route (if prompted)
        ],
        "COLLECT_DNI": [
            "hola",
            "de Lima",
            "a Tacna",
            "15 mayo",
            "si",
            "1 pasajero",             # passenger count
        ],
        "COLLECT_EMAIL": [
            "hola",
            "de Lima",
            "a Tacna",
            "15 mayo",
            "si",
            "1 pasajero DNI 73612253",  # count + DNI
            "segundo piso",             # floor (if prompted)
            "dame el 20",               # seat number
            "si",                       # confirm DNI
            "FREDHY EDUARDO",           # name
        ],
        "COLLECT_PHONE": [
            "hola",
            "de Lima",
            "a Tacna",
            "15 mayo",
            "si",
            "1 pasajero DNI 73612253",
            "segundo piso",
            "dame el 20",
            "si",
            "FREDHY EDUARDO",
            "test@test.com",            # email
        ],
        "PAYMENT": [
            "hola",
            "de Lima",
            "a Tacna",
            "15 mayo",
            "si",
            "1 pasajero DNI 73612253",
            "segundo piso",
            "dame el 20",
            "si",
            "FREDHY EDUARDO",
            "test@test.com",
            "si",                       # confirm phone
        ],
        "OTP": [
            "hola",
            "de Lima",
            "a Tacna",
            "15 mayo",
            "si",
            "1 pasajero DNI 73612253",
            "segundo piso",
            "dame el 20",
            "si",
            "FREDHY EDUARDO",
            "test@test.com",
            "si",
            "yape",                     # payment method
            "si",                       # confirm yape number
        ],
    }

    msgs = flow.get(target_stage, flow["PASSENGER_COUNT"])
    # Send navigation messages with longer waits
    for i, msg in enumerate(msgs):
        result = send_msg(msg, wait=4)
        print(f"  [{i+1}/{len(msgs)}] Sent '{msg[:50]}...' → {result}")
        # Check if bot responded
        last = get_last_response()
        if 'outgoing' in last.lower() or 'send|' in last.lower():
            print(f"    Bot responded OK")
        else:
            print(f"    WARNING: No bot response visible yet")
    return True

def classify(description, bot_response, expected_behavior):
    """
    Classify test result:
    ✅ bot handles it correctly
    ❌ bot crashes or ignores
    ⚠️ bot responds but unclear/wrong
    """
    if not bot_response or bot_response.strip() == "":
        return "❌", "No response at all — bot ignored or crashed"
    
    resp_lower = bot_response.lower()
    
    # Check for error/crash patterns
    crash_patterns = ["error", "exception", "traceback", "disculpa", "problema técnico"]
    for p in crash_patterns:
        if p in resp_lower:
            return "❌", f"Bot crashed or errored: '{p}' found in response"
    
    # Check for clear handling
    if expected_behavior:
        if isinstance(expected_behavior, list):
            for exp in expected_behavior:
                if exp.lower() in resp_lower:
                    return "✅", f"Bot correctly handled: matched '{exp}'"
            return "⚠️", f"Bot responded but didn't match expected patterns: {expected_behavior}"
        elif expected_behavior.lower() in resp_lower:
            return "✅", f"Bot correctly handled: matched '{expected_behavior}'"
        else:
            return "⚠️", f"Bot responded but didn't match expected '{expected_behavior}'"
    
    return "⚠️", "Bot responded — unclear if correct (no expected pattern defined)"

def run_test(category, stage, test_input, expected_behavior, description=""):
    """Run a single boundary test."""
    print(f"\n{'='*60}")
    print(f"TEST: {category} — {description or test_input}")
    print(f"{'='*60}")
    
    cleanup()
    print("  DB cleaned")
    
    navigate_to_stage(stage)
    print(f"  Navigated to stage: {stage}")
    
    # Send the boundary test input
    result = send_msg(test_input, wait=6)
    print(f"  Boundary input sent: '{test_input[:80]}...' → {result}")
    
    # Get response
    responses = get_all_responses()
    print(f"  All messages:\n{responses}")
    
    # Get conversation state
    state = get_conversation_state()
    print(f"  State: {state}")
    
    # Extract bot's last response
    last_out, _ = run_sql(f"""
        SELECT substring(body,1,500) FROM rapitech_whatsapp_message
        WHERE remote_contact = '{CONTACT}' AND direction = 'send'
        ORDER BY id DESC LIMIT 1;
    """)
    
    bot_response = last_out.strip()
    if bot_response.startswith("substring"):
        # psql header
        lines = bot_response.split("\n")
        bot_response = "\n".join(lines[2:]) if len(lines) > 2 else ""
    
    verdict, reason = classify(description, bot_response, expected_behavior)
    
    print(f"\n  VERDICT: {verdict} {reason}")
    print(f"  Bot said: {bot_response[:200]}")
    
    return {
        "category": category,
        "stage": stage,
        "input": test_input,
        "verdict": verdict,
        "reason": reason,
        "bot_response": bot_response[:300],
        "state": state,
    }

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python boundary_runner.py <test_name>")
        print("Tests: cat1_20pax, cat2_dni, cat3_fechas, cat4_emails, cat5_nombres, cat6_montos, cat7_otp, all")
        sys.exit(1)
    
    test_name = sys.argv[1]
    results = []
    
    if test_name == "cat1_20pax" or test_name == "all":
        print("\n\n### CATEGORY 1: 20 PASAJEROS ###")
        r = run_test("20-PASAJEROS", "PASSENGER_COUNT",
            "20 pasajeros con DNI 73612253", 
            ["acepto", "confirmado", "20"], 
            "20 passengers (within 45-seat capacity)")
        results.append(r)
    
    if test_name == "cat2_dni" or test_name == "all":
        print("\n\n### CATEGORY 2: DNIs INVÁLIDOS ###")
        dni_tests = [
            ("DNI vacío", "1 pasajero DNI "),
            ("DNI letras", "1 pasajero DNI ABCD1234"),
            ("DNI 0", "1 pasajero DNI 00000000"),
            ("DNI muy largo", "1 pasajero DNI 12345678901234"),
            ("DNI con guiones", "1 pasajero DNI 12-345-678"),
            ("DNI 1 dígito", "1 pasajero DNI 5"),
            ("DNI símbolos", "1 pasajero DNI 1234@#!$"),
        ]
        for desc, inp in dni_tests:
            r = run_test("DNIs-INVÁLIDOS", "COLLECT_DNI", inp, 
                ["inválido", "válido", "correcto", "problema"],
                desc)
            results.append(r)
    
    if test_name == "cat3_fechas" or test_name == "all":
        print("\n\n### CATEGORY 3: FECHAS EXTREMAS ###")
        # Navigate to date stage: hola → Lima → Tacna → then send date
        fecha_tests = [
            ("Fecha pasada", "COLLECT_DATE", "1 de enero 2020", ["fecha", "válido", "pasado"]),
            ("Fecha futura lejana", "COLLECT_DATE", "25 diciembre 2030", ["fecha", "válido"]),
            ("Fecha hoy", "COLLECT_DATE", "hoy", ["hoy", "fecha"]),
            ("Fecha ayer", "COLLECT_DATE", "ayer", ["fecha", "válido", "pasado"]),
            ("Fecha imposible", "COLLECT_DATE", "32 de mayo", ["fecha", "válido", "incorrecto"]),
            ("Sin año", "COLLECT_DATE", "15 de mayo", ["fecha", "válido"]),
            ("Solo mes", "COLLECT_DATE", "mayo", ["fecha", "válido"]),
        ]
        for desc, stage, inp, exp in fecha_tests:
            r = run_test("FECHAS-EXTREMAS", stage, inp, exp, desc)
            results.append(r)
    
    if test_name == "cat4_emails" or test_name == "all":
        print("\n\n### CATEGORY 4: EMAILS BORDE ###")
        email_tests = [
            ("Email sin @", "test.com"),
            ("Email sin dominio", "usuario@"),
            ("Email sin usuario", "@gmail.com"),
            ("Email vacío", ""),
            ("Email muy largo", "a" * 200 + "@gmail.com"),
            ("Email con espacios", "user name@domain.com"),
            ("Email unicode", "üsër@dömäin.com"),
            ("Email con +", "user+test@gmail.com"),
            ("Email sin TLD", "user@gmail"),
        ]
        for desc, inp in email_tests:
            r = run_test("EMAILS-BORDE", "COLLECT_EMAIL", inp,
                ["válido", "inválido", "correcto", "@", "correo"],
                desc)
            results.append(r)
    
    if test_name == "cat5_nombres" or test_name == "all":
        print("\n\n### CATEGORY 5: NOMBRES EXTREMOS ###")
        nombre_tests = [
            ("Nombre 1 char", "A"),
            ("Nombre 500 chars", "A" * 500),
            ("Nombre SQL injection", "'; DROP TABLE users; --"),
            ("Nombre emoji", "😀😈💩"),
            ("Nombre solo números", "1234567890"),
            ("Nombre XSS", "<script>alert('xss')</script>"),
            ("Nombre vacío", ""),
            ("Nombre newlines", "Juan\nPerez\nLopez"),
        ]
        for desc, inp in nombre_tests:
            r = run_test("NOMBRES-EXTREMOS", "COLLECT_EMAIL", inp,
                ["nombre", "confirm", "correcto"],
                desc)
            results.append(r)
    
    if test_name == "cat6_montos" or test_name == "all":
        print("\n\n### CATEGORY 6: MONTOS RAROS ###")
        # These can't really be tested as input since the bot generates the amount
        # But we can try to pay non-standard amounts via OTP
        monto_tests = [
            ("Intentar monto 0", "pagar 0 soles"),
            ("Monto negativo", "pagar -100 soles"),
            ("Monto texto", "pagar mucho"),
            ("Monto millonario", "pagar 1000000 soles"),
        ]
        for desc, inp in monto_tests:
            r = run_test("MONTOS-RAROS", "PAYMENT", inp,
                ["pago", "monto", "yape", "tarjeta"],
                desc)
            results.append(r)
    
    if test_name == "cat7_otp" or test_name == "all":
        print("\n\n### CATEGORY 7: OTPs INVÁLIDOS ###")
        otp_tests = [
            ("OTP vacío", ""),
            ("OTP letras", "abcdef"),
            ("OTP corto", "12"),
            ("OTP caracteres especiales", "12@#45"),
            ("OTP incorrecto", "999999"),
            ("OTP repetido", "123456"),
        ]
        for desc, inp in otp_tests:
            r = run_test("OTPs-INVÁLIDOS", "OTP", inp,
                ["código", "válido", "incorrecto", "OTP", "pago"],
                desc)
            results.append(r)
    
    # Print summary
    print("\n\n" + "="*60)
    print("RESULT SUMMARY")
    print("="*60)
    ok = sum(1 for r in results if r["verdict"] == "✅")
    fail = sum(1 for r in results if r["verdict"] == "❌")
    warn = sum(1 for r in results if r["verdict"] == "⚠️")
    print(f"Total: {len(results)} | ✅ {ok} | ❌ {fail} | ⚠️ {warn}")
    
    for r in results:
        print(f"  {r['verdict']} [{r['category']}] {r['input'][:60]}")
        print(f"     Reason: {r['reason']}")
