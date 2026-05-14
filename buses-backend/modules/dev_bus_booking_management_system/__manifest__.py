# -*- coding: utf-8 -*-
##############################################################################
#
#    OpenERP, Open Source Management Solution
#    Copyright (C) 2015 DevIntelle Consulting Service Pvt.Ltd (<http://www.devintellecs.com>).
#
#    For Module Support : devintelle@gmail.com  or Skype : devintelle
#
##############################################################################

{
    "name": "Bus Booking Management System | Bus Ticket Reservation",
    "version": "18.0.0.0",
    "license": "LGPL-3",
    "sequence": 1,
    "category": "Generic Modules/Services",
    "description": """
Bus Booking Management Website Booking Website Booking Management Advance Bus Booking Online Bus Booking

    """,
    "summary": "Bus Booking Management Website Booking Website Booking Management Advance Bus Booking Online Bus Booking Bus Seat Reservation Management Bus Ticket Booking Management Bus Ticket Reservation",
    "depends": ["mail", "fleet", "account", "website", "portal"],
    "data": [
        "security/security.xml",
        "security/ir.model.access.csv",
        # 'data/data.xml',
        "data/passenger_mail.xml",
        "data/peru_demo_data.xml",
        "views/main_menu_view.xml",
        "views/bus_type.xml",
        "data/rapitech_migo_parameters.xml",
        # Base del app en Ajustes (view_dev_bus_booking_management_config_form) antes del inherit Rapitech.
        "views/res_config_settings_view.xml",
        "views/res_config_settings_views.xml",
        "views/bus_point.xml",
        # Tras las vistas base en bus_point.xml (view_bus_dropping_point_*).
        "views/bus_droping_point_views.xml",
        "views/route_route.xml",
        "views/route_line.xml",
        "views/trip_information.xml",
        #   'wizard/search_bus_ticket_wizard.xml',
        "wizard/bus_ticket_wizard.xml",
        "wizard/route_trip_info_history.xml",
        "wizard/passenger_detail_wizard.xml",
        "views/dashboard_menu.xml",
        "report/report_menu.xml",
        "report/trip_info_template.xml",
        "report/route_trip_info_history_template.xml",
        "wizard/cancel_ticket_wizard.xml",
        "views/cancel_ticket_history.xml",
        "report/report_trip_ticket.xml",
        "views/whatsapp_template.xml",
        "views/text_message_history.xml",
        "views/textlocal_integration_view.xml",
        "views/res_config_views.xml",
        # 'views/text_message_template.xml',
        "wizard/text_integration_wizard.xml",
        "wizard/bus_seatmap_layout_wizard_views.xml",
        "views/payment_view.xml",
        "views/trip_booking_line_information.xml",
        "views/fleet_vehicle_view.xml",
        "views/bus_amenities.xml",
        "views/cancellation_policy_view.xml",
        "views/bus_seatmap_template_views.xml",
        "portal_view/bus_menu.xml",
        "portal_view/bus_view.xml",
        "portal_view/bus_seat.xml",
        "portal_view/portal_bus_malla.xml",
        "portal_view/rapitech_bus_seat_inherit.xml",
        "portal_view/bus_ticket_print.xml",
    ],
    "assets": {
        "web.assets_frontend": [
            "dev_bus_booking_management_system/static/src/css/bus_seatmap_malla.css",
            "dev_bus_booking_management_system/static/src/css/portal_bus_malla.css",
        ],
        "web.assets_backend": [
            "dev_bus_booking_management_system/static/src/js/bus_dashboard_paint.js",
            "dev_bus_booking_management_system/static/src/css/bus_seatmap_preview.css",
            "dev_bus_booking_management_system/static/src/css/bus_seatmap_malla.css",
            "dev_bus_booking_management_system/static/src/css/dashboard_new.css",
            "dev_bus_booking_management_system/static/src/js/bus_seatmap_malla.js",
            "dev_bus_booking_management_system/static/src/js/bus_dashboard.js",
            "dev_bus_booking_management_system/static/src/js/bus_dashboard_floor_patch.js",
            "dev_bus_booking_management_system/static/src/xml/bus_dashboard_template.xml",
        ],
    },
    "demo": [],
    "test": [],
    "css": [],
    "qweb": [],
    "js": [],
    "images": ["images/main_screenshot.png"],
    "installable": True,
    "application": True,
    "auto_install": False,
    # author and support Details
    "author": "DevIntelle Consulting Service Pvt.Ltd",
    "website": "https://www.devintellecs.com",
    "maintainer": "DevIntelle Consulting Service Pvt.Ltd",
    "support": "devintelle@gmail.com",
    "price": 69.0,
    "currency": "EUR",
    #'live_test_url':'https://youtu.be/A5kEBboAh_k',
}

# vim:expandtab:smartindent:tabstop=4:softtabstop=4:shiftwidth=4:
