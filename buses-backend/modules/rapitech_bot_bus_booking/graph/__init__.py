# -*- coding: utf-8 -*-
"""
Grafo del dominio bus_booking.

Submódulos:

- ``state``: BookingState TypedDict + Passenger Pydantic + helpers.
- ``router``: route(state) determinístico.
- ``schemas/``: schemas Pydantic NLU (split por área).
- ``helpers/``: helpers de catálogo bus, passenger lookup, MP, format.
- ``nodes/``: 23 nodos del flujo (1 archivo cada uno).
- ``templates/``: 23 templates Jinja.
"""
