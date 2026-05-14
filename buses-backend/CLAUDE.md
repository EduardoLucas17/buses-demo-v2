# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Odoo 18 backend for a Peruvian bus-ticket booking platform. It hosts the LangGraph-based conversational bot (WhatsApp + kiosk channels), the bus catalog model, Mercado Pago / Yape payment integration, and the kiosk HTTP API. Runs in Docker against PostgreSQL 17.

## Live runtime vs source tree — important

There are **two parallel copies** of every custom module:

- `modules/<module_name>/` — git-tracked source tree (555 files committed).
- `addons/<module_name>/` — **what Odoo actually mounts and runs** (per `.env`: `CUSTOM_ADDONS=./addons` → `/var/lib/odoo/custom_addons`).

`addons/*` is in `.gitignore`; only a handful of files have been force-added to the live branch. Recent commits on `fix/nlu-robustness` modify files **under `addons/`**. When editing code that needs to take effect in the running container, edit the path under `addons/`. The two trees can drift (different quote styles, etc.), so do not assume `modules/<x>` and `addons/<x>` are identical — open the file you intend to ship.

## Docker / dev commands

Container names and ports come from `.env`:

- Odoo container: `buses-backend` on host port `8019` (internal `8069`), debugpy on `8888`.
- Postgres container: `pg-buses-backend` on host port `9888` (internal `5432`), user/pass `odoo`/`odoo`.
- Default working DB: `buses_db`.

Common operations (run from `buses-backend/`):

```bash
docker compose up -d                              # start odoo + postgres
docker compose logs -f web                        # tail Odoo logs
docker compose restart web                        # reload Python after code edits
docker exec -it buses-backend bash                # shell into Odoo container
docker exec pg-buses-backend psql -U odoo -d buses_db -c "SELECT ..."   # query DB
```

To update/install a module after schema or manifest changes, run inside the container:

```bash
odoo -c /etc/odoo/odoo.conf -d buses_db -u rapitech_bot_bus_booking --stop-after-init
```

VS Code debug attaches to the running container via `.vscode/launch.json` (`debugpy` on `localhost:8888`, with `addons/` mapped to `/var/lib/odoo/custom_addons`).

## Running tests

Odoo unit tests use `TransactionCase` and are tagged `post_install`. To run a single module's tests:

```bash
docker exec buses-backend odoo -c /etc/odoo/odoo.conf -d buses_db \
  -i rapitech_bot_engine --test-enable --stop-after-init --log-level=test
```

For end-to-end black-box testing of the WhatsApp bot, use the scripts in the **parent repo** at `../tests/`:

- `boundary_runner.py` posts messages to the live webhook (`http://localhost:8019/rapitech/whatsapp/incoming/<token>/messages-upsert`) and reads bot replies back out of `rapitech_whatsapp_message`.
- Conversation reset between scenarios deletes from `checkpoint_writes`, `checkpoint_blobs`, `checkpoints`, `rapitech_whatsapp_message`, `rapitech_whatsapp_conversation_state`, `rapitech_whatsapp_conversation_turn` (see `boundary_runner.cleanup()`).

## Module architecture

The bot stack is split into **engine → domain → channel** layers. Each layer is a separate Odoo module; channels inherit the domain and override only channel-specific output.

```
rapitech_ai              generic LLM config + tool registry
   ↑
rapitech_bot_engine      LangGraph runtime: builder, checkpointer, middleware,
                         OutputRenderer ABC, skills loader, intake pattern
   ↑
rapitech_bot_persona     bot identity (name, tone, emoji policy, system prompt)
   ↑
rapitech_bot_bus_booking DOMAIN: BookingState, deterministic router,
                         14 Pydantic NLU schemas, 23 graph nodes, 23 Jinja
                         templates, catalog/passenger/MP helpers, skills
                         (peru-spanish, cities-resolver, terminal-disambig).
   ↑                              ↑
rapitech_whatsapp_bot_bus    rapitech_kiosk_bot_bus
(WhatsApp channel)           (touch kiosk channel)
```

Adjacent modules:

- `dev_bus_booking_management_system` — third-party bus-catalog models (`bus.point`, `bus.route`, `bus.trip`, `bus.seat.layout`, `rapitech.kiosk.service`, etc.). Domain module depends on this.
- `rapitech_whatsapp` — Evolution API integration (webhook controller, dispatch, message log).
- `rapitech_whatsapp_ai` — generic AI layer for WhatsApp (no domain).
- `rapitech_mercado_pago` / `rapitech_mercado_pago_buses` / `rapitech_mercado_pago_whatsapp_buses` — payment providers (card checkout + Yape OTP via PCI API).
- `rapitech_bus_kiosk_api` — HTTP/JSON endpoints + voice planner for the touch kiosk.
- `rapitech_bus_web_handoff` — WhatsApp → Odoo web-portal handoff for completing payment in the browser.
- `rapitech_kiosk_brand` — kiosk visual identity served to the frontend at boot.

