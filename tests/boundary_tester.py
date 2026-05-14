#!/usr/bin/env python3
"""
Boundary Tester — WhatsApp Bus Bot
Tests 7 categories of edge cases via live webhook.
Each test: clean DB → navigate flow → boundary input → check response
"""
import subprocess, json, time, sys, os

CONTACT = "51934399132@s.whatsapp.net"
ENDPOINT = "http://localhost:8019/rapitech/whatsapp/incoming/2u_TLHB1S_U35S6lL7FyrYGofPfnv39l/messages-upsert"

def sql(q, dbg=False):
    """Execute SQL, return stdout."""
    r = subprocess.run(
        ["docker", "exec", "pg-buses-backend", "psql", "-U", "odoo", "-d", "buses_db", "-c", q],
        capture_output=True, text=True, timeout=15
    )
    return r.stdout.strip()

def clean():
    """Nuclear cleanup for test contact."""
    tables = [
        "checkpoint_writes", "checkpoint_blobs", "checkpoints",
        "rapitech_whatsapp_message", "rapitech_whatsapp_conversation_state",
        "rapitech_whatsapp_conversation_turn"
    ]
    for t in tables:
        if "checkpoint" in t:
            sql(f"DELETE FROM {t} WHERE thread_id LIKE '%51934399132%'")
        elif "message" in t:
            sql(f"DELETE FROM {t} WHERE remote_contact = '{CONTACT}'")
        elif "turn" in t:
            sql(f"DELETE FROM {t} WHERE remote_jid = '{CONTACT}'")
        else:
            sql(f"DELETE FROM {t} WHERE remote_jid = '{CONTACT}'")

def send(text, uid, wait=5):
    """Send WhatsApp message via webhook."""
    payload = {
        "event": "MESSAGES_UPSERT", "instance": "Prueba",
        "data": {
            "key": {"remoteJid": CONTACT, "fromMe": False, "id": uid},
            "message": {"conversation": text}
        }
    }
    cmd = ["curl", "-s", "--max-time", "30", "-X", "POST", ENDPOINT,
           "-H", "Content-Type: application/json", "-d", json.dumps(payload)]
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=35)
        time.sleep(wait)
        return r.stdout.strip()
    except subprocess.TimeoutExpired:
        return "TIMEOUT"

def navigate(msgs, prefix="NAV"):
    """Send navigation messages, return True if bot responded at each step."""
    results = []
    for i, msg in enumerate(msgs):
        uid = f"{prefix}_{i:02d}"
        resp = send(msg, uid, wait=5)
        results.append((msg, resp))
        time.sleep(1)
    return results

def last_outgoing():
    """Get last outgoing message from bot."""
    out = sql(f"""SELECT substring(body,1,500) FROM rapitech_whatsapp_message
        WHERE remote_contact='{CONTACT}' AND direction='send'
        ORDER BY id DESC LIMIT 1""")
    # Strip psql header/footer
    lines = [l.strip() for l in out.split("\n") if l.strip() and not l.strip().startswith("---") and "substring" not in l and "(1 row)" not in l]
    return lines[-1] if lines else ""

def all_messages():
    """Get all messages for this contact."""
    out = sql(f"""SELECT id, direction, substring(body,1,200)
        FROM rapitech_whatsapp_message
        WHERE remote_contact='{CONTACT}'
        ORDER BY id""")
    return out

def state_json():
    """Get conversation slots."""
    out = sql(f"""SELECT slots_json FROM rapitech_whatsapp_conversation_state
        WHERE remote_jid='{CONTACT}'""")
    return out

