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


class TripInformationReport(models.AbstractModel):
    _name = "report.dev_bus_booking_management_system.trip_pdf_template1"
    _description = "Trip Information PDF Report"

    def _get_report_values(self, docids, data=None):
        docs = self.env["trip.information"].browse(docids)
        return {
            "doc_ids": docs.ids,
            "doc_model": "trip.information",
            "docs": docs,
        }


# vim:expandtab:smartindent:tabstop=4:softtabstop=4:shiftwidth=4:
