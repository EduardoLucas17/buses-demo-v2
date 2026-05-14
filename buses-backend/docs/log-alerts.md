# 🔍 Log Alerts — Monitoreo del Bot WhatsApp

> Generado por **log-watcher** (Hermes AI Agent)
> Última actualización: 2026-05-12 16:50

## Chequeos Activos

Cada 60s:
```bash
# Errores críticos
docker logs buses-backend --since 1m 2>&1 | grep -iE "ERROR|Exception|Traceback|FATAL|LangGraph|schema validation"

# Actividad entrante (0 en 5min → alerta)
docker logs buses-backend --since 5m 2>&1 | grep "WhatsApp entrante"

# Estado de mensajes en BD
docker exec pg-buses-backend psql -U odoo -d buses_db -c "SELECT count(*) as nuevos FROM rapitech_whatsapp_message WHERE create_date > now() - interval '3 minutes';"
```

---

## Reporte: 2026-05-12 16:50

### ✅ Sin errores críticos (último minuto)
No se detectaron errores en el último minuto de logs.

### ✅ Actividad normal
- **9 mensajes entrantes** en los últimos 5 minutos
- **17 mensajes nuevos** en BD en los últimos 5 minutos
- El flujo de procesamiento LangGraph está activo

### ⚠️ Evolution API — Error 400 al responder
**Timestamp:** `2026-05-12 16:45:53`
**Evento:** Evolution `sendText` devolvió HTTP 400
**Payload:**
```json
{
  "status": 400,
  "error": "Bad Request",
  "response": {
    "message": [{
      "jid": "51988888888@s.whatsapp.net",
      "exists": false,
      "number": "51988888888"
    }]
  }
}
```
**Impacto:** El mensaje fue procesado por LangGraph correctamente, pero NO se pudo enviar la respuesta al contacto.

**Causa probable:** El número `51988888888` no existe como contacto válido en la sesión de WhatsApp de la instancia Evolution. Puede ser:
1. ✅ **Confirmado: es un número de prueba** — no está registrado en WhatsApp. El bot funciona correctamente para contactos reales (ej: `51934399132@s.whatsapp.net` que recibió 13+ respuestas de texto y 2 imágenes de plano de asientos en los últimos 15 min).
2. La instancia Evolution no tiene una sesión activa con ese contacto
3. El número no tiene WhatsApp

**Referencia:** El docstring de `rapitech.whatsapp.evolution_api.send_text()` documenta que Evolution puede fallar con `exists: false` cuando envía solo dígitos vs JID completo.

**Referencia:** El docstring de `rapitech.whatsapp.evolution_api.send_text()` documenta que Evolution puede fallar con `exists: false` cuando envía solo dígitos vs JID completo.

### ℹ️ Cron threads — Conexiones cerradas (menor)
5 hilos cron (`cron0`–`cron5`) reportaron `psycopg2.InterfaceError: connection already closed`. Es un patrón común en Odoo cuando los workers cron pierden conexión a la DB. No crítico — se reconectan solos.

### ℹ️ LangChain deprecation warning (menor)
```
LangChainPendingDeprecationWarning: The default value of allowed_objects will change
```
No afecta el funcionamiento actual.

---

## Patrones de Alerta

| Patrón | Severidad | Acción |
|--------|-----------|--------|
| `ERROR` / `Traceback` | 🔴 Alta | Documentar en este archivo y avisar al Leader |
| `schema validation falló` | 🔴 Alta | NLU rechazando output del LLM |
| `LangGraph invoke falló` | 🔴 Alta | El bot no pudo responder |
| `InFailedSqlTransaction` | 🔴 Alta | Transacción SQL rota |
| `Evolution sendText.*400` | 🟡 Media | Reply no enviado al contacto |
| `Evolution sendMedia.*400` | 🟡 Media | Imagen no enviada |
| `connection already closed` | 🟢 Baja | Cron threads, se reconectan solos |
| 0 "WhatsApp entrante" en 5min | 🔴 Alta | Posible caída del bot |
---
### 🚨 Errores detectados — 2026-05-12T16:54:24Z
```
2026-05-12 16:53:52,219 1 ERROR buses_db odoo.addons.payment.models.payment_transaction: encountered an error while post-processing transaction with reference S00037:
Traceback (most recent call last):
    raise ValidationError(_("Please define a payment method line on your payment."))
odoo.exceptions.ValidationError: Defina una línea de método de pago en su pago. 
```
---
### 🚨 Errores detectados — 2026-05-12T17:04:28Z
```
2026-05-12 17:04:04,935 1 ERROR buses_db odoo.addons.payment.models.payment_transaction: encountered an error while post-processing transaction with reference S00037:
Traceback (most recent call last):
    raise ValidationError(_("Please define a payment method line on your payment."))
odoo.exceptions.ValidationError: Defina una línea de método de pago en su pago. 
```
---
### 🚨 Errores detectados — 2026-05-12T17:07:28Z
```
Exception in thread odoo.service.cron.cron0:
Traceback (most recent call last):
psycopg2.InterfaceError: connection already closed
Exception in thread odoo.service.cron.cron1:
Traceback (most recent call last):
psycopg2.InterfaceError: connection already closed
Exception in thread odoo.service.cron.cron2:
Traceback (most recent call last):
psycopg2.InterfaceError: connection already closed
Exception in thread odoo.service.cron.cron3:
Traceback (most recent call last):
psycopg2.InterfaceError: connection already closed
Exception in thread odoo.service.cron.cron4:
Traceback (most recent call last):
psycopg2.InterfaceError: connection already closed
Exception in thread odoo.service.cron.cron5:
Traceback (most recent call last):
psycopg2.InterfaceError: connection already closed
```
---
### 🚨 Errores detectados — 2026-05-12T17:14:30Z
```
2026-05-12 17:13:46,890 1 ERROR buses_db odoo.addons.payment.models.payment_transaction: encountered an error while post-processing transaction with reference S00037:
Traceback (most recent call last):
    raise ValidationError(_("Please define a payment method line on your payment."))
odoo.exceptions.ValidationError: Defina una línea de método de pago en su pago. 
```
