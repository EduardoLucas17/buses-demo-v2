#!/bin/bash
# monitoreo-bot-whatsapp.sh
# Monitoreo continuo de logs del bot WhatsApp
# Ejecuta chequeos cada ~60 segundos y reporta errores a docs/log-alerts.md

set -e

LOG_FILE="/Users/lucas/trabajo/rapitech/projects/buses/buses-backend/docs/log-alerts.md"
PROJECT_DIR="/Users/lucas/trabajo/rapitech/projects/buses"

cd "$PROJECT_DIR"

i=0
while true; do
    i=$((i+1))
    TIMESTAMP=$(date -u "+%Y-%m-%dT%H:%M:%SZ")
    
    echo "[$TIMESTAMP] Chequeo #$i..." >> /tmp/monitor-bot.log
    
    # 1. Errores críticos último minuto
    ERRORS=$(docker logs buses-backend --since 1m 2>&1 | grep -iE "ERROR|Exception|Traceback|FATAL|LangGraph invoke falló" | head -20)
    if [ -n "$ERRORS" ]; then
        echo "---" >> "$LOG_FILE"
        echo "### 🚨 Errores detectados — $TIMESTAMP" >> "$LOG_FILE"
        echo '```' >> "$LOG_FILE"
        echo "$ERRORS" >> "$LOG_FILE"
        echo '```' >> "$LOG_FILE"
        echo "[$TIMESTAMP] ERRORES DETECTADOS" >> /tmp/monitor-bot.log
        echo "$ERRORS" >> /tmp/monitor-bot.log
    fi
    
    # 2. Evolution API errors
    EVOL_ERRORS=$(docker logs buses-backend --since 1m 2>&1 | grep -iE "Evolution sendText.*HTTP [45]" | head -5)
    if [ -n "$EVOL_ERRORS" ]; then
        echo "---" >> "$LOG_FILE"
        echo "### ⚠️ Evolution API error — $TIMESTAMP" >> "$LOG_FILE"
        echo '```' >> "$LOG_FILE"
        echo "$EVOL_ERRORS" >> "$LOG_FILE"
        echo '```' >> "$LOG_FILE"
    fi
    
    # 3. Actividad entrante últimos 5 min
    ACTIVITY=$(docker logs buses-backend --since 5m 2>&1 | grep -c "WhatsApp entrante" || echo "0")
    if [ "$ACTIVITY" -eq 0 ]; then
        echo "---" >> "$LOG_FILE"
        echo "### 🔴 SIN ACTIVIDAD — $TIMESTAMP" >> "$LOG_FILE"
        echo "Cero mensajes entrantes en los últimos 5 minutos." >> "$LOG_FILE"
    fi
    
    # 4. Mensajes en BD últimos 3 min
    DB_COUNT=$(docker exec pg-buses-backend psql -U odoo -d buses_db -t -c "SELECT count(*) FROM rapitech_whatsapp_message WHERE create_date > now() - interval '3 minutes';" 2>/dev/null | tr -d ' ' || echo "ERROR")
    
    echo "[$TIMESTAMP] Check #$i: Actividad=$ACTIVITY, BD=$DB_COUNT" >> /tmp/monitor-bot.log
    
    sleep 60
done
