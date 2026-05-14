# -*- coding: utf-8 -*-
MONEDAS_SOPORTADAS = ["PEN", "USD"]
SUPPORTED_CURRENCIES = MONEDAS_SOPORTADAS
MONEDAS_PRINCIPALES = ("PEN", "USD")
MONEDA_FALLBACK = MONEDAS_PRINCIPALES[0]

CURRENCY_DECIMALS = {}

DEFAULT_PAYMENT_METHOD_CODES = {
    "card",
    "visa",
    "mastercard",
    "tarjeta_mercadopago",
}

TRANSACTION_STATUS_MAPPING = {
    "pending": ("pending", "in_process", "in_mediation", "authorized"),
    "done": ("approved", "refunded"),
    "canceled": ("cancelled", "null"),
    "error": ("rejected",),
}
PAYMENT_METHODS_MAPPING = {
    "card": "debit_card,credit_card,prepaid_card",
    "paypal": "digital_wallet",
    "yape": "yape",
}
ERROR_MESSAGE_MAPPING = {
    "accredited": "Su pago ha sido acreditado.",
    "pending_contingency": "Estamos procesando su pago. En menos de 2 días hábiles le notificaremos por correo.",
    "pending_review_manual": "Estamos procesando su pago. Le notificaremos por correo si fue acreditado o si necesitamos más información.",
    "cc_rejected_bad_filled_card_number": "Revise el número de la tarjeta.",
    "cc_rejected_bad_filled_date": "Revise la fecha de vencimiento.",
    "cc_rejected_bad_filled_other": "Revise los datos ingresados.",
    "cc_rejected_bad_filled_security_code": "Revise el código de seguridad de la tarjeta.",
    "cc_rejected_blacklist": "No pudimos procesar su pago; use otra tarjeta.",
    "cc_rejected_call_for_authorize": "Debe autorizar el pago con esta tarjeta.",
    "cc_rejected_card_disabled": "Llame a su banco para activar la tarjeta o use otro medio de pago.",
    "cc_rejected_card_error": "No pudimos procesar su pago; revise los datos de la tarjeta.",
    "cc_rejected_duplicated_payment": "Ya realizó un pago por ese monto. Use otra tarjeta u otro medio.",
    "cc_rejected_high_risk": "No pudimos procesar su pago; use otra tarjeta.",
    "cc_rejected_insufficient_amount": "La tarjeta no tiene fondos suficientes.",
    "cc_rejected_invalid_installments": "Este medio de pago no permite cuotas.",
    "cc_rejected_max_attempts": "Alcanzó el límite de intentos. Elija otra tarjeta u otro medio.",
    "cc_rejected_other_reason": "El pago no se procesó; use otra tarjeta o contacte a su banco.",
}
