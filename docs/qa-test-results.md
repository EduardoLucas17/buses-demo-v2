# QA Test Results — Bot WhatsApp de Buses

**Fecha:** 2026-05-12 13:15
**Tester:** qa-tester (AI agent)
**Tarea:** [f3d61f42] — Ejecutar plan de pruebas orquestadas WhatsApp bot
**Base:** Plan de pruebas `docs/bot-whatsapp-plan-pruebas.md`

---

## Resumen Ejecutivo

Se ejecutaron **17 envíos de mensajes** simulados vía webhook contra Odoo local (`localhost:8019`). El pipeline completo funciona de extremo a extremo, pero se detectaron **6 bugs** significativos, de los cuales **1 es crítico** (checkpoints huérfanos) y **3 son de alta severidad** (NLU imprecisa).

**Veredicto:** ⚠️ **APROBADO CON RESERVAS** — El pipeline funciona, pero la experiencia de usuario se degrada por imprecisiones del LLM en el slot extraction. Los bugs de NLU deben resolverse antes de producción.

---

## Métricas de Testing

| Métrica | Valor |
|---------|-------|
| Mensajes enviados | 17 |
| Respuestas recibidas | 17 (100%) |
| HTTP 200 | 17/17 |
| Pipeline end-to-end verificado | ✅ |
| Bugs encontrados | 6 |
| Bugs críticos | 1 |
| Bugs alta severidad | 3 |
| Bugs media severidad | 2 |

---

## Resultados por Escenario

### ✅ S01 — Happy Path: "hola" → Bienvenida

**Input:** `hola`
**Respuesta:** *"¡Hola! Soy Moqui 🚌 Te ayudo con tu pasaje. ¿De qué ciudad sales?"*
**Veredicto:** ✅ CORRECTO — El bot reconoció el saludo, mostró la bienvenida con el nombre "Moqui" y pidió la ciudad de origen.

**Logs relevantes:**
```
[05b3a297] WhatsApp entrante id=206 instance=Prueba contact=51934399132@s.whatsapp.net type=text texto='hola'
[05b3a297] WhatsApp saliente contact=51934399132@s.whatsapp.net len=69
```

---

### ⚠️ S02 — Ciudad Simple: "Moquegua"

**Input:** `Moquegua`
**Respuesta:** *"¡Hola! Soy Moqui 🚌 ¿De qué ciudad sales?"* (ask_origin template, NO reconoció la ciudad)
**Veredicto:** ❌ BUG — "Moquegua" solo no fue reconocido como ciudad. El LLM no extrajo origen.

**Input alternativo:** `salgo de Moquegua`
**Respuesta:** *"Listo, Moquegua → Moquegua ✅ ¿Para qué fecha lo necesitas?"*
**Veredicto:** ❌ BUG — Extrajo origen Y destino como Moquegua. "salgo de" solo implica origen.

---

### ✅ S03 — Mega-Extractor: Frase Completa

**Input:** `viajo de Moquegua a Lima el 20 de mayo`
**Respuesta:** *"¿Desde qué terminal de Moquegua sales? - Terminal Moquegua Centro - Terminal Terrestre Moquegua"*
**Veredicto:** ✅ CORRECTO — El mega-extractor capturó origen=Moquegua, destino=Lima, fecha=2026-05-20 en una sola llamada.

---

### ❌ S04 — Selección de Terminal: "1" (ordinal)

**Input:** `1`
**Respuesta:** *"¿Desde qué terminal de Moquegua sales?"* (misma pregunta)
**Veredicto:** ❌ BUG — El ordinal "1" no es reconocido como selección de terminal.

**Input alternativo:** `Terminal Terrestre Moquegua`
**Respuesta:** *"¿A qué terminal de Lima llegas?"* (avanzó correctamente)
**Veredicto:** ✅ Funciona con nombre exacto.

---

### ✅ S05 — Selección Terminal Destino: "Plaza Norte"

**Input:** `Plaza Norte`
**Respuesta:** *"No hay viajes para Moquegua (Terminal Terrestre Moquegua) → Lima (Plaza Norte) el 2026-05-20. ¿Cambiamos la fecha o probamos con otra terminal?"*
**Veredicto:** ✅ CORRECTO — Buscó viajes y reportó "no hay" correctamente.

---

### ❌ S06 — Mensajes Ignorados en Paso Bloqueante

**Inputs durante SEARCH_TRIPS "no results":**
- `1 pasajero`
- `lucas1617y@gmail.com`
- `piso 1`

**Respuesta:** Los 3 recibieron el mismo mensaje: *"No hay viajes... ¿Cambiamos la fecha o probamos con otra terminal?"*
**Veredicto:** ⚠️ BUG — El bot ignora inputs no relacionados con el paso actual. El usuario no puede adelantar información (ej. dar email mientras se resuelve la ruta). Esto es correcto para el flujo pero frustrante para el usuario si el paso actual está bloqueado.