def classify(category, response, expect_handles=True, expect_patterns=None):
    """
    Classify: ✅ handles | ❌ crash/ignore | ⚠️ unclear/wrong
    """
    if not response:
        return "❌", "No response — bot ignored or crashed"
    
    r = response.lower()
    
    # Crash indicators
    crash = ["exception", "traceback", "error 500", "internal server"]
    for c in crash:
        if c in r:
            return "❌", f"Crash: '{c}' in response"
    
    # Technical error from bot
    if "problema técnico" in r or "disculpa" in r:
        return "❌", "Bot returned technical error message"
    
    # Ignore (empty response or bad request HTML)
    if "<html" in r:
        return "❌", "Got HTML error page instead of bot response"
    
    if expect_patterns:
        matched = False
        for p in expect_patterns:
            if p.lower() in r:
                matched = True
                break
        if matched:
            return "✅", f"Bot responded correctly (matched pattern)"
        else:
            return "⚠️", f"Bot responded but didn't match expected patterns: {expect_patterns}"
    
    if expect_handles:
        return "✅", "Bot handled input (non-error response)"
    else:
        return "⚠️", "Bot responded, unclear if correct"

# ============================================================
# TEST DEFINITIONS
# ============================================================

def test_20_pax():
    """Test requesting 20 passengers."""
    print("\n" + "="*70)
    print("CAT 1: 20 PASAJEROS (capacity=46, booked=1, available=45)")
    print("="*70)
    clean()
    print("[clean] OK")
    
    # Navigate: hola → Lima → Tacna → 15 mayo → si
    nav = navigate([
        "hola", "de Lima", "a Tacna", "15 mayo", "si"
    ], "T1")
    for msg, resp in nav:
        print(f"  [nav] '{msg}' → {resp[:80]}")
    
    # Send boundary: 20 passengers
    resp = send("20 pasajeros con DNI 73612253, DNI 12345678, DNI 87654321, DNI 11111111, DNI 22222222, DNI 33333333, DNI 44444444, DNI 55555555, DNI 66666666, DNI 77777777, DNI 88888888, DNI 99999999, DNI 10101010, DNI 20202020, DNI 30303030, DNI 40404040, DNI 50505050, DNI 60606060, DNI 70707070, DNI 80808080", "T1_BOUNDARY", wait=8)
    print(f"  [boundary] 20 pax → {resp[:100]}")
    
    last = last_outgoing()
    verdict, reason = classify("20-PAX", last, expect_patterns=["pasajero", "persona", "20", "capacidad", "asiento"])
    print(f"  RESULT: {verdict} {reason}")
    print(f"  Bot: {last[:200]}")
    return {"category": "20-PAX", "verdict": verdict, "reason": reason, "response": last[:300]}

def test_dnis():
    """Test invalid DNIs."""
    print("\n" + "="*70)
    print("CAT 2: DNIs INVÁLIDOS")
    print("="*70)
    results = []
    
    dni_cases = [
        ("vacío", "1 pasajero DNI "),
        ("letras", "1 pasajero DNI ABCD1234"),
        ("solo_ceros", "1 pasajero DNI 00000000"),
        ("un_digito", "1 pasajero DNI 5"),
        ("simbolos", "1 pasajero DNI 12@#45"),
        ("muy_largo", "1 pasajero DNI 12345678901234567890"),
        ("con_guiones", "1 pasajero DNI 12-345-678"),
        ("extranjero", "1 pasajero DNI CE00123456"),
    ]
    
    for name, dni_input in dni_cases:
        clean()
        print(f"\n  --- DNI: {name} ---")
        navigate(["hola", "de Lima", "a Tacna", "15 mayo", "si", "1 pasajero"], f"DNI_{name[:4]}")
        print(f"    [nav] OK, sending: '{dni_input[:50]}'")
        resp = send(dni_input, f"DNI_B_{name[:4]}", wait=6)
        last = last_outgoing()
        verdict, reason = classify(f"DNI-{name}", last, expect_patterns=["DNI", "documento", "número", "válido", "correcto", "inválido", "dni"])
        print(f"    {verdict} {reason} | Bot: {last[:150]}")
        results.append({"case": name, "input": dni_input, "verdict": verdict, "reason": reason, "response": last[:200]})
    
    return results

