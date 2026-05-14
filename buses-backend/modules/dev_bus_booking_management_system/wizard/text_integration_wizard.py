# -*- coding: utf-8 -*-
##############################################################################
#
#    OpenERP, Open Source Management Solution
#    Copyright (C) 2004-2010 Devintelle Solutions (<http://devintellecs.com/>).
#
##############################################################################
import json
import urllib  # Python URL functions
import urllib.parse

from odoo import api, fields, models


class textlocal_wizard(models.TransientModel):
    _name = "textlocal.wizard"
    _description = "Textlocal SMS Send Wizard"

    name = fields.Char(string="Name", required=True)
    message = fields.Text("Message")
    company_id = fields.Many2one("res.company", string="Company", default=lambda self: self.env.user.company_id)
    sms_template_id = fields.Many2one("textlocal.sms.template", string="Mesage Template")

    @api.onchange("sms_template_id")
    def onchnage_template_id(self):
        for data in self:
            if data.sms_template_id:
                data.message = data.sms_template_id.message

    def send_message(self):
        # if not self.company_id.textlocal_allow:
        #     raise UserError(_('Please Configuration Textlocal on General Setting.'))

        if self.company_id.textlocal_allow:
            active_id = self._context.get("active_ids")
            apikey = str(self.company_id.textlocal_api_key)
            final_balance = ""
            message_status = ""
            failed_message_count = 0
            send_message_count = 0
            partner_ids = []
            textlocal_history_ids = []
            for partner_id in self.env["res.partner"].browse(active_id):
                partner_ids.append(partner_id.id)
                message_status = "sent"
                if not partner_id.mobile:
                    message_status = "failed"
                    failed_message_count += 1
                if partner_id.mobile:
                    numbers = str(partner_id.mobile)
                    message = str(self.message)
                    sender = "TXTLCL"
                    print(numbers)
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
                        "mobile": partner_id.mobile,
                        "state": message_status,
                        "partner_id": partner_id.id,
                        "email": partner_id.email,
                    }
                )
                textlocal_history_ids.append(textlocal_history_id)

            textlocal_sms_id = self.env["textlocal.sms"].create(
                {
                    "name": self.name,
                    "partner_id": [(6, 0, partner_ids)],
                    "message": self.message,
                    "state": "sent",
                    #                                                                'logs':log_detailss,
                    "balance": final_balance,
                    "failed_message_count": failed_message_count,
                    "send_message_count": send_message_count,
                }
            )
            if textlocal_history_ids:
                for histroy in textlocal_history_ids:
                    histroy.write(
                        {
                            "textlocal_sms_id": textlocal_sms_id and textlocal_sms_id.id or False,
                        }
                    )

            return {
                "view_mode": "form",
                "res_id": textlocal_sms_id.id,
                "res_model": "textlocal.sms",
                "view_type": "form",
                "type": "ir.actions.act_window",
            }


#
#
# vim:expandtab:smartindent:tabstop=4:softtabstop=4:shiftwidth=4:
