# -*- coding: utf-8 -*-
{
    "name": "Rapitech — Brand Contract Kiosk",
    "version": "18.0.1.1.0",
    "category": "Tools",
    "summary": (
        "Identidad visual del kiosk + persona del bot — driven desde Odoo y consumido por el frontend al boot."
    ),
    "description": """
Rapitech Kiosk Brand
====================

Modelo ``rapitech.kiosk.brand`` que provee al frontend kiosk la
identidad visual completa: nombre del bot, personalidad, colores
key (primary/secondary/tertiary/neutral/error), logo, fonts,
densidad táctil, idle attractor settings, idiomas habilitados.

Endpoint público
----------------

``GET /kiosk/api/brand`` (sin auth, no-cache; push real-time vía bus.bus) retorna JSON con
toda la identidad visual. El frontend lo fetchea al boot Electron,
expande las 6 key colors a las 27 paletas tonales M3 vía
``@material/material-color-utilities`` y monta como CSS custom
properties — Tailwind v4 las recoge automáticamente.

Cambiar ``bot_name='Sofia'`` o ``color_primary='#FF0000'`` en Odoo
admin refleja en el kiosk SIN rebuild ni redeploy.

Voice planner sync
------------------

El system prompt del voice planner (LangGraph) lee ``bot_name`` del
brand contract activo. Cliente cambia nombre → planner dice nuevo
nombre + frontend muestra nuevo nombre. Loop cerrado.

Defaults
--------

Si no hay record creado para una company, el endpoint retorna
defaults sensatos (Rumi / amarillo / violeta tertiary). Frontend
también bundlea defaults para arrancar offline.

NO hace
-------

- NO reemplaza ``rapitech.theme`` (theme técnico bus). Brand es
  identidad visual; theme es config técnica.
- NO sirve assets pesados (PNG/SVG) — usa ``ir.attachment`` /
  ``/web/image/`` para eso.
""",
    "license": "LGPL-3",
    "depends": [
        "base",
        "web",
        "bus",
    ],
    "data": [
        "security/ir.model.access.csv",
        "views/rapitech_kiosk_brand_views.xml",
        "data/rapitech_kiosk_brand_default.xml",
    ],
    "installable": True,
    "application": False,
    "author": "Rapitech",
    "website": "https://www.rapi.tech",
}
