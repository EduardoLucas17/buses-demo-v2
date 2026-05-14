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


class TripTicketReport(models.AbstractModel):
    _name = "report.report_trip_ticket_template"
    _description = "Bus Ticket Report"

    def _get_report_values(self, docids, data=None):
        docs = self.env["trip.booking.line"].browse(docids)
        return {
            "doc_ids": docids,
            "doc_model": "trip.booking.line",
            "docs": docs,
        }