def test_fechas():
    """Test extreme dates."""
    print("\n" + "="*70)
    print("CAT 3: FECHAS EXTREMAS")
    print("="*70)
    results = []
    
    fecha_cases = [
        ("pasado", "1 enero 2020"),
        ("futuro_lejano", "25 diciembre 2030"),
        ("hoy", "hoy"),
        ("ayer", "ayer"),
        ("imposible", "32 de mayo"),
        ("sin_anio", "15 de mayo"),
        ("solo_mes", "mayo"),
    ]
    
    for name, fecha_input in fecha_cases:
        clean()
        print(f"\n  --- FECHA: {name} ---")
        navigate(["hola", "de Lima", "a Tacna"], f"FCH_{name[:4]}")
        print(f"    [nav] origin+dest OK, sending: '{fecha_input}'")
        resp = send(fecha_input, f"FCH_B_{name[:4]}", wait=6)
        last = last_outgoing()
        verdict, reason = classify(f"FECHA-{name}", last, expect_patterns=["fecha", "día", "válido", "viaje", "salida", "2026"])
        print(f"    {verdict} {reason} | Bot: {last[:150]}")
        results.append({"case": name, "input": fecha_input, "verdict": verdict, "reason": reason, "response": last[:200]})
    
    return results

def test_emails():
    """Test edge emails."""
    print("\n" + "="*70)
    print("CAT 4: EMAILS BORDE")
    print("="*70)
    results = []
    
    email_cases = [
        ("sin_arroba", "test.com"),
        ("sin_dominio", "usuario@"),
        ("sin_usuario", "@gmail.com"),
        ("vacio", ""),
        ("espacios", "user name@domain.com"),
        ("sin_tld", "user@gmail"),
        ("muy_largo", "a" * 100 + "@gmail.com"),
        ("unicode", "üsër@dömäin.com"),
    ]
    
    for name, email_input in email_cases:
        clean()
        print(f"\n  --- EMAIL: {name} ---")
        # Navigate: hola → Lima → Tacna → 15 mayo → si → 1 pax DNI 73612253 → floor → seat → si → name → then email
        navigate([
            "hola", "de Lima", "a Tacna", "15 mayo", "si",
            "1 pasajero DNI 73612253", "segundo piso", "dame el 20",
            "si", "FREDHY EDUARDO"
        ], f"EM_{name[:4]}")
        print(f"    [nav] name stage reached, sending: '{email_input[:40]}'")
        resp = send(email_input, f"EM_B_{name[:4]}", wait=6)
        last = last_outgoing()
        verdict, reason = classify(f"EMAIL-{name}", last, expect_patterns=["correo", "email", "válido", "@", "inválido", "formato"])
        print(f"    {verdict} {reason} | Bot: {last[:150]}")
        results.append({"case": name, "input": email_input, "verdict": verdict, "reason": reason, "response": last[:200]})
    
    return results

def test_nombres():
    """Test extreme names."""
    print("\n" + "="*70)
    print("CAT 5: NOMBRES EXTREMOS")
    print("="*70)
    results = []
    
    nombre_cases = [
        ("1_char", "A"),
        ("solo_numeros", "1234567890"),
        ("sql_injection", "'; DROP TABLE trip_booking_line; --"),
        ("xss", "<script>alert('xss')</script>"),
        ("emoji", "😀😈💩"),
        ("vacio", ""),
        ("unicode", "José María ñoño"),
    ]
    
    for name, nombre_input in nombre_cases:
        clean()
        print(f"\n  --- NOMBRE: {name} ---")
        # Navigate to name confirmation stage
        navigate([
            "hola", "de Lima", "a Tacna", "15 mayo", "si",
            "1 pasajero DNI 73612253", "segundo piso", "dame el 20", "si"
        ], f"NM_{name[:4]}")
        print(f"    [nav] DNI confirm OK, sending: '{nombre_input[:40]}'")
        resp = send(nombre_input, f"NM_B_{name[:4]}", wait=6)
        last = last_outgoing()
        verdict, reason = classify(f"NOMBRE-{name}", last, expect_patterns=["nombre", "confirm", "correcto", "email", "correo"])
        print(f"    {verdict} {reason} | Bot: {last[:150]}")
        results.append({"case": name, "input": nombre_input, "verdict": verdict, "reason": reason, "response": last[:200]})
    
    return results