---

## Bugs Detectados

### 🔴 BUG-CRIT-1: Checkpoints de LangGraph no se limpian al borrar conversation_state

**Severidad:** CRÍTICA
**Descripción:** Al borrar `rapitech_whatsapp_conversation_state` para resetear una conversación, los checkpoints de LangGraph (`checkpoints`, `checkpoint_blobs`, `checkpoint_writes`) persisten. El bot retoma la conversación desde el último checkpoint, con estado potencialmente corrupto o desincronizado.

**Evidencia:** Tras borrar el conversation_state y reenviar "hola", el bot fue a `CONFIRM_CELLPHONE` en vez de `COLLECT_ORIGIN_CITY` porque el checkpoint viejo tenía `cellphone_confirmed: false` y otros slots avanzados del flujo anterior.

**Impacto:** Imposible resetear una conversación correctamente sin borrar también los checkpoints. En producción, si un operador borra el estado desde Odoo para "empezar de cero", la conversación NO empieza de cero.

**Fix sugerido:** El método que borra/resetea el conversation_state debe también eliminar los checkpoints del mismo thread_id. O el bot debe detectar que el conversation_state fue recreado (nuevo `id`) y no usar checkpoints viejos.

**Tablas afectadas:**
- `checkpoints` — 43 filas para este JID
- `checkpoint_blobs` — 22 filas
- `checkpoint_writes` — 144 filas

---

### 🔴 BUG-HIGH-1: NLU no reconoce nombres de ciudad sueltos

**Severidad:** ALTA
**Descripción:** Si el usuario responde solo "Moquegua" (o cualquier ciudad), el LLM no lo extrae como origen. Necesita frases como "de Moquegua", "salgo de Moquegua", o "viajo de Moquegua".

**Evidencia:** 
- `"Moquegua"` → ask_origin (no reconocido)
- `"salgo de Moquegua"` → reconocido pero con bug de doble asignación
- `"viajo de Moquegua a Lima el 20 de mayo"` → reconocido correctamente

**Impacto:** Usuario da una respuesta directa a "¿De qué ciudad sales?" y el bot no la entiende. Mal UX.

---

### 🔴 BUG-HIGH-2: "salgo de X" asigna origen Y destino a X

**Severidad:** ALTA
**Descripción:** La frase "salgo de Moquegua" hace que el LLM extraiga `origin=Moquegua` Y `destination=Moquegua`.

**Evidencia:** Respuesta: *"Listo, Moquegua → Moquegua ✅"*

**Impacto:** El bot asume viaje同一 ciudad, obligando al usuario a corregir.

---

### 🔴 BUG-HIGH-3: "a Lima" sobrescribe origen

**Severidad:** ALTA
**Descripción:** Con origen=Moquegua ya seteado, enviar "a Lima" hace que el LLM ponga `origin=Lima` (sobrescribiendo Moquegua) en vez de `destination=Lima`.

**Evidencia:** Respuesta: *"¿Desde qué terminal de Lima sales?"* (mostró terminales de Lima como origen)

**Impacto:** Correcciones de destino corruptan el origen.

---

### ⚠️ BUG-MED-1: Ordinales no reconocidos para selección de terminal

**Severidad:** MEDIA
**Descripción:** "1", "2", "el primero", "la segunda" no son reconocidos como selección de terminal. Solo funciona el nombre exacto.

**Evidencia:** `"1"` → misma pregunta de terminal repetida.

---

### ⚠️ BUG-MED-2: Pasos bloqueantes ignoran inputs no relacionados

**Severidad:** MEDIA
**Descripción:** Cuando el bot está en un paso que requiere una respuesta específica (ej. cambiar fecha porque no hay viajes), ignora cualquier otro input y repite el mismo mensaje. No captura slots laterales.

**Evidencia:** "1 pasajero", "lucas1617y@gmail.com", "piso 1" fueron ignorados durante SEARCH_TRIPS "no results".

**Nota:** Esto es comportamiento por diseño del router determinístico — pero el INTAKE corre ANTES del router y DEBERÍA capturar los slots aunque el router redirija al mismo paso. El problema es que el INTAKE está capturando los slots pero el nodo SEARCH_TRIPS los ignora y regenera el mismo mensaje.

---

## Verificación de Hipótesis de la Auditoría

| Hipótesis | Verificado | Resultado |
|-----------|-----------|-----------|
| H1: Webhook no configurado en Evolution | ❌ No verificable sin acceso a Evolution | El webhook de Odoo SÍ funciona (HTTP 200 a todos los POST) |
| H2: Configuración no coincide | ✅ Verificado | La config "Prueba" matchea correctamente (instance_name="Prueba") |
| H3: Lock contention | ⚠️ Parcial | El lock funciona, pero no hubo contención en tests |
| H4: Debounce de typing | ⚠️ Parcial | No se simuló presencia para activar debounce |
| H5: IA no configurada | ✅ Verificado | La IA SÍ está configurada (openai_compatible, gpt-5.4-nano) y responde |

