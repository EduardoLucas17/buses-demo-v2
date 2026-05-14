# Rapitech Bot Engine

## Purpose

Runtime LangGraph agnóstico para agentes de IA

## Models

- `rapitech.bot.engine` — define en `models/rapitech_bot_engine.py`.

## Dependencies

- `rapitech_ai`

## Tests

- `tests/test_engine_base.py` — ver el archivo para detalles.
- `tests/test_output_renderer.py` — ver el archivo para detalles.
- `tests/test_skills_loader.py` — ver el archivo para detalles.
- `tests/test_templating.py` — ver el archivo para detalles.
- `tests/test_threading.py` — ver el archivo para detalles.

## Known Issues & Fixes

### 🐛 `UndefinedColumn: task_path` al invocar LangGraph

**Síntoma:** El bot WhatsApp recibe mensajes pero nunca responde. En logs:
`UndefinedColumn: column "task_path" of relation "checkpoint_writes" does not exist`

**Causa:** Las tablas de checkpoint (`checkpoint_writes`, etc.) se crearon con una
versión anterior de `langgraph-checkpoint-postgres` (< 3.0.5) que no incluía la
columna `task_path`. Al actualizar el paquete Python sin migrar el schema, el
`PostgresSaver` falla al escribir checkpoints.

**Fix (manual):**
```sql
ALTER TABLE checkpoint_writes ADD COLUMN IF NOT EXISTS task_path TEXT NOT NULL DEFAULT '';
```

**Fix (automático):** `graph/checkpointer.py` ejecuta `_ensure_checkpoint_schema()`
al inicializar el checkpointer, que aplica ésta y futuras migraciones de schema
de forma idempotente. No requiere intervención manual.
