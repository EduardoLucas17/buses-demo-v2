# -*- coding: utf-8 -*-
import base64
import binascii
import logging
import re

from odoo import api, fields, models

from .rapitech_whatsapp_redaction import redact_pii_for_log

_logger = logging.getLogger(__name__)


def _trace(env_or_context):
    """Devuelve el trace_id corto del contexto si se está dentro de un recordset,
    o cadena vacía si todavía no se propagó. Siempre seguro de interpolar en logs."""
    try:
        ctx = env_or_context.context if hasattr(env_or_context, "context") else env_or_context
        return (ctx or {}).get("rapitech_trace_id") or ""
    except Exception:  # pragma: no cover — defensivo
        return ""


class RapitechWhatsappDispatch(models.AbstractModel):
    _name = "rapitech.whatsapp.dispatch"
    _description = "Procesamiento de webhooks WhatsApp"

    @api.model
    def handle_messages_upsert_payload(self, payload):
        """Procesa el cuerpo JSON real enviado por Evolution (messages.upsert)."""
        event = (payload or {}).get("event")
        if event and event not in ("MESSAGES_UPSERT", "messages.upsert"):
            _logger.debug("Evento WhatsApp ignorado: %s", event)
            return {"received": True}
        data = (payload or {}).get("data") or {}
        key = data.get("key") or {}
        message = data.get("message") or {}
        remote_jid = key.get("remoteJid")
        remote_jid_alt = key.get("remoteJidAlt")
        sender_pn = key.get("senderPn")
        from_me = key.get("fromMe")
        if not remote_jid or from_me:
            return {"received": True}
        instance_name = (payload or {}).get("instance")
        configuration = self.env["rapitech.whatsapp.configuration"].get_by_instance_name(instance_name)
        if not configuration:
            _logger.warning(
                "[%s] No hay configuración WhatsApp para instance=%s",
                _trace(self.env) or "--------",
                instance_name,
            )
            return {"received": True}
        company = configuration.company_id
        trace_id = _trace(self.env)
        media_info = self._extract_media_info(message)
        text = self._extract_message_text(message)
        message_type = media_info.get("message_type") or ("text" if text else "unknown")
        attachment = self._create_media_attachment(configuration, remote_jid, media_info)
        payload_context = {
            "payload": payload or {},
            "data": data,
            "key": key,
            "message": message,
            "configuration": configuration,
            "company": company,
            "remote_contact": remote_jid,
            "remote_jid_alt": remote_jid_alt,
            "sender_pn": sender_pn,
            "text": text,
            "media_info": media_info,
            "attachment": attachment,
            "trace_id": trace_id,
        }
        message_model = self.env["rapitech.whatsapp.message"].sudo()
        values = self._prepare_incoming_message_values(payload_context)
        log = message_model.create(values)
        _logger.info(
            "[%s] WhatsApp entrante id=%s instance=%s contact=%s type=%s texto=%r",
            trace_id or "--------",
            log.id,
            instance_name,
            remote_jid,
            message_type,
            redact_pii_for_log(text)[:160],
        )
        self._handle_incoming_message(log, payload_context)
        self._after_incoming_message(log, payload_context)
        return {"received": True}

    # ------------------------------------------------------------------
    # Eventos secundarios de Evolution
    # ------------------------------------------------------------------

    @api.model
    def handle_messages_update_payload(self, payload):
        """MESSAGES_UPDATE: Evolution avisa cambio de estado de un mensaje
        (DELIVERED, READ, edited). Marcamos `delivered_at` / `read_at` en
        el log saliente correspondiente para que soporte vea si el
        cliente realmente leyó la respuesta del bot.

        Payload Evolution shape (mensaje propio reconocido por su `id`):
            {
                'event': 'messages.update',
                'data': {
                    'keyId': '...',
                    'remoteJid': '...',
                    'status': 'DELIVERY_ACK' | 'READ' | 'PLAYED' | ...,
                    'fromMe': True,
                },
            }
        """
        data = (payload or {}).get("data") or {}
        if isinstance(data, list):
            results = [self._apply_message_status(d) for d in data if isinstance(d, dict)]
            return {"received": True, "updated": sum(1 for r in results if r)}
        if isinstance(data, dict):
            updated = self._apply_message_status(data)
            return {"received": True, "updated": 1 if updated else 0}
        return {"received": True, "updated": 0}

    @api.model
    def _apply_message_status(self, entry):
        """Marca `delivered_at` / `read_at` en el message log según el
        `status` que reporta Evolution. Devuelve True si encontró el
        log y lo actualizó."""
        key_id = (entry.get("keyId") or entry.get("id") or "").strip()
        status = (entry.get("status") or "").upper()
        if not key_id:
            return False
        Message = self.env["rapitech.whatsapp.message"].sudo()
        log = Message.search([("remote_message_id", "=", key_id)], limit=1)
        if not log:
            return False
        now = fields.Datetime.now()
        values = {}
        if status in ("DELIVERY_ACK", "DELIVERED", "SERVER_ACK", "PENDING"):
            if not log.delivered_at:
                values["delivered_at"] = now
        elif status in ("READ", "PLAYED"):
            if not log.delivered_at:
                values["delivered_at"] = now
            if not log.read_at:
                values["read_at"] = now
        if values:
            log.write(values)
        return bool(values)

    @api.model
    def handle_presence_update_payload(self, payload):
        """PRESENCE_UPDATE: cliente está typing / recording / online.

        Útil para debounce: si el cliente está escribiendo, esperá a
        que termine antes de procesar el último mensaje. Por ahora
        sólo loggeamos — los módulos que quieran usarlo (memoria,
        dispatcher) sobreescriben este hook.

        Shape:
            {'event': 'presence.update', 'data': {'id': '<jid>',
             'presences': {'<jid>': {'lastKnownPresence': 'composing'}}}}
        """
        data = (payload or {}).get("data") or {}
        jid = data.get("id") or ""
        presences = data.get("presences") or {}
        for owner, info in presences.items():
            kind = (info or {}).get("lastKnownPresence") or ""
            _logger.debug(
                "WA presence %s for %s on %s",
                kind,
                owner,
                jid,
            )
        return {"received": True}

    @api.model
    def handle_connection_update_payload(self, payload):
        """CONNECTION_UPDATE: instancia se conecta / desconecta.

        Persiste el estado en la configuración de la instancia. Si
        cae a `close`, dispara alerta operativa por mail (si la
        compañía tiene admin con email).

        Shape:
            {'event': 'connection.update', 'instance': 'X',
             'data': {'state': 'open'|'connecting'|'close'}}
        """
        instance_name = (payload or {}).get("instance")
        configuration = (
            self.env["rapitech.whatsapp.configuration"]
            .sudo()
            .get_by_instance_name(
                instance_name,
            )
        )
        if not configuration:
            return {"received": True, "matched": False}
        data = (payload or {}).get("data") or {}
        state = (data.get("state") or "").lower() or "unknown"
        if state not in ("open", "connecting", "close"):
            state = "unknown"
        now = fields.Datetime.now()
        values = {
            "connection_state": state,
            "last_connection_at": now,
        }
        if state == "close":
            values["last_disconnect_at"] = now
        if state == "open":
            # Sesión apareada → QR ya no es válido. Limpiar para que el
            # form no muestre el bloque "QR para re-pairear" de un pairing
            # previo.
            values["last_qr_code"] = False
        configuration.write(values)
        if state == "close":
            self._notify_connection_alert(
                configuration,
                subject="WhatsApp desconectado",
                body=(
                    f"La instancia Evolution {configuration.evolution_instance_name} "
                    f"se desconectó. El bot no responde hasta que se restablezca "
                    f"la conexión (escanear QR si hace falta)."
                ),
            )
        return {"received": True, "state": state}

    @api.model
    def handle_qrcode_updated_payload(self, payload):
        """QRCODE_UPDATED: nuevo QR para re-pairear la sesión.

        Lo guardamos en `last_qr_code` (base64) para que el operador lo
        escanee desde el form de configuración sin abrir Evolution.

        Shape:
            {'event': 'qrcode.updated', 'instance': 'X',
             'data': {'qrcode': {'base64': 'data:image/png;base64,...'}}}
        """
        instance_name = (payload or {}).get("instance")
        configuration = (
            self.env["rapitech.whatsapp.configuration"]
            .sudo()
            .get_by_instance_name(
                instance_name,
            )
        )
        if not configuration:
            return {"received": True, "matched": False}
        data = (payload or {}).get("data") or {}
        qrcode = data.get("qrcode") or {}
        base64_str = qrcode.get("base64") or ""
        if not base64_str:
            return {"received": True, "qr": False}
        configuration.write(
            {
                "last_qr_code": base64_str,
                "last_qr_at": fields.Datetime.now(),
            }
        )
        return {"received": True, "qr": True}

    @api.model
    def handle_logout_instance_payload(self, payload):
        """LOGOUT_INSTANCE: la sesión WhatsApp fue cerrada (manual o
        forzada). Marca como `logged_out` y dispara alerta."""
        instance_name = (payload or {}).get("instance")
        configuration = (
            self.env["rapitech.whatsapp.configuration"]
            .sudo()
            .get_by_instance_name(
                instance_name,
            )
        )
        if not configuration:
            return {"received": True, "matched": False}
        now = fields.Datetime.now()
        configuration.write(
            {
                "connection_state": "logged_out",
                "last_connection_at": now,
                "last_disconnect_at": now,
            }
        )
        self._notify_connection_alert(
            configuration,
            subject="WhatsApp deslogueado",
            body=(
                f"La instancia Evolution {configuration.evolution_instance_name} "
                f"cerró sesión. Hay que escanear de nuevo el QR para "
                f"restablecer el bot."
            ),
        )
        return {"received": True}

    @api.model
    def _notify_connection_alert(self, configuration, subject, body):
        """Envía alerta al admin de la compañía cuando la conexión se
        cae o se cierra. Usa el modelo `mail.thread` del propio
        registro de configuración: queda como mensaje en el chatter y
        notifica a los followers que el operador ya tenga puestos.

        Si la configuración no tiene `mail.thread` (módulo base no lo
        agrega por default a este modelo), cae a `mail.message` con
        partner del admin.
        """
        if not configuration:
            return
        partner = configuration.company_id.partner_id
        try:
            self.env["mail.message"].sudo().create(
                {
                    "subject": subject,
                    "body": body,
                    "partner_ids": [(4, partner.id)] if partner else [],
                    "message_type": "notification",
                    "subtype_id": self.env.ref("mail.mt_comment").id,
                    "model": "rapitech.whatsapp.configuration",
                    "res_id": configuration.id,
                }
            )
        except Exception:
            _logger.exception("No se pudo crear mensaje de alerta de conexión.")

    @api.model
    def _prepare_incoming_message_values(self, payload_context):
        """Prepara los valores base del log entrante; módulos heredados pueden enriquecerlos."""
        media_info = payload_context.get("media_info") or {}
        attachment = payload_context.get("attachment")
        message_type = media_info.get("message_type") or ("text" if payload_context.get("text") else "unknown")
        return {
            "company_id": payload_context["company"].id,
            "direction": "incoming",
            "remote_contact": payload_context.get("remote_contact"),
            "remote_message_id": payload_context.get("key", {}).get("id") or False,
            "message_type": message_type,
            "body": payload_context.get("text") or "",
            "state": "received",
            "trace_id": payload_context.get("trace_id") or False,
            "attachment_id": attachment.id if attachment else False,
            "media_mimetype": media_info.get("mimetype") or False,
            "media_filename": media_info.get("filename") or False,
            "media_url": media_info.get("url") or False,
            "media_transcription_state": ("pending" if message_type == "audio" else "not_applicable"),
        }

    @api.model
    def _handle_incoming_message(self, log, payload_context):
        """Punto de entrada extensible para texto, audio y otros tipos de mensaje."""
        if log.message_type == "audio":
            return self._handle_incoming_audio_message(log, payload_context)
        if log.message_type == "text":
            return self._handle_incoming_text_message(log, payload_context)
        return False

    @api.model
    def _handle_incoming_text_message(self, log, payload_context):
        """Hook general: el módulo base solo registra; otros módulos deciden si responden."""
        return False

    @api.model
    def _handle_incoming_audio_message(self, log, payload_context):
        """Hook general para audio: el módulo base no transcribe ni responde automáticamente."""
        log.write({"media_transcription_state": "not_applicable"})
        return False

    @api.model
    def _after_incoming_message(self, log, payload_context):
        """Hook posterior al registro y manejo del mensaje entrante."""
        return False

    @api.model
    def _send_image_reply(self, log, payload_context, image_bytes, caption=""):
        """Envía una imagen al cliente (PNG) y la audita.

        Reusa la misma `configuration` y `remote_contact` que el path de
        texto. Pensado para mandar el plano de asientos antes del mensaje
        textual con el detalle.
        """
        configuration = payload_context["configuration"]
        remote_contact = payload_context.get("remote_contact")
        trace_id = payload_context.get("trace_id") or ""
        try:
            self.env["rapitech.whatsapp.evolution.api"].sudo().send_image(
                configuration,
                remote_contact,
                image_bytes,
                caption=caption,
                filename="plano_asientos.png",
                remote_jid_alt=payload_context.get("remote_jid_alt"),
                sender_pn=payload_context.get("sender_pn"),
            )
        except Exception:
            _logger.exception("send_image falló; sigo con texto.")
            return False
        self.env["rapitech.whatsapp.message"].sudo().create(
            {
                "company_id": payload_context["company"].id,
                "direction": "outgoing",
                "remote_contact": remote_contact,
                "message_type": "image",
                "body": caption or "",
                "state": "answered",
                "trace_id": trace_id or False,
            }
        )
        _logger.info(
            "[%s] WhatsApp saliente IMG contact=%s bytes=%s",
            trace_id or "--------",
            remote_contact,
            len(image_bytes or b""),
        )
        return True

    @api.model
    def _wa_sanitize_outbound(self, text):
        """Limpieza ligera del texto que va a WhatsApp.

        - Cierra `*` impares (evita que un bold sin cerrar se filtre a
          mensajes posteriores en algunos clientes).
        - Colapsa 3+ saltos de línea consecutivos a 2 (limpia ruido del LLM).
        - Trim de whitespace al final de cada línea.
        - No toca el contenido más allá de eso — respeto al LLM.
        """
        if not text:
            return text
        out = str(text)
        # Trim trailing whitespace por línea + colapsar newlines.
        lines = [ln.rstrip() for ln in out.split("\n")]
        out = "\n".join(lines)
        out = re.sub(r"\n{3,}", "\n\n", out)
        # Asteriscos impares: si hay número impar de `*` (descontando
        # backticks de bloques `**...**` raros), agregamos uno al final
        # para cerrar. Heurística simple — cuenta `*` no en code blocks.
        # Ignoramos contenido entre triple-backtick y backtick simple.
        in_code = False
        count = 0
        i = 0
        while i < len(out):
            ch = out[i]
            if ch == "`":
                # Skip code spans/blocks (no contamos asteriscos dentro).
                in_code = not in_code
                i += 1
                continue
            if not in_code and ch == "*":
                count += 1
            i += 1
        if count % 2 == 1:
            _logger.warning(
                "WhatsApp outbound: %s asteriscos (impar). Cerrando con `*` final para evitar bold sin cerrar.",
                count,
            )
            out = out + "*"
        return out

    @api.model
    def _send_text_reply(self, log, payload_context, text):
        """Envía una respuesta de texto y registra el mensaje saliente."""
        configuration = payload_context["configuration"]
        remote_contact = payload_context.get("remote_contact")
        trace_id = payload_context.get("trace_id") or ""
        text = self._wa_sanitize_outbound(text)
        self.env["rapitech.whatsapp.evolution.api"].sudo().send_text(
            configuration,
            remote_contact,
            text,
            remote_jid_alt=payload_context.get("remote_jid_alt"),
            sender_pn=payload_context.get("sender_pn"),
        )
        log.write({"response_text": text, "state": "answered"})
        self.env["rapitech.whatsapp.message"].sudo().create(
            {
                "company_id": payload_context["company"].id,
                "direction": "outgoing",
                "remote_contact": remote_contact,
                "message_type": "text",
                "body": text,
                "state": "answered",
                "trace_id": trace_id or False,
            }
        )
        _logger.info(
            "[%s] WhatsApp saliente contact=%s len=%s",
            trace_id or "--------",
            remote_contact,
            len(text or ""),
        )
        return True

    def _extract_message_text(self, message):
        text = (
            message.get("conversation")
            or (message.get("extendedTextMessage") or {}).get("text")
            or (message.get("documentMessage") or {}).get("caption")
            or (message.get("imageMessage") or {}).get("caption")
            or (message.get("videoMessage") or {}).get("caption")
            or ""
        )
        if isinstance(text, str) and text.strip():
            return text.strip()
        return ""

    @api.model
    def _extract_media_info(self, message):
        media_fields = (
            ("audioMessage", "audio"),
            ("pttMessage", "audio"),
            ("imageMessage", "image"),
            ("documentMessage", "document"),
            ("videoMessage", "video"),
            ("stickerMessage", "sticker"),
        )
        for field_name, message_type in media_fields:
            content = message.get(field_name)
            if not isinstance(content, dict):
                continue
            filename = (
                content.get("fileName") or content.get("filename") or content.get("title") or f"whatsapp-{message_type}"
            )
            return {
                "field_name": field_name,
                "message_type": message_type,
                "payload": content,
                "mimetype": content.get("mimetype") or content.get("mimeType") or "",
                "filename": filename,
                "url": content.get("url") or content.get("directPath") or "",
                "base64": self._extract_media_base64(content),
            }
        return {}

    @api.model
    def _extract_media_base64(self, content):
        """Busca una carga base64 directa en variantes comunes de payload Evolution."""
        for key in ("base64", "media", "data", "file"):
            value = content.get(key)
            if isinstance(value, str) and value.strip():
                raw = value.strip()
                if "," in raw and raw.split(",", 1)[0].startswith("data:"):
                    raw = raw.split(",", 1)[1]
                return raw
        return ""

    @api.model
    def _create_media_attachment(self, configuration, remote_contact, media_info):
        base64_value = media_info.get("base64") if media_info else ""
        if not base64_value:
            return self.env["ir.attachment"]
        try:
            base64.b64decode(base64_value, validate=True)
        except (binascii.Error, ValueError):
            _logger.warning("Media WhatsApp con base64 inválido; se registran solo metadatos.")
            return self.env["ir.attachment"]
        return (
            self.env["ir.attachment"]
            .sudo()
            .create(
                {
                    "name": media_info.get("filename") or "whatsapp-media",
                    "datas": base64_value,
                    "mimetype": media_info.get("mimetype") or "application/octet-stream",
                    "res_model": "rapitech.whatsapp.configuration",
                    "res_id": configuration.id,
                    "description": f"Adjunto WhatsApp recibido desde {remote_contact}",
                }
            )
        )
