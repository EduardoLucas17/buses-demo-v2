# -*- coding: utf-8 -*-


def migrate(cr, version):
    from odoo import SUPERUSER_ID, api

    env = api.Environment(cr, SUPERUSER_ID, {})
    if "route.line" not in env:
        return
    lines = env["route.line"].sudo().search([])
    for line in lines:
        p = line.price
        f1, f2 = line.price_first_floor, line.price_second_floor
        if p and (f1 or 0) == 0 and (f2 or 0) == 0:
            line.write(
                {
                    "price_first_floor": p,
                    "price_second_floor": p,
                }
            )
