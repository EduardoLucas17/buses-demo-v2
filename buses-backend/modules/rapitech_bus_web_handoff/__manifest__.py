# -*- coding: utf-8 -*-
{
    "name": "Rapitech Bus Web Handoff",
    "version": "18.0.0.0.0",
    "category": "Website",
    "license": "LGPL-3",
    "summary": "Puente WhatsApp → portal Odoo: el cliente termina la compra en la web.",
    "description": (
        "Controller `GET /my/bus/resume?token=…` que valida el token "
        "firmado generado por whatsapp_memory, resuelve la ruta y la fecha, y "
        "renderiza la página de selección de asientos del portal Odoo "
        "con los datos del chat (DNI, email, celular) pre-inyectados. "
        "Auto-rellena los inputs del primer pasajero al tocar un "
        "asiento; los asientos adicionales quedan editables a mano. "
        "El pago final va por el Checkout de Mercado Pago estándar "
        "— este módulo no toca la pasarela."
    ),
    "author": "Rapitech",
    "website": "https://www.rapitech.com",
    "depends": [
        "rapitech_whatsapp_bot_bus",
        # F-ARCH.6: rapitech_context_kiosk eliminado, contenidos absorbidos.
        "dev_bus_booking_management_system",
    ],
    "data": [
        "views/bus_seat_handoff_inherit.xml",
    ],
    "installable": True,
    "application": False,
}
