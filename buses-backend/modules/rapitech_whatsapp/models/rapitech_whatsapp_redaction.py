# -*- coding: utf-8 -*-
"""Helpers para ocultar PII en logs de WhatsApp.

El texto completo puede ser usado por módulos heredados para responder o
procesar el mensaje, pero **todo lo que se escribe al logger o se guarda en
campos de auditoría pasa por estas funciones** para no dejar DNI, correos,
celulares ni OTP en claro.
"""

import re

# Patrones intencionadamente permisivos: atrapamos tanto "DNI 12345678" como
# "12345678" suelto; el falso positivo (por ejemplo un código de 8 dígitos)
# solo afecta a los logs, no al texto real procesado por otros módulos.
_DNI_RE = re.compile(r"\b(\d{8})\b")
_PHONE_RE = re.compile(r"\b(\d{9})\b")
_OTP_RE = re.compile(r"(?<!\d)(\d{6})(?!\d)")
_EMAIL_RE = re.compile(r"\b([A-Za-z0-9._%+-]+)@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b")


def _redact_dni(match: "re.Match[str]") -> str:
    raw = match.group(1)
    return f"{raw[:2]}**{raw[-2:]}"


def _redact_phone(match: "re.Match[str]") -> str:
    raw = match.group(1)
    return f"{raw[:2]}***{raw[-2:]}"


def _redact_otp(match: "re.Match[str]") -> str:
    return "******"


def _redact_email(match: "re.Match[str]") -> str:
    local = match.group(1)
    domain = match.group(2)
    if len(local) <= 2:
        masked_local = local[0] + "*"
    else:
        masked_local = f"{local[0]}***{local[-1]}"
    return f"{masked_local}@{domain}"


def redact_pii_for_log(text: str) -> str:
    """Devuelve `text` con DNI/email/celular/OTP enmascarados.

    Diseñado para logger y para guardar en campos de auditoría que puedan
    leerse por soporte sin exponer datos reales. No usar para el texto que
    deben procesar otros módulos, porque ahí suelen necesitarse los valores reales.
    """
    if not text:
        return ""
    out = _EMAIL_RE.sub(_redact_email, text)
    out = _OTP_RE.sub(_redact_otp, out)
    out = _PHONE_RE.sub(_redact_phone, out)
    out = _DNI_RE.sub(_redact_dni, out)
    return out
