# -*- coding: utf-8 -*-
##############################################################################
#
#    OpenERP, Open Source Management Solution
#    Copyright (C) 2015 DevIntelle Consulting Service Pvt.Ltd (<http://www.devintellecs.com>).
#
#    For Module Support : devintelle@gmail.com  or Skype : devintelle
#
##############################################################################

from odoo import models


class TripHistoryReport(models.AbstractModel):
    _name = "report.dev_bus_booking_management_system.trip_history_tmpl"
    _description = "Route Trip History Report"

    def get_route_trip_details(self, wizard):
        domain = []
        if wizard.journey_date:
            domain.append(("journey_date", "=", wizard.journey_date))
        if wizard.route_id:
            domain.append(("route_id", "in", wizard.route_id.ids))

        trip_info_ids = self.env["trip.information"].search(domain, order="id desc")
        return trip_info_ids

    def _get_report_values(self, docids, data=None):
        docs = self.env["route.trip.history"].browse(docids)
        return {
            "doc_ids": docs.ids,
            "doc_model": "route.trip.history",
            "get_route_trip_details": self.get_route_trip_details,
            "docs": docs,
        }


# vim:expandtab:smartindent:tabstop=4:softtabstop=4:shiftwidth=4:
