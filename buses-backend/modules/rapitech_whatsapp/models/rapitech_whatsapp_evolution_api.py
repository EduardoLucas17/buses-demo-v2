# -*- coding: utf-8 -*-
import base64
import logging
import re

import requests
from odoo import models
from odoo.exceptions import UserError

_logger = logging.getLogger(__name__)


class RapitechWhatsappEvolutionApi(models.AbstractModel):
    _name = "rapitech.whatsapp.evolution.api"
    _description = "Cliente HTTP Evolution API"

    def send_text(self, configuration, remote_contact, text, remote_jid_alt=None, sender_pn=None):
        """Envía un mensaje de texto por Evolution.

        WhatsApp suele usar ``remoteJid`` con sufijo ``@lid`` (identificador opaco). Si solo se envían los
        dígitos a ``sendText``, Evolution arma ``{digits}@s.whatsapp.net`` y suele fallar con
        ``exists: false``. Preferir ``remoteJidAlt`` / ``senderPn`` (JID PN) cuando vengan en el webhook,
        o pasar el JID completo ``...@lid`` (véase EvolutionAPI/evolution-api#2132).
        """
        configuration.ensure_one()
        base = (configuration.evolution_base_url or "").strip().rstrip("/")
        instance = (configuration.evolution_instance_name or "").strip()
        if not base or not instance:
            raise UserError("Falta URL base o nombre de instancia Evolution.")
        url = f"{base}/message/sendText/{instance}"
        number = self._evolution_send_destination(remote_contact, remote_jid_alt, sender_pn)
        payload = {"number": number, "text": text or ""}
        headers = {
            "Content-Type": "application/json",
            "apikey": (configuration.evolution_api_key or "").strip(),
        }
        try:
            response = requests.post(url, json=payload, headers=headers, timeout=60)
        except requests.RequestException as error:
            _logger.exception("Error de red al enviar WhatsApp")
            raise UserError("No se pudo enviar el mensaje por WhatsApp.") from error
        if response.status_code >= 400:
            _logger.warning(
                "Evolution sendText HTTP %s: %s",
                response.status_code,
                response.text,
            )
            raise UserError("Evolution devolvió un error al enviar el mensaje.")
        return True

    def send_image(
        self,
        configuration,
        remote_contact,
        image_bytes,
        caption="",
        filename="image.png",
        remote_jid_alt=None,
        sender_pn=None,
    ):
        """Envía una imagen base64 por Evolution.

        Endpoint: ``POST /message/sendMedia/{instance}`` con
        ``mediatype: 'image'``. Aceptamos `bytes` (PNG/JPEG) y los
        codificamos a base64 acá adentro — el caller pasa lo que devuelve
        Pillow / similar.

        Args:
            configuration: ``rapitech.whatsapp.configuration`` activa.
            remote_contact: JID del cliente (igual que ``send_text``).
            image_bytes: contenido binario de la imagen.
            caption: texto opcional que aparece debajo de la imagen.
            filename: nombre presentado en WhatsApp (default ``image.png``).
        """
        configuration.ensure_one()
        if not image_bytes:
            raise UserError("No se puede enviar imagen vacía por WhatsApp.")
        base = (configuration.evolution_base_url or "").strip().rstrip("/")
        instance = (configuration.evolution_instance_name or "").strip()
        if not base or not instance:
            raise UserError("Falta URL base o nombre de instancia Evolution.")
        url = f"{base}/message/sendMedia/{instance}"
        number = self._evolution_send_destination(remote_contact, remote_jid_alt, sender_pn)
        b64 = base64.b64encode(image_bytes).decode("ascii")
        payload = {
            "number": number,
            "mediatype": "image",
            "mimetype": "image/png",
            "media": b64,
            "fileName": filename,
            "caption": caption or "",
        }
        headers = {
            "Content-Type": "application/json",
            "apikey": (configuration.evolution_api_key or "").strip(),
        }
        try:
            response = requests.post(url, json=payload, headers=headers, timeout=90)
        except requests.RequestException as error:
            _logger.exception("Error de red al enviar imagen WhatsApp")
            raise UserError("No se pudo enviar la imagen por WhatsApp.") from error
        if response.status_code >= 400:
            _logger.warning(
                "Evolution sendMedia HTTP %s: %s",
                response.status_code,
                response.text,
            )
            raise UserError("Evolution devolvió un error al enviar la imagen.")
        return True

    def download_media_from_message(self, configuration, message_data):
        """Solicita a Evolution el contenido base64 asociado al mensaje de media."""
        configuration.ensure_one()
        base = (configuration.evolution_base_url or "").strip().rstrip("/")
        instance = (configuration.evolution_instance_name or "").strip()
        if not base or not instance:
            raise UserError("Falta URL base o nombre de instancia Evolution.")
        url = f"{base}/chat/getBase64FromMediaMessage/{instance}"
        headers = {
            "Content-Type": "application/json",
            "apikey": (configuration.evolution_api_key or "").strip(),
        }
        payloads = self._media_download_payload_candidates(message_data or {})
        last_error = ""
        for payload in payloads:
            try:
                response = requests.post(url, json=payload, headers=headers, timeout=90)
            except requests.RequestException as error:
                _logger.exception("Error de red al descargar adjunto WhatsApp")
                raise UserError("No se pudo descargar el adjunto de WhatsApp.") from error
            if response.status_code >= 400:
                last_error = response.text
                _logger.warning(
                    "Evolution getBase64FromMediaMessage HTTP %s: %s",
                    response.status_code,
                    response.text,
                )
                continue
            try:
                data = response.json()
            except ValueError as error:
                raise UserError("Evolution devolvió una respuesta inválida al descargar el adjunto.") from error
            base64_value = self._find_base64_value(data)
            if not base64_value:
                last_error = "sin base64 en respuesta"
                continue
            return {
                "base64": base64_value,
                "mimetype": data.get("mimetype") or data.get("mimeType") or "",
                "filename": data.get("fileName") or data.get("filename") or "",
                "raw_response": data,
            }
        if last_error:
            raise UserError("Evolution no pudo devolver el adjunto en base64.")
        raise UserError("Evolution no devolvió contenido base64 para el adjunto.")

    def fetch_connection_state(self, configuration):
        """GET /instance/connectionState/{instance} — pull state.

        Evolution responde:
            {"instance": {"instanceName": "<name>", "state": "open"}}

        Devuelve uno de:
          - 'open': conectado.
          - 'connecting': intentando conectar.
          - 'close': desconectado.
          - 'unknown': respuesta inválida.
        """
        configuration.ensure_one()
        base = (configuration.evolution_base_url or "").strip().rstrip("/")
        instance = (configuration.evolution_instance_name or "").strip()
        if not base or not instance:
            return "unknown"
        url = f"{base}/instance/connectionState/{instance}"
        headers = {
            "apikey": (configuration.evolution_api_key or "").strip(),
        }
        try:
            response = requests.get(url, headers=headers, timeout=15)
        except requests.RequestException as error:
            _logger.warning("fetch_connection_state network: %s", error)
            return "unknown"
        if response.status_code >= 400:
            _logger.warning(
                "Evolution connectionState HTTP %s: %s",
                response.status_code,
                response.text[:200],
            )
            return "unknown"
        try:
            data = response.json() or {}
        except ValueError:
            return "unknown"
        inst = data.get("instance") if isinstance(data, dict) else None
        state = (inst.get("state") if isinstance(inst, dict) else "") or ""
        state = state.lower()
        if state not in ("open", "connecting", "close"):
            return "unknown"
        return state

    def fetch_qr_code(self, configuration):
        """GET /instance/connect/{instance} — pull QRd para re-pairing.

        Útil cuando Evolution NO envía `qrcode.updated` por webhook.
        Si la instancia está conectada (state=open), Evolution suele
        responder sin QR. Si está en `close`/`connecting`, devuelve
        base64 con el QR fresco.

        Returns:
            str: data URL base64 del QR (`data:image/png;base64,...`)
                o cadena vacía si no hay QR disponible.
        """
        configuration.ensure_one()
        base = (configuration.evolution_base_url or "").strip().rstrip("/")
        instance = (configuration.evolution_instance_name or "").strip()
        if not base or not instance:
            return ""
        url = f"{base}/instance/connect/{instance}"
        headers = {
            "apikey": (configuration.evolution_api_key or "").strip(),
        }
        try:
            response = requests.get(url, headers=headers, timeout=20)
        except requests.RequestException as error:
            _logger.warning("fetch_qr_code network: %s", error)
            return ""
        if response.status_code >= 400:
            _logger.warning(
                "Evolution connect HTTP %s: %s",
                response.status_code,
                response.text[:200],
            )
            return ""
        try:
            data = response.json() or {}
        except ValueError:
            return ""
        # Evolution responde shapes variables:
        #   {'qrcode': {'base64': 'data:image/png;base64,...'}}
        #   {'base64': '...'}
        #   {'qr': '...'}
        if isinstance(data, dict):
            qrcode = data.get("qrcode")
            if isinstance(qrcode, dict):
                b64 = qrcode.get("base64") or qrcode.get("code") or ""
                if b64:
                    return b64
            for key in ("base64", "qr", "code"):
                value = data.get(key)
                if isinstance(value, str) and value.startswith("data:image"):
                    return value
        return ""

    def _evolution_send_destination(self, remote_contact, remote_jid_alt=None, sender_pn=None):
        """Construye el parámetro ``number`` de Evolution según tipo de JID."""
        raw = (remote_contact or "").strip()
        alt = (remote_jid_alt or "").strip()
        pn = (sender_pn or "").strip()

        for jid in (alt, pn):
            if jid and "@s.whatsapp.net" in jid.lower():
                return self._digits_from_whatsapp_jid(jid)

        if raw.lower().endswith("@lid"):
            return raw

        # Grupo
        if "@g.us" in raw.lower():
            return raw

        return self._normalize_whatsapp_number(raw)

    def _digits_from_whatsapp_jid(self, jid):
        local = (jid or "").strip().split("@")[0]
        digits = re.sub(r"\D", "", local)
        if not digits:
            raise UserError("Número de contacto inválido.")
        return digits

    def _find_base64_value(self, data):
        """Busca recursivamente una cadena base64 en la respuesta de Evolution."""
        if isinstance(data, dict):
            for key in ("base64", "media", "data", "file"):
                value = data.get(key)
                if isinstance(value, str) and value.strip():
                    raw = value.strip()
                    if "," in raw and raw.split(",", 1)[0].startswith("data:"):
                        raw = raw.split(",", 1)[1]
                    return raw
            for value in data.values():
                found = self._find_base64_value(value)
                if found:
                    return found
        if isinstance(data, list):
            for item in data:
                found = self._find_base64_value(item)
                if found:
                    return found
        return ""

    def _media_download_payload_candidates(self, message_data):
        """Genera variantes de payload para compatibilidad entre versiones de Evolution."""
        candidates = [{"message": message_data or {}}]
        if isinstance(message_data, dict) and isinstance(message_data.get("message"), dict):
            candidates.append({"message": message_data["message"]})
        return candidates

    def _normalize_whatsapp_number(self, remote_contact):
        """Solo dígitos con prefijo país (JID PN implícito)."""
        raw = (remote_contact or "").strip()
        digits = re.sub(r"\D", "", raw.split("@")[0])
        if not digits:
            raise UserError("Número de contacto inválido.")
        return digits