### LangGraph flow (bus booking)

`rapitech_bot_engine.graph.builder.build_graph(handlers, router, state_schema, checkpointer, middleware)` compiles a `StateGraph`. Topology: `START → router → handler_N → router → ... → __end__`. The router is **deterministic Python** (`rapitech_bot_bus_booking/graph/router.py`) — it never calls an LLM; it inspects `BookingState` slots in dependency order (origin → destination → date → search_trips → terminal disambig → pick_trip → pax_count → floor → seats → pax DNI loop → email → cellphone → summary → payment) and returns the next node name.

Each node is a **pure function** `node(state, config) -> state_delta`, lives under `modules/rapitech_bot_bus_booking/graph/nodes/<step>.py`, and is testable without Odoo. The AbstractModel `rapitech.bot.bus_booking` only orchestrates registration — it does not contain flow logic.

State is persisted via LangGraph's `PostgresSaver` into the `checkpoints`, `checkpoint_writes`, `checkpoint_blobs` tables, keyed by `thread_id` = WhatsApp JID. Schema migrations for these tables are applied idempotently at startup by `rapitech_bot_engine/graph/checkpointer.py::_ensure_checkpoint_schema()` (see that file's `task_path` column fix).

Channel-awareness is driven by `config['configurable']['channel']`. Default Jinja templates are channel-neutral; channel-specific output (PDF voucher on WhatsApp vs QR/seat-map image on kiosk) is injected via `OutputRenderer` subclasses (Strategy pattern in `rapitech_bot_engine/graph/output_renderer.py`).

### NLU schemas

`rapitech_bot_bus_booking/graph/schemas.py` defines ~14 Pydantic v2 schemas the LLM extracts into: `BookingIntake` (mega-schema, the main intake parse), plus narrower `JourneyExtraction`, `DateExtraction`, `DniExtraction`, `NameExtraction`, `EmailExtraction`, `PhoneExtraction`, `PaymentMethodExtraction`, `OtpExtraction`, `SeatsExtraction`, `FloorExtraction`, `PaxCountExtraction`, `RecommendationCategory`, `NameConfirmation`. **Bool fields are `bool | None`** (with `None` default) — this was a deliberate fix for a schema-validation crash when the LLM omitted a flag.

### Inquiry vs purchase mode

The router checks `state['inquiry_mode']` BEFORE the slot cascade and routes to the `INQUIRY` node when set. The intake node decides whether the user wants to browse/ask vs commit to buy. `confirm_yes` auto-transitions inquiry → purchase. Pricing flows are unified between inquiry and reserva.

## Known traps

- **Editing in `modules/` does nothing at runtime.** Only `addons/` is mounted into the container. See "Live runtime vs source tree" above.
- **Deleting `rapitech.whatsapp.conversation.state` alone does not reset the bot.** LangGraph checkpoints survive and the bot resumes mid-flow. Always also delete from `checkpoints`, `checkpoint_writes`, `checkpoint_blobs` for the same `thread_id` (the WhatsApp remote JID). The `boundary_runner.cleanup()` helper does this correctly.
- **`UndefinedColumn: task_path` on `checkpoint_writes`** indicates the table predates `langgraph-checkpoint-postgres` 3.0.5. `_ensure_checkpoint_schema()` is supposed to patch this on startup; if it didn't run, apply manually: `ALTER TABLE checkpoint_writes ADD COLUMN IF NOT EXISTS task_path TEXT NOT NULL DEFAULT '';`
- **`rapitech_context_kiosk` no longer exists.** It was absorbed into `rapitech_bot_bus_booking` in F-ARCH.6. Some docs/manifests still reference it — treat references as historical.
- **Code is in Spanish.** Module names, comments, log messages, templates and skill names are predominantly Spanish. New code/messages should match.

## QA and docs

- `../docs/bot-whatsapp-plan-pruebas.md` — 15-scenario test plan for the WhatsApp pipeline (webhook → reply).
- `../docs/qa-test-results.md` and `../docs/qa-chaos-results.md` — recorded QA runs against `localhost:8019`.
- `docs/research/ai_kiosk_best_practices.md` and `docs/review/langgraph_flow_review.md` — architectural notes.
- Each custom module ships a `RESUME.md` listing its models, dependencies, tests, and known issues — start there when picking up a new module.
