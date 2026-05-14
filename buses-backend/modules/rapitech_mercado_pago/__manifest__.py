# -*- coding: utf-8 -*-
{
    "name": "Rapitech Mercado Pago",
    "version": "18.0.0.1",
    "category": "Accounting/Payment Providers",
    "license": "LGPL-3",
    "summary": "Integración Mercado Pago para Perú reusable.",
    "description": (
        "Capa genérica Mercado Pago Perú: provider + transaction, "
        "monedas PEN y USD, Checkout Pro (preferencia, init_point, "
        "return, webhook) y página de sitio con Payment Brick + Yape. "
        "No depende de ningún módulo de dominio (buses, hotelería, etc.) "
        "— los puentes específicos los agregan módulos aparte como "
        "rapitech_mercado_pago_buses o rapitech_mercado_pago_whatsapp_buses."
    ),
    "author": "Rapitech",
    "website": "https://www.rapitech.com",
    "depends": ["payment", "website_sale"],
    "data": [
        "views/payment_mercado_pago_templates.xml",
        "views/mercado_pago_checkout_templates.xml",
        "views/payment_provider_views.xml",
        "data/payment_provider_data.xml",
    ],
    "auto_install": False,
    "installable": True,
}
