# -*- coding: utf-8 -*-
"""
Nodo PAX_LOOP_LOOKUP.

Lookup por DNI en batch para todos los pax pendientes.

Cuando hay varios pax con DNI sin nombre, hace lookup de TODOS en
una sola pasada y emite un solo mensaje con todos los nombres. Si
solo hay 1 pax, mensaje simple.

Pilar 2: ahorra turns. Pilar 1: tono natural — no decimos "tengo
registrado" (sugiere espionaje), sino "Confirmemos los datos".
"""

from __future__ import annotations

from ..helpers import env_from_config
from ..helpers.passenger_lookup import (
    do_passenger_lookup,
    split_lookup_name,
)
from ..state import (
    passengers_as_models,
    passengers_to_dicts,
)


def pax_loop_lookup(state, config):
    env = env_from_config(config)
    if not env:
        return {"last_outbound": "Error de configuración.", "needs_human": True}
    pcount = int(state.get("passenger_count") or 1)
    pax = passengers_as_models(state)

    # Todos los pax con DNI pero sin name_source (sin lookup todavía).
    pending = [(i, p) for i, p in enumerate(pax[:pcount]) if p.dni and not p.name_complete and not p.name_source]
    if not pending:
        return {"last_outbound": "", "current_step": "PAX_LOOP_LOOKUP"}

    update = {"current_step": "PAX_LOOP_LOOKUP"}
    found_lines = []
    not_found_dnis = []

    for idx, target in pending:
        result = do_passenger_lookup(env, target.dni)
        if result and result.get("found"):
            first, paternal, maternal = split_lookup_name(result)
            target.first_name = first
            target.paternal_surname = paternal
            target.maternal_surname = maternal
            raw_source = result.get("source") or "user"
            target.name_source = {
                "odoo_partner": "partner",
                "odoo_booking": "booking",
                "migo": "migo",
            }.get(raw_source, "user")
            pax[idx] = target
            # Email global desde partner — solo si state aún vacío.
            if (
                result.get("email")
                and not state.get("email")
                and not update.get("email")
                and result.get("source") in ("odoo_partner", "odoo_booking")
            ):
                update["email"] = result["email"]
                update["email_source"] = "partner"
            found_lines.append(f"• DNI *{target.dni}* — *{target.full_name}*")
        else:
            target.name_source = "user"
            target.first_name = None
            target.paternal_surname = None
            target.maternal_surname = None
            pax[idx] = target
            not_found_dnis.append(target.dni)

    update["passengers"] = passengers_to_dicts(pax)

    # Construir mensaje según resultado del batch.
    if found_lines and not not_found_dnis:
        if len(found_lines) == 1:
            line = found_lines[0].lstrip("• ")
            update["last_outbound"] = f"Confirmemos: {line}. ¿Está bien?"
        else:
            update["last_outbound"] = "Confirmemos los datos:\n\n" + "\n".join(found_lines) + "\n\n¿Está todo correcto?"
    elif found_lines and not_found_dnis:
        update["last_outbound"] = (
            "Estos son los datos que tengo:\n\n"
            + "\n".join(found_lines)
            + "\n\n"
            + f"Para el DNI *{not_found_dnis[0]}* necesito tu nombre "
            "completo (nombres y apellidos)."
        )
    else:
        update["last_outbound"] = (
            f"Para el DNI *{not_found_dnis[0]}* necesito tu nombre completo (nombres y apellidos)."
        )
    return update
