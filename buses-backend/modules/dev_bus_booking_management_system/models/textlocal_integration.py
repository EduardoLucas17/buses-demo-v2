# -*- coding: utf-8 -*-
##############################################################################
#
#    OpenERP, Open Source Management Solution
#    Copyright (C) 2015 Devintelle Software Solutions (<http://devintellecs.com>).
#
##############################################################################
import json
import urllib  # Python URL functions
import urllib.parse

from odoo import fields, models


class textlocal_sms(models.Model):
    _name = "textlocal.sms"
    _description = "Textlocal SMS"

    name = fields.Char(string="Name", required=True)
    partner_id = fields.Many2many("res.partner", string="Partner")
    mobile_number = fields.Char(string="Mobile Number")
    message_send_by = fields.Selection(
        [("customer", "Customer"), ("mobile", "Mobile Number")], string="Message Send By", default="mobile"
    )
    message = fields.Text("Message")
    company_id = fields.Many2one("res.company", string="Company", default=lambda self: self.env.user.company_id)
    state = fields.Selection(
        [
            ("draft", "Draft"),
            ("sent", "Send Message"),
        ],
        "Status",
        default="draft",
    )
    logs = fields.Text("SMS Logs", readonly=True)
    balance = fields.Char("SMS Balance", readonly=True)
    # sms_template_id = fields.Many2one('textlocal.sms.template',string='Mesage Template')

    send_message_count = fields.Integer(string="SMS Send", readonly=True, copy=False)
    failed_message_count = fields.Integer(string="SMS Failed", readonly=True, copy=False)

    # @api.onchange('sms_template_id')
    # def onchnage_template(self):
    #     for data in self:
    #         if data.sms_template_id:
    #             data.message = data.sms_template_id.message

    def send_message(self):
        # if not self.company_id.textlocal_allow:
        #    raise UserError(_('Please Configuration Textlocal on General Setting.'))
        final_balance = ""
        send_message_count = 0
        failed_message_count = 0

        if self.company_id.textlocal_allow:
            apikey = str(self.company_id.textlocal_api_key)
            message_status = ""
            # final_balance = ''
            # send_message_count = 0
            # failed_message_count = 0
            if self.message_send_by == "customer":
                for partner_id in self.partner_id:
                    message_status = "sent"
                    if not partner_id.mobile:
                        message_status = "failed"
                        failed_message_count += 1
                    if partner_id.mobile:
                        numbers = str(partner_id.mobile)
                        message = str(self.message)
                        sender = "TXTLCL"
                        data = urllib.parse.urlencode(
                            {"apikey": apikey, "numbers": numbers, "message": message, "sender": sender}
                        )
                        data = data.encode("utf-8")
                        request = urllib.request.Request("https://api.textlocal.in/send/?")
                        f = urllib.request.urlopen(request, data)  # nosec B310 — URL hardcoded a textlocal API
                        fr = f.read()
                        response = json.loads(fr)
                        balance = response.get("balance")
                        if balance:
                            final_balance = response.get("balance")
                        if response.get("status") == "failure":
                            message_status = "failed"
                            failed_message_count += 1

                        if response.get("status") == "success":
                            send_message_count += 1

                    textlocal_history_id = self.env["textlocal.sms.history"].create(
                        {
                            "name": self.name,
                            "partner_id": partner_id.id,
                            "mobile": self.mobile_number,
                            "email": partner_id.email,
                            "state": message_status,
                            "textlocal_sms_id": self.id,
                        }
                    )
                    print("textlocal_history_id===============", textlocal_history_id)

            else:
                message_status = "sent"
                if self.mobile_number:
                    number = self.mobile_number.split(",")
                    for mobile_number in number:
                        numbers = str(91) + str(mobile_number)
                        message = str(self.message)
                        sender = "TXTLCL"
                        data = urllib.parse.urlencode(
                            {"apikey": apikey, "numbers": numbers, "message": message, "sender": sender}
                        )
                        data = data.encode("utf-8")
                        request = urllib.request.Request("https://api.textlocal.in/send/?")
                        f = urllib.request.urlopen(request, data)  # nosec B310 — URL hardcoded a textlocal API
                        fr = f.read()
                        response = json.loads(fr)
                        balance = response.get("balance")
                        if balance:
                            final_balance = response.get("balance")

                        if response.get("status") == "failure":
                            message_status = "failed"
                            failed_message_count += 1

                        if response.get("status") == "success":
                            send_message_count += 1

                        textlocal_history_id = self.env["textlocal.sms.history"].create(
                            {
                                "name": self.name,
                                "partner_id": False,
                                "mobile": numbers,
                                "email": "",
                                "state": message_status,
                                "textlocal_sms_id": self.id,
                            }
                        )

        self.write(
            {
                "balance": final_balance,
                "state": "sent",
                "failed_message_count": failed_message_count,
                "send_message_count": send_message_count,
            }
        )

        return True


# vim:expandtab:smartindent:tabstop=4:softtabstop=4:shiftwidth=4:
