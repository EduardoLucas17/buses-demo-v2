# -*- coding: utf-8 -*-
{
    "name": "Rapitech — Mercado Pago Yape por WhatsApp (buses)",
    "version": "18.0.2.0",
    "category": "Accounting/Payment Providers",
    "license": "LGPL-3",
    "summary": "Cobro Yape por WhatsApp con API PCI de Mercado Pago para el kiosco de buses.",
    "description": (
        "Puente específico del dominio buses + canal WhatsApp: genera "
        "el token Yape con la API PCI de Mercado Pago (teléfono + OTP), "
        "crea el pago en servidor, concilia con `bus_sell`, refundea "
        "automáticamente si la venta falla después de aprobación y "
        "audita los intentos en `rapitech.whatsapp.yape.payment`."
    ),
    "author": "Rapitech",
    "website": "https://www.rapitech.com",
    "depends": [
        "dev_bus_booking_management_system",
        # F-ARCH.6: rapitech_context_kiosk eliminado, contenidos absorbidos.
        "rapitech_mercado_pago",
        "rapitech_whatsapp",
    ],
    "data": [
        "security/ir.model.access.csv",
    ],
    "installable": True,
    "application": False,
}