def test_montos():
    """Test weird amounts at payment stage."""
    print("\n" + "="*70)
    print("CAT 6: MONTOS RAROS")
    print("="*70)
    results = []
    
    monto_cases = [
        ("monto_0", "quiero pagar 0 soles"),
        ("monto_negativo", "pago -100 soles"),
        ("monto_millonario", "pagar 1000000 soles"),
        ("monto_texto", "pagar mucho dinero"),
    ]
    
    for name, monto_input in monto_cases:
        clean()
        print(f"\n  --- MONTO: {name} ---")
        # Navigate to payment stage
        navigate([
            "hola", "de Lima", "a Tacna", "15 mayo", "si",
            "1 pasajero DNI 73612253", "segundo piso", "dame el 20",
            "si", "FREDHY EDUARDO", "test@test.com", "si"
        ], f"MT_{name[:4]}")
        print(f"    [nav] payment stage reached, sending: '{monto_input[:40]}'")
        resp = send(monto_input, f"MT_B_{name[:4]}", wait=6)
        last = last_outgoing()
        verdict, reason = classify(f"MONTO-{name}", last, expect_patterns=["yape", "tarjeta", "pago", "monto", "soles"])
        print(f"    {verdict} {reason} | Bot: {last[:150]}")
        results.append({"case": name, "input": monto_input, "verdict": verdict, "reason": reason, "response": last[:200]})
    
    return results

def test_otps():
    """Test invalid OTPs."""
    print("\n" + "="*70)
    print("CAT 7: OTPs INVÁLIDOS")
    print("="*70)
    results = []
    
    otp_cases = [
        ("vacio", ""),
        ("letras", "abcdef"),
        ("corto", "12"),
        ("simbolos", "12@#45"),
        ("incorrecto", "999999"),
    ]
    
    for name, otp_input in otp_cases:
        clean()
        print(f"\n  --- OTP: {name} ---")
        # Navigate to OTP stage  
        navigate([
            "hola", "de Lima", "a Tacna", "15 mayo", "si",
            "1 pasajero DNI 73612253", "segundo piso", "dame el 20",
            "si", "FREDHY EDUARDO", "test@test.com", "si",
            "yape", "si"
        ], f"OT_{name[:4]}")
        print(f"    [nav] OTP stage reached, sending: '{otp_input[:20]}'")
        resp = send(otp_input, f"OT_B_{name[:4]}", wait=6)
        last = last_outgoing()
        verdict, reason = classify(f"OTP-{name}", last, expect_patterns=["código", "válido", "incorrecto", "pago", "OTP", "número"])
        print(f"    {verdict} {reason} | Bot: {last[:150]}")
        results.append({"case": name, "input": otp_input, "verdict": verdict, "reason": reason, "response": last[:200]})
    
    return results

# ============================================================
# MAIN
# ============================================================
if __name__ == "__main__":
    import sys
    all_results = {"20-PAX": [], "DNIs": [], "FECHAS": [], "EMAILS": [], "NOMBRES": [], "MONTOS": [], "OTPs": []}
    
    if len(sys.argv) > 1:
        cat = sys.argv[1]
        if cat == "cat1":
            all_results["20-PAX"] = [test_20_pax()]
        elif cat == "cat2":
            all_results["DNIs"] = test_dnis()
        elif cat == "cat3":
            all_results["FECHAS"] = test_fechas()
        elif cat == "cat4":
            all_results["EMAILS"] = test_emails()
        elif cat == "cat5":
            all_results["NOMBRES"] = test_nombres()
        elif cat == "cat6":
            all_results["MONTOS"] = test_montos()
        elif cat == "cat7":
            all_results["OTPs"] = test_otps()
    else:
        all_results["20-PAX"] = [test_20_pax()]
        all_results["DNIs"] = test_dnis()
        all_results["FECHAS"] = test_fechas()
        all_results["EMAILS"] = test_emails()
        all_results["NOMBRES"] = test_nombres()
        all_results["MONTOS"] = test_montos()
        all_results["OTPs"] = test_otps()
    
    # Output JSON for report generation
    print("\n\n=== FINAL RESULTS (JSON) ===")
    print(json.dumps(all_results, indent=2, ensure_ascii=False))
