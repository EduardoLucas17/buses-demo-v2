# -*- coding: utf-8 -*-
"""
Checkpointer Postgres para LangGraph.

Reusa la conexión de Postgres que ya tiene Odoo. ``PostgresSaver``
crea sus propias tablas (``checkpoints``, ``checkpoint_blobs``,
``checkpoint_writes``) — separadas de las tablas Odoo de negocio.

El checkpointer es un **singleton por base de datos**: se crea la
primera vez que se pide y se reusa para evitar abrir múltiples pools
de conexión.

Setup automático: la primera vez que se solicita un checkpointer,
se llama ``setup()`` para crear las tablas si no existen. Idempotente.

``get_checkpointer(env)`` lee la config de Odoo runtime
(``odoo.tools.config['db_*']`` + ``env.cr.dbname``). Requiere
``env`` — el caller es siempre un AbstractModel que lo tiene.
"""

from __future__ import annotations

import logging
import threading

_logger = logging.getLogger(__name__)

# Singletons keyed by database name.
# `_CHECKPOINTERS` mantiene la instancia ``PostgresSaver`` lista para
# usar. `_CONTEXT_MANAGERS` mantiene vivo el context manager devuelto
# por ``PostgresSaver.from_conn_string()`` — sin esto, el GC corre
# `__exit__` cuando el cm sale del scope, cerrando la conexión y
# dejando el saver inutilizable.
_CHECKPOINTERS = {}
_CONTEXT_MANAGERS = {}
_CHECKPOINTER_LOCK = threading.Lock()


def _build_dsn_from_env(env):
    """DSN desde el env Odoo runtime (path moderno)."""
    from odoo.tools import config as odoo_config

    db_name = env.cr.dbname
    host = odoo_config.get("db_host") or "localhost"
    port = odoo_config.get("db_port") or 5432
    user = odoo_config.get("db_user") or "odoo"
    password = odoo_config.get("db_password") or ""
    parts = [f"dbname={db_name}", f"host={host}", f"port={port}"]
    if user:
        parts.append(f"user={user}")
    if password:
        parts.append(f"password={password}")
    return db_name, " ".join(parts)


def get_checkpointer(env):
    """Devuelve el ``PostgresSaver`` (singleton por BD).

    Args:
        env: ``odoo.api.Environment``.

    Returns:
        Instancia ``PostgresSaver`` lista para usar con LangGraph.

    Raises:
        RuntimeError: si ``langgraph-checkpoint-postgres`` no está
            instalado.
    """
    try:
        from langgraph.checkpoint.postgres import PostgresSaver
        from psycopg import Connection
        from psycopg.rows import dict_row
    except ImportError as exc:
        raise RuntimeError(
            "langgraph-checkpoint-postgres no está instalado. Verifica external_dependencies del manifest."
        ) from exc

    db_name, dsn = _build_dsn_from_env(env)

    if db_name in _CHECKPOINTERS:
        return _CHECKPOINTERS[db_name]

    with _CHECKPOINTER_LOCK:
        if db_name in _CHECKPOINTERS:
            return _CHECKPOINTERS[db_name]
        # PostgresSaver.from_conn_string es un context manager. Lo
        # mantenemos abierto explícitamente (el pool vive con Odoo).
        # `from_conn_string` es un context manager generator que abre
        # la conexión en `__enter__` y la cierra en `__exit__`. Como
        # mantenemos el saver vivo para toda la vida del proceso,
        # NO usamos el CM — abrimos la conexión directamente y se la
        # pasamos al saver. La conexión se cierra al apagarse Odoo.
        conn = Connection.connect(
            dsn,
            autocommit=True,
            prepare_threshold=0,
            row_factory=dict_row,
        )
        saver = PostgresSaver(conn)
        _CONTEXT_MANAGERS[db_name] = conn  # mantener viva la conexión
        # `setup()` corre `CREATE INDEX CONCURRENTLY` que bloquea
        # esperando que terminen TODAS las transacciones activas. Si
        # corre dentro de la transacción HTTP del webhook, queda en
        # deadlock (la transacción HTTP espera que setup() termine,
        # setup() espera que la transacción HTTP termine).
        #
        # Solución: sólo correr setup() si las tablas no existen.
        # Idempotente y evita el deadlock en cada call post-instalación.
        if not _checkpoint_tables_exist(saver):
            try:
                saver.setup()
            except Exception:
                _logger.exception(
                    "PostgresSaver.setup() falló para %s; continúo igual.",
                    db_name,
                )
        _CHECKPOINTERS[db_name] = saver
        _logger.info(
            "Rapitech bot engine: checkpointer Postgres listo (%s).",
            db_name,
        )
    return _CHECKPOINTERS[db_name]


def _checkpoint_tables_exist(saver):
    """True si las tablas LangGraph ya están creadas (setup ya corrió).

    Chequea con autocommit aparte para no afectar la transacción del
    saver. Sin esto, cada request post-restart corre setup() →
    `CREATE INDEX CONCURRENTLY` → deadlock con la transacción HTTP.
    """
    try:
        with saver.conn.cursor() as cur:
            cur.execute(
                "SELECT 1 FROM information_schema.tables "
                "WHERE table_schema='public' "
                "AND table_name='checkpoints' LIMIT 1"
            )
            return cur.fetchone() is not None
    except Exception:
        return False
