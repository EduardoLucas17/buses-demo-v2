# -*- coding: utf-8 -*-
{
    "name": "Rapitech — Mercado Pago para kiosco de buses",
    "version": "18.0.1.0",
    "category": "Accounting/Payment Providers",
    "license": "LGPL-3",
    "summary": "Endpoints de Mercado Pago consumidos por el kiosco de buses (tarjeta y Yape web).",
    "description": (
        "Expone las rutas `/rapitech/kiosk/mercado_pago/*` que usa la "
        "aplicación React del tótem para pagar con tarjeta o Yape, y "
        "extiende `rapitech.kiosk.service` con la lógica de cobro "
        "contra Mercado Pago (public config + process payment). "
        "Puente dedicado: deja la capa Mercado Pago genérica libre de "
        "dependencias al módulo de buses."
    ),
    "author": "Rapitech",
    "website": "https://www.rapitech.com",
    "depends": [
        "rapitech_mercado_pago",
        "dev_bus_booking_management_system",
    ],
    "data": [],
    "installable": True,
    "application": False,
}