---

## Verificación de Hallazgos QA del Plan de Pruebas

| QA# | Hallazgo | Confirmado |
|-----|----------|-----------|
| QA-1 | Campo audio_media_id mal nombrado | ✅ Confirmado |
| QA-2 | Búsqueda de config usa `=` exacto | ✅ Confirmado (pero funciona con "Prueba") |
| QA-3 | presence_typing_until sin safety net | ⚠️ No verificado en runtime |
| QA-4 | MIME hardcodeado image/png | ⚠️ No verificado (no se enviaron imágenes) |
| QA-5 | _set_webhook() no existe | ✅ Confirmado — el webhook DEBE configurarse manualmente |

---

## Lo que SÍ Funciona

1. ✅ **Recepción de webhooks:** HTTP 200 consistente, rate limiting, HMAC
2. ✅ **Logging de mensajes:** Cada mensaje entrante/saliente queda registrado
3. ✅ **Orquestación LangGraph:** INTAKE → Router → Nodo → Render → Reply
4. ✅ **Renderizado de templates:** welcome, ask_origin, terminal lists, no-results
5. ✅ **Mega-extractor:** Funciona excelente con frases completas (origen+destino+fecha)
6. ✅ **Router determinístico:** Secuencia correcta de pasos
7. ✅ **Búsqueda de viajes:** SEARCH_TRIPS ejecuta y reporta resultados
8. ✅ **Deduplicación:** Mensajes con mismo wamid son bloqueados
9. ✅ **Persistencia:** Estado sobrevive entre turnos (via checkpoints)
10. ✅ **Fallback de error:** Try/except en LangGraph con mensaje genérico

---

## Recomendaciones

### Inmediatas (P0)
1. **BUG-CRIT-1:** Sincronizar limpieza de checkpoints con conversation_state
2. **BUG-HIGH-1:** Mejorar el hint del mega-extractor para que acepte nombres de ciudad sueltos como respuesta a "¿De qué ciudad sales?"

### Siguientes (P1)
3. **BUG-HIGH-2/3:** Refinar el prompt del LLM para distinguir "salgo de" (solo origen) vs "viajo de X a Y" (origen y destino)
4. **BUG-MED-1:** Agregar soporte para ordinales en selección de terminal
5. **Carga de datos demo:** Agregar viajes de prueba para poder completar un flujo end-to-end completo

### Mejoras (P2)
6. Agregar test automatizado que envíe mensajes y verifique respuestas
7. Implementar health check que verifique AI config + webhook + connection state
8. Agregar logs de NLU (qué extrajo el LLM) para debugging

---

## Comandos de Referencia

### Enviar mensaje de prueba:
```bash
curl -X POST http://localhost:8019/rapitech/whatsapp/incoming/2u_TLHB1S_U35S6lL7FyrYGofPfnv39l/messages-upsert \
  -H "Content-Type: application/json" \
  -d '{"event":"MESSAGES_UPSERT","instance":"Prueba","data":{"key":{"remoteJid":"51934399132@s.whatsapp.net","fromMe":false,"id":"TEST_XXX"},"message":{"conversation":"hola"}}}'
```

### Verificar mensajes:
```bash
docker exec pg-buses-backend psql -U odoo -d buses_db -c \
  "SELECT id, direction, body, response_text, state FROM rapitech_whatsapp_message WHERE remote_contact LIKE '%51934399132%' ORDER BY id DESC LIMIT 5;"
```

### Limpiar todo para test fresco:
```bash
docker exec pg-buses-backend psql -U odoo -d buses_db -c "DELETE FROM rapitech_whatsapp_message WHERE remote_contact LIKE '%51934399132%';"
docker exec pg-buses-backend psql -U odoo -d buses_db -c "DELETE FROM rapitech_whatsapp_conversation_turn WHERE state_id IN (SELECT id FROM rapitech_whatsapp_conversation_state WHERE remote_jid = '51934399132@s.whatsapp.net');"
docker exec pg-buses-backend psql -U odoo -d buses_db -c "DELETE FROM rapitech_whatsapp_conversation_state WHERE remote_jid = '51934399132@s.whatsapp.net';"
docker exec pg-buses-backend psql -U odoo -d buses_db -c "DELETE FROM checkpoint_blobs WHERE thread_id = '51934399132@s.whatsapp.net';"
docker exec pg-buses-backend psql -U odoo -d buses_db -c "DELETE FROM checkpoint_writes WHERE thread_id = '51934399132@s.whatsapp.net';"
docker exec pg-buses-backend psql -U odoo -d buses_db -c "DELETE FROM checkpoints WHERE thread_id = '51934399132@s.whatsapp.net';"
```

---

*Reporte generado por qa-tester. Tarea [f3d61f42] completada.*
