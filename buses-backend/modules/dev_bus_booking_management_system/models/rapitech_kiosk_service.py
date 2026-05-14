# -*- coding: utf-8 -*-

import json
import logging
import random
import re
import string
import urllib.error
import urllib.parse
import urllib.request
from collections import defaultdict
from datetime import datetime, timedelta
from datetime import time as time_cls

import pytz
from odoo import api, fields, models
from odoo.exceptions import ValidationError

from .bus_seatmap_template import kiosk_split_row_seats

_logger = logging.getLogger(__name__)

MAX_SEATS_PER_HOLD = 5
DEFAULT_HOLD_TTL_SECONDS = 300
MIN_HOLD_TTL_SECONDS = 60
MAX_HOLD_TTL_SECONDS = 7200
# URL fija API MIGO RUC (documentación MIGO); el token sigue en ir.config_parameter.
MIGO_API_RUC_URL = "https://api.migo.pe/api/v1/ruc"


class RapitechKioskService(models.AbstractModel):
    _name = "rapitech.kiosk.service"
    _description = (
        "Servicio de negocio del kiosco (catálogo, búsqueda, reserva y venta; invocable con execute_kw o rutas HTTP)."
    )

    # -------------------------------------------------------------------------
    # Utilidades de tiempo / precio
    # -------------------------------------------------------------------------

    @api.model
    def _float_to_time_str(self, float_time):
        if float_time is None:
            return "00:00"
        float_time = float(float_time)
        hours = int(float_time)
        minutes = int(round((float_time - hours) * 60))
        return f"{hours:02d}:{minutes:02d}"

    @api.model
    def _float_to_time(self, float_time):
        float_time = float(float_time or 0)
        hours = int(float_time)
        minutes = int(round((float_time - hours) * 60))
        return time_cls(hour=hours % 24, minute=minutes)

    @api.model
    def _seat_category(self, seat):
        """Tipo de asiento para el front. Solo `standard` mientras no exista categoría en `bus.seat.layout`."""
        return "standard"

    @api.model
    def _route_trip_price(self, offer):
        """Única tarifa configurada: suma de precios del trayecto en la ruta (`_build_route_offer`)."""
        if not offer:
            return 0.0
        return float(offer["total_price"] or 0.0)

    @api.model
    def _seat_floor_number(self, bus_type, seat):
        """Planta desde layout_floor (plantilla de malla)."""
        return max(1, int(seat.layout_floor or 1))

    @api.model
    def _seat_journey_fare(self, seat, journey_lines):
        """Precio del trayecto para un asiento (delegado en ``route.line``)."""
        return self.env["route.line"].kiosk_sum_journey_fare_for_seat(journey_lines, seat)

    @api.model
    def _cleanup_expired_holds(self):
        self.env["rapitech.kiosk.seat.hold"].unlink_expired()

    # -------------------------------------------------------------------------
    # Rutas y viajes
    # -------------------------------------------------------------------------

    @api.model
    def _match_routes(self, origin_drop_id, dest_drop_id):
        """Rutas donde existe un trayecto **válido** origen→destino (no basta el dominio Odoo laxo)."""
        Route = self.env["route.route"]
        matched = Route.browse()
        for route in Route.search([("state", "=", "confirm")]):
            if self._build_route_offer(route, origin_drop_id, dest_drop_id):
                matched |= route
        return matched

    @api.model
    def _iter_service_offers(self, origin_drop_id, dest_drop_id):
        """Parejas (route, offer) sin duplicar trabajo respecto a `_match_routes` + `_build_route_offer`."""
        for route in self.env["route.route"].search([("state", "=", "confirm")]):
            offer = self._build_route_offer(route, origin_drop_id, dest_drop_id)
            if offer:
                yield route, offer

    @api.model
    def _build_route_offer(self, route, start_drop_id, end_drop_id):
        """Trayecto por `bus.droping.point` a lo largo de `route.line` en orden temporal.

        - Origen/destino se resuelven por **Many2many** `bus.point.dropping_point` (no hay singleton).
        - Solo cuenta un recorrido **contiguo**: cada tramo siguiente debe partir del `to_point`
          del tramo anterior (mismo `bus.point`).
        - No usa el dominio Odoo ``(from_drop en algún tramo) y (to_drop en otro)``, que admitía
          rutas imposibles o combinaciones no conectadas.
        """
        start_id = int(start_drop_id)
        end_id = int(end_drop_id)
        if start_id == end_id:
            return None
        start_dp_ids = {start_id}
        end_dp_ids = {end_id}
        route_lines = route.route_ids.sorted(key=lambda r: r.start_time)
        journey_lines = []
        journey_started = False
        reached_dest = False
        total_price = 0.0
        journey_start_time = False
        journey_end_time = False

        for line in route_lines:
            if not journey_started:
                if not start_dp_ids.intersection(line.from_point.dropping_point.ids):
                    continue
                journey_started = True
                journey_start_time = line.start_time
                journey_lines.append(line)
                total_price += float(line.price or 0.0)
                journey_end_time = line.end_time
                if end_dp_ids.intersection(line.to_point.dropping_point.ids):
                    reached_dest = True
                    break
                continue

            if line.from_point.id != journey_lines[-1].to_point.id:
                return None
            journey_lines.append(line)
            total_price += float(line.price or 0.0)
            journey_end_time = line.end_time
            if end_dp_ids.intersection(line.to_point.dropping_point.ids):
                reached_dest = True
                break

        if not journey_started or not reached_dest:
            return None

        return {
            "pickup_point": journey_lines[0].from_point,
            "destination_point": journey_lines[-1].to_point,
            "origin_drop_id": start_id,
            "dest_drop_id": end_id,
            "segment_count": len(journey_lines),
            "total_price": total_price,
            "journey_start_time": journey_start_time,
            "journey_end_time": journey_end_time,
            "lines": journey_lines,
        }

    @api.model
    def _ensure_trip(self, route, journey_date):
        Trip = self.env["trip.information"]
        if isinstance(journey_date, str):
            journey_date = fields.Date.from_string(journey_date)
        existing = Trip.search(
            [
                ("route_id", "=", route.id),
                ("bus_type", "=", route.bus_type_id.id),
                ("journey_date", "=", journey_date),
            ],
            limit=1,
        )
        if existing:
            return existing
        trip_day = route.trip_days or 0
        start_time_obj = self._float_to_time(route.start_time)
        end_time_obj = self._float_to_time(route.end_time)
        start_naive = datetime.combine(journey_date, start_time_obj)
        end_naive = datetime.combine(journey_date, end_time_obj) + timedelta(days=trip_day)
        user_tz = self.env.user.tz or "UTC"
        tz = pytz.timezone(user_tz)
        start_aware = tz.localize(start_naive).astimezone(pytz.UTC).replace(tzinfo=None)
        end_aware = tz.localize(end_naive).astimezone(pytz.UTC).replace(tzinfo=None)
        return Trip.create(
            {
                "route_id": route.id,
                "journey_date": journey_date,
                "start_state_time": start_aware,
                "end_date_time": end_aware,
                "bus_id": route.bus_id.id,
                "start_point": route.boarding_point.id,
                "end_point": route.drop_point.id,
                "bus_type": route.bus_type_id.id,
            }
        )

    @api.model
    def _trip_to_bus_front_payload(self, trip, offer):
        """Payload tipo `Bus` de `src/domain/booking/types.ts` (camelCase) + metadatos REQ."""
        route = trip.route_id
        bus_type = route.bus_id
        fleet = bus_type.fleet_vehicle_id
        company_name = fleet.name if fleet else (route.name or "")
        trip_price = self._route_trip_price(offer)
        amenities = fleet.amenity_ids.mapped("name") if fleet and fleet.amenity_ids else []
        sid = str(trip.id)
        Drop = self.env["bus.droping.point"].sudo()
        odrop = Drop.browse(offer.get("origin_drop_id") or 0)
        ddrop = Drop.browse(offer.get("dest_drop_id") or 0)
        origin_lbl = (odrop.name or "").strip() if odrop.exists() else ""
        dest_lbl = (ddrop.name or "").strip() if ddrop.exists() else ""
        return {
            "id": sid,
            "serviceId": sid,
            "company": company_name,
            "departureTime": self._float_to_time_str(offer["journey_start_time"]),
            "arrivalTime": self._float_to_time_str(offer["journey_end_time"]),
            "duration": route.duration or "",
            "price": {
                "standard": trip_price,
                "premium": trip_price,
            },
            "amenities": amenities,
            "seatsAvailable": trip.remaining_seat,
            "totalSeats": trip.total_seat,
            "platform": "",
            "baggage": "",
            "snackIncluded": False,
            "rating": 0.0,
            "reviewsCount": 0,
            "direct": (offer.get("segment_count") or 1) <= 1,
            "layout": bus_type.kiosk_layout_meta_payload(),
            "originName": origin_lbl or offer["pickup_point"].name,
            "destinationName": dest_lbl or offer["destination_point"].name,
            "routeId": route.id,
            "currency": self.env.company.currency_id.name,
        }

    @api.model
    def _occupied_seat_ids_for_trip(self, trip):
        """Asientos ocupados (venta confirmada), líneas en proceso o bloqueados por hold vigente."""
        self._cleanup_expired_holds()
        booked = (
            trip.trip_booking_line.filtered(lambda line: not line.is_cancelled and line.seat_id).mapped("seat_id").ids
        )
        holds = self.env["rapitech.kiosk.seat.hold"].search(
            [
                ("trip_id", "=", trip.id),
                ("expiration", ">=", fields.Datetime.now()),
            ]
        )
        held = holds.mapped("seat_line_ids.seat_id").ids
        return set(booked + held)

    # -------------------------------------------------------------------------
    # Métodos públicos (execute_kw)
    # -------------------------------------------------------------------------

    @api.model
    def _kiosk_default_origin_payload(self):
        """Origen por defecto del kiosco (``bus.droping.point``).

        Se configura en Ajustes → aplicación de reserva de buses / transporte → bloque
        «Kiosco (tótem de venta)» — «Ubicación de la máquina». No hace falta usar el menú
        técnico de Parámetros del sistema.

        ``city_label`` es el ``name`` del ``bus.point`` de la ciudad (igual que en SEARCH).
        """
        icp = self.env["ir.config_parameter"].sudo()
        raw = (icp.get_param("rapitech.kiosk.default_origin_id") or "").strip()
        if not raw.isdigit():
            return None
        drop = self.env["bus.droping.point"].browse(int(raw))
        if not drop.exists():
            return None
        name = (drop.name or "").strip()
        city_label = name
        zone = self.env["bus.point"].sudo().search([("dropping_point", "in", drop.id)], limit=1)
        if zone:
            city_label = (zone.name or "").strip() or name
        return {
            "id": drop.id,
            "name": name,
            "city_label": city_label,
        }

    @api.model
    def bus_catalog(self):
        """Catálogo: lista de ``bus.droping.point``; cada fila usa solo el ``name`` del modelo (dev_bus).

        Ciudad/terminal van en un único ``name`` si así lo cargan en Odoo. ``service_search`` usa ``id``.
        """
        today = fields.Date.context_today(self)
        Drop = self.env["bus.droping.point"]
        cities = []
        for point in Drop.search([]):
            code = "".join(part[0] for part in (point.name or "XX").split()[:3]).upper()[:5] or "C%s" % point.id
            cities.append(
                {
                    "id": point.id,
                    "name": point.name,
                    "code": code,
                    "img": "",
                }
            )
        max_date = today + timedelta(days=90)
        document_types = [
            {"code": "DNI", "label": "DNI"},
            {"code": "passport", "label": "Pasaporte"},
        ]
        document_validation = {
            "DNI": {
                "pattern": "^[0-9]{8}$",
                "length": 8,
                "description": "DNI Perú: exactamente 8 dígitos.",
            },
            "passport": {
                "pattern": "^.{4,32}$",
                "length_min": 4,
                "length_max": 32,
                "description": "Pasaporte: entre 4 y 32 caracteres.",
            },
        }

        # Ciudad (bus.point) → paradas (bus.droping.point). El kiosco elige primero ciudad luego terminal.
        location_zones = []
        BusPoint = self.env["bus.point"].sudo()
        for zone in BusPoint.search([]):
            stops = []
            for dp in zone.dropping_point:
                stops.append(
                    {
                        "id": dp.id,
                        "name": (dp.name or "").strip(),
                    }
                )
            stops.sort(key=lambda s: (s["name"] or "").lower())
            if stops:
                zn = (zone.name or "").strip()
                location_zones.append(
                    {
                        "id": zone.id,
                        "name": zn,
                        "city_label": zn,
                        "stops": stops,
                    }
                )
        location_zones.sort(key=lambda z: (z["name"] or "").lower())

        default_origin_zone_id = None
        def_payload = self._kiosk_default_origin_payload()
        if def_payload and def_payload.get("id"):
            oid = def_payload["id"]
            for z in location_zones:
                if any(s["id"] == oid for s in z["stops"]):
                    default_origin_zone_id = z["id"]
                    break

        if not location_zones:
            # Sin registros bus.point: una zona ficticia por parada para no romper el kiosco.
            for pt in cities:
                nm = pt["name"]
                txt = nm if isinstance(nm, str) else ""
                location_zones.append(
                    {
                        "id": pt["id"],
                        "name": txt,
                        "city_label": txt,
                        "stops": [{"id": pt["id"], "name": pt["name"]}],
                    }
                )
            if def_payload and def_payload.get("id"):
                default_origin_zone_id = def_payload["id"]

        return {
            "cities": cities,
            "location_zones": location_zones,
            "default_origin_zone_id": default_origin_zone_id,
            "catalog_hints": {
                "model": "bus.droping.point",
                "single_name_field": "name",
                "note": (
                    "location_zones: bus.point.name es la ciudad; stops son paradas. "
                    "city_label replica name. service_search(origin_id, dest_id) usa ids de parada."
                ),
            },
            "date_window": {
                "min_date": fields.Date.to_string(today),
                "max_date": fields.Date.to_string(max_date),
                "timezone": self.env.user.tz or "America/Lima",
            },
            "document_types": document_types,
            "document_validation": document_validation,
            "currency": self.env.company.currency_id.name,
            "default_origin": self._kiosk_default_origin_payload(),
        }

    # -------------------------------------------------------------------------
    # Autocompletado DNI: Partner / reservas Odoo → MIGO API v2
    # -------------------------------------------------------------------------

    @api.model
    def _split_name_nombre_apellido(self, full_name):
        """Parte nombre completo tipo padrón PE: apellido paterno, apellido materno, luego nombres.

        El kiosco usa «nombres» = nombres de pila y «apellidos» = ambos apellidos.
        Con 3+ palabras: las dos primeras → apellidos, el resto → nombres.
        Con 2 palabras: se asumen ambos apellidos (sin nombres en la cadena).
        Con 1 palabra: va a nombres (caso incompleto).
        """
        text = (full_name or "").replace(",", " ").strip()
        parts = text.split()
        if len(parts) >= 3:
            apellido = "%s %s" % (parts[0], parts[1])
            nombre = " ".join(parts[2:])
            return nombre, apellido
        if len(parts) == 2:
            return "", "%s %s" % (parts[0], parts[1])
        if len(parts) == 1:
            return parts[0], ""
        return "", ""

    @api.model
    def _lookup_partner_dni_odoo(self, dni):
        Partner = self.env["res.partner"].sudo()
        company = self.env.company
        partner = Partner.search(
            [
                ("vat", "=", dni),
                "|",
                ("company_id", "=", False),
                ("company_id", "=", company.id),
            ],
            limit=1,
        )
        if not partner:
            partner = Partner.search([("vat", "=", dni)], limit=1)
        return partner

    @api.model
    def _lookup_booking_line_dni_odoo(self, dni):
        Line = self.env["trip.booking.line"].sudo()
        return Line.search([("document_number", "=", dni)], order="id desc", limit=1)

    @api.model
    def _migo_fetch_dni(self, dni):
        """Consulta GET https://api.migo.pe/api/v2/dni/{dni} (Bearer). Ver https://docs.migo.pe/"""
        icp = self.env["ir.config_parameter"].sudo()
        token = (icp.get_param("rapitech.migo.api.token") or "").strip()
        base = (icp.get_param("rapitech.migo.api.base_url") or "https://api.migo.pe/api/v2").strip().rstrip("/")
        if not token:
            _logger.info("MIGO: defina ir.config_parameter rapitech.migo.api.token para consulta DNI externa.")
            return None
        url = "%s/dni/%s" % (base, urllib.parse.quote(dni))
        req = urllib.request.Request(
            url,
            headers={
                "Accept": "application/json",
                "Authorization": "Bearer %s" % token,
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:  # nosec B310 — URL hardcoded a Mercado Pago API
                payload = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            try:
                err_body = e.read().decode("utf-8")
                payload = json.loads(err_body) if err_body else {}
            except Exception:
                payload = {}
            _logger.warning("MIGO HTTP %s DNI %s: %s", e.code, dni, payload)
            return None
        except Exception as exc:
            _logger.warning("MIGO error consultando DNI %s: %s", dni, exc)
            return None
        if not payload.get("success"):
            return None
        raw_full = (payload.get("nombre") or "").strip()
        n, a = self._split_name_nombre_apellido(raw_full)
        return n, a, raw_full

    @api.model
    def _partner_cache_dni_after_migo(self, dni, display_name):
        """Persiste resultado MIGO en ``res.partner`` (vat = DNI) para no repetir consultas API."""
        name = (display_name or "").strip()
        if not name:
            return
        Partner = self.env["res.partner"].sudo()
        company = self.env.company
        partner = Partner.search(
            [
                ("vat", "=", dni),
                "|",
                ("company_id", "=", False),
                ("company_id", "=", company.id),
            ],
            limit=1,
        )
        if not partner:
            partner = Partner.search([("vat", "=", dni)], limit=1)
        vals = {
            "name": name,
            "vat": dni,
            "is_company": False,
        }
        try:
            if partner:
                partner.write({"name": name})
            else:
                Partner.create(vals)
        except Exception as exc:
            _logger.warning("No se pudo guardar res.partner para DNI %s: %s", dni, exc)

    @api.model
    def _partner_sync_email_from_kiosk_passenger(self, passenger):
        """Persiste el correo de contacto en ``res.partner`` (``vat`` = DNI) tras una venta kiosco."""
        email = (passenger.get("email") or "").strip()
        if not email:
            return
        dt = (passenger.get("document_type") or "DNI").strip().upper()
        dni = str(passenger.get("document_number") or passenger.get("dni") or "").strip()
        if dt != "DNI" or not re.fullmatch(r"[0-9]{8}", dni):
            return
        email = email[:254]
        Partner = self.env["res.partner"].sudo()
        partner = self._lookup_partner_dni_odoo(dni)
        first_name = (passenger.get("first_name") or passenger.get("nombre") or "").strip()
        paternal = (passenger.get("paternal_surname") or passenger.get("apellido") or "").strip()
        maternal = (passenger.get("maternal_surname") or "").strip()
        display_name = " ".join(x for x in (paternal, maternal, first_name) if x).strip()
        if not display_name:
            display_name = (partner.name if partner else "") or "Pasajero %s" % dni
        vals = {"email": email}
        try:
            if partner:
                partner.write(vals)
            else:
                Partner.create(
                    {
                        "name": display_name[:128],
                        "vat": dni,
                        "is_company": False,
                        "email": email,
                    }
                )
        except Exception as exc:
            _logger.warning("No se pudo sincronizar email en res.partner para DNI %s: %s", dni, exc)

    @api.model
    def bus_passenger_lookup(self, document_type=None, document_number=None):

        dt = (document_type or "DNI").strip().upper()
        dni = str(document_number or "").strip()
        if dt != "DNI":
            return {"found": False, "source": None, "nombre": "", "apellido": "", "email": None}
        if not re.fullmatch(r"[0-9]{8}", dni):
            raise ValidationError("[DNI_INVALID] El DNI debe tener 8 dígitos numéricos.")

        partner = self._lookup_partner_dni_odoo(dni)
        if partner:
            n, a = self._split_name_nombre_apellido(partner.name)
            pe = (partner.email or "").strip()
            return {
                "found": True,
                "source": "odoo_partner",
                "nombre": n,
                "apellido": a,
                "email": pe or None,
            }

        line = self._lookup_booking_line_dni_odoo(dni)
        if line:
            n = (line.customer or "").strip()
            a = " ".join(x for x in (line.paternal_surname or "", line.maternal_surname or "") if x).strip()
            if not a and n:
                n, a = self._split_name_nombre_apellido(n)
            cache_name = " ".join(
                filter(
                    None,
                    [line.customer, line.paternal_surname, line.maternal_surname],
                )
            ).strip()
            if not cache_name:
                cache_name = " ".join(x for x in (n, a) if x).strip()
            self._partner_cache_dni_after_migo(dni, cache_name)
            le = (line.email or "").strip()
            return {
                "found": True,
                "source": "odoo_booking",
                "nombre": n,
                "apellido": a,
                "email": le or None,
            }

        migo = self._migo_fetch_dni(dni)
        if migo:
            n, a, raw_full = migo
            cache_name = raw_full.strip() if raw_full else " ".join(x for x in (n, a) if x).strip()
            self._partner_cache_dni_after_migo(dni, cache_name)
            return {
                "found": True,
                "source": "migo",
                "nombre": n,
                "apellido": a,
                "email": None,
            }

        return {"found": False, "source": None, "nombre": "", "apellido": "", "email": None}

    @api.model
    def _lookup_partner_ruc_odoo(self, ruc):
        """Partner empresa con RUC (vat) en esta compañía o global."""
        Partner = self.env["res.partner"].sudo()
        company = self.env.company
        partner = Partner.search(
            [
                ("vat", "=", ruc),
                "|",
                ("company_id", "=", False),
                ("company_id", "=", company.id),
            ],
            limit=1,
        )
        if partner:
            return partner
        return Partner.search([("vat", "=", ruc)], limit=1)

    @api.model
    def _migo_fetch_ruc(self, ruc):
        """POST https://api.migo.pe/api/v1/ruc con ``token`` y ``ruc`` en JSON (docs MIGO)."""
        icp = self.env["ir.config_parameter"].sudo()
        token = (icp.get_param("rapitech.migo.api.token") or "").strip()
        if not token:
            _logger.info("MIGO RUC: defina ir.config_parameter rapitech.migo.api.token.")
            return None
        payload = {"token": token, "ruc": ruc}
        data = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(
            MIGO_API_RUC_URL,
            data=data,
            headers={"Content-Type": "application/json", "Accept": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=25) as resp:  # nosec B310 — URL hardcoded a Mercado Pago API
                body = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            try:
                err_body = e.read().decode("utf-8")
                err_json = json.loads(err_body) if err_body else {}
            except Exception:
                err_json = {}
            _logger.warning("MIGO HTTP %s RUC %s: %s", e.code, ruc, err_json)
            return None
        except Exception as exc:
            _logger.warning("MIGO error consultando RUC %s: %s", ruc, exc)
            return None
        return body if isinstance(body, dict) else None

    @api.model
    def _partner_cache_ruc_after_migo(self, ruc, display_name):
        """Actualiza o crea ``res.partner`` con RUC para próximas consultas."""
        name = (display_name or "").strip()
        if not name:
            return
        Partner = self.env["res.partner"].sudo()
        company = self.env.company
        partner = Partner.search(
            [
                ("vat", "=", ruc),
                "|",
                ("company_id", "=", False),
                ("company_id", "=", company.id),
            ],
            limit=1,
        )
        if not partner:
            partner = Partner.search([("vat", "=", ruc)], limit=1)
        vals = {
            "name": name,
            "vat": ruc,
            "is_company": True,
            "company_type": "company",
        }
        try:
            if partner:
                partner.write({"name": name})
            else:
                Partner.create(vals)
        except Exception as exc:
            _logger.warning("No se pudo guardar res.partner para RUC %s: %s", ruc, exc)

    @api.model
    def bus_ruc_lookup(self, ruc=None):
        """Razón social por RUC: primero ``res.partner`` (vat), luego MIGO v1; cache en partner."""
        ruc_clean = str(ruc or "").strip()
        if not re.fullmatch(r"\d{11}", ruc_clean):
            raise ValidationError("[RUC_INVALID] Ingrese un RUC de 11 dígitos.")

        partner = self._lookup_partner_ruc_odoo(ruc_clean)
        if partner:
            return {
                "found": True,
                "source": "odoo_partner",
                "business_name": (partner.name or "").strip(),
                "estado": None,
            }

        payload = self._migo_fetch_ruc(ruc_clean)
        if payload and payload.get("success"):
            nb = (payload.get("nombre_o_razon_social") or "").strip()
            est = (payload.get("estado_del_contribuyente") or "").strip() or None
            if nb:
                self._partner_cache_ruc_after_migo(ruc_clean, nb)
            return {
                "found": bool(nb),
                "source": "migo",
                "business_name": nb,
                "estado": est,
            }

        return {"found": False, "source": None, "business_name": "", "estado": None}

    @api.model
    def bus_service_search(self, origin_id, dest_id, journey_date, return_date=None):
        """Búsqueda de servicios por paradas (ids de bus.droping.point) y fechas."""
        if not origin_id or not dest_id or not journey_date:
            raise ValidationError("[SEARCH_MISSING_PARAMS] Se requieren origen, destino y fecha de viaje.")
        if isinstance(journey_date, str):
            journey_date = fields.Date.from_string(journey_date)
        outbound = []
        for route, offer in self._iter_service_offers(origin_id, dest_id):
            trip = self._ensure_trip(route, journey_date)
            outbound.append(self._trip_to_bus_front_payload(trip, offer))
        return_trips = []
        if return_date:
            if isinstance(return_date, str):
                return_date = fields.Date.from_string(return_date)
            for route, offer in self._iter_service_offers(dest_id, origin_id):
                trip = self._ensure_trip(route, return_date)
                return_trips.append(self._trip_to_bus_front_payload(trip, offer))
        return {
            "outbound": outbound,
            "return_trips": return_trips,
        }

    @api.model
    def _route_default_drop_ids(self, route):
        """Primer par de ids bus.droping.point para el tramo principal de la ruta."""
        if not route.boarding_point or not route.boarding_point.dropping_point:
            return None, None
        if not route.drop_point or not route.drop_point.dropping_point:
            return None, None
        start_drop = route.boarding_point.dropping_point[0].id
        end_drop = route.drop_point.dropping_point[0].id
        return start_drop, end_drop

    @api.model
    def _seat_to_front_dict(self, seat, occupied, seat_price, bus_type):
        """Un asiento alineado con `Seat` en types.ts (precio = tarifa por asiento en el trayecto)."""
        category = self._seat_category(seat)
        floor = self._seat_floor_number(bus_type, seat)
        status = "occupied" if seat.id in occupied else "available"
        return {
            "id": str(seat.name),
            "type": category,
            "status": status,
            "floor": floor,
            "price": round(float(seat_price or 0.0), 2),
            "row": seat.row,
            "column": seat.column or "",
            "seatRecordId": seat.id,
        }

    @api.model
    def bus_seat_map(self, service_id, origin_id=None, dest_id=None):
        """Plano REQ: plantilla por piso/fila/pasillo + lista plana para el front.

        Si se envían ``origin_id`` y ``dest_id`` (ids de parada / dropping, como en
        ``service_search``), la tarifa por asiento usa el mismo trayecto que la búsqueda.
        Si no, se usa el primer par de paradas por defecto de la ruta (compatibilidad).
        """
        self._cleanup_expired_holds()
        trip = self.env["trip.information"].browse(int(service_id))
        if not trip.exists():
            raise ValidationError("[SERVICE_NOT_FOUND] El servicio indicado no fue encontrado.")
        if not trip.bus_id:
            raise ValidationError("[NO_BUS_ASSIGNED] No hay bus asignado a este servicio.")
        bus_type = trip.bus_id
        occupied = self._occupied_seat_ids_for_trip(trip)
        route = trip.route_id
        if origin_id is not None and dest_id is not None:
            offer = self._build_route_offer(route, int(origin_id), int(dest_id))
        else:
            start_drop, end_drop = self._route_default_drop_ids(route)
            offer = self._build_route_offer(route, start_drop, end_drop) if start_drop and end_drop else None
        trip_ref_price = self._route_trip_price(offer)
        journey_lines = (offer or {}).get("lines") or []
        tpl = bus_type.seatmap_template_id
        seats_flat = []
        seats_by_floor_row = defaultdict(lambda: defaultdict(list))
        for seat in bus_type.seat_layout_ids:
            seat_price = self._seat_journey_fare(seat, journey_lines)
            payload = self._seat_to_front_dict(seat, occupied, seat_price, bus_type)
            seats_flat.append(payload)
            floor_num = payload["floor"]
            row_num = seat.row or 0
            seats_by_floor_row[floor_num][row_num].append(seat)

        floors_out = []
        for floor_num in sorted(seats_by_floor_row.keys()):
            row_map = seats_by_floor_row[floor_num]
            rows_out = []
            for row_num in sorted(row_map.keys()):
                row_seats = row_map[row_num]
                left_block, right_block = kiosk_split_row_seats(tpl, floor_num, row_num, row_seats)
                rows_out.append(
                    {
                        "rowNumber": row_num,
                        "leftSeats": [
                            self._seat_to_front_dict(
                                s,
                                occupied,
                                self._seat_journey_fare(s, journey_lines),
                                bus_type,
                            )
                            for s in left_block
                        ],
                        "rightSeats": [
                            self._seat_to_front_dict(
                                s,
                                occupied,
                                self._seat_journey_fare(s, journey_lines),
                                bus_type,
                            )
                            for s in right_block
                        ],
                        "aisleAfterLeftBlock": True,
                    }
                )
            floors_out.append(
                {
                    "floorNumber": floor_num,
                    "rows": rows_out,
                }
            )

        return {
            "serviceId": str(trip.id),
            "currency": self.env.company.currency_id.name,
            "price": {
                "standard": trip_ref_price,
                "premium": trip_ref_price,
            },
            "layout": bus_type.kiosk_layout_meta_payload(),
            "floors": floors_out,
            "seats": seats_flat,
            # Misma plantilla visual que dashboard / portal web (rejilla + precios por trayecto).
            "malla": bus_type.kiosk_malla_map_payload(occupied, journey_lines),
        }

    @api.model
    def bus_hold_create(
        self,
        service_id,
        seat_ids,
        ttl_seconds=None,
        ttl_minutes=None,
        whatsapp_remote_jid=None,
    ):
        """Reserva temporal. seat_ids: nombres de asiento. TTL por defecto 300 s (REQ / pago kiosco)."""
        self._cleanup_expired_holds()
        if not seat_ids:
            raise ValidationError("[HOLD_NO_SEATS] Debe indicar al menos un asiento.")
        if len(seat_ids) > MAX_SEATS_PER_HOLD:
            raise ValidationError("[HOLD_TOO_MANY_SEATS] No se pueden reservar más de cinco asientos por operación.")
        if ttl_minutes is not None:
            total_seconds = int(ttl_minutes * 60)
        else:
            total_seconds = int(ttl_seconds if ttl_seconds is not None else DEFAULT_HOLD_TTL_SECONDS)
        if total_seconds < MIN_HOLD_TTL_SECONDS or total_seconds > MAX_HOLD_TTL_SECONDS:
            raise ValidationError(
                "[HOLD_TTL_INVALID] El tiempo de reserva debe estar entre %s y %s segundos."
                % (MIN_HOLD_TTL_SECONDS, MAX_HOLD_TTL_SECONDS)
            )
        trip = self.env["trip.information"].browse(int(service_id))
        if not trip.exists():
            raise ValidationError("[SERVICE_NOT_FOUND] El servicio indicado no fue encontrado.")
        if not trip.bus_id:
            raise ValidationError("[NO_BUS_ASSIGNED] No hay bus asignado a este servicio.")
        bus_type = trip.bus_id
        expiration = fields.Datetime.now() + timedelta(seconds=total_seconds)
        occupied = self._occupied_seat_ids_for_trip(trip)
        Seat = self.env["bus.seat.layout"]
        resolved = []
        for name in seat_ids:
            seat = Seat.search(
                [
                    ("name", "=", str(name).strip()),
                    ("bus_type_id", "=", bus_type.id),
                ],
                limit=1,
            )
            if not seat:
                raise ValidationError("[SEAT_NOT_FOUND] El asiento %s no existe en este bus." % name)
            if seat.id in occupied:
                raise ValidationError("[SEAT_NOT_AVAILABLE] Los asientos solicitados no están disponibles.")
            resolved.append(seat)
        hold_vals = {
            "trip_id": trip.id,
            "expiration": expiration,
            "seat_line_ids": [(0, 0, {"seat_id": seat.id}) for seat in resolved],
        }
        if whatsapp_remote_jid:
            hold_vals["whatsapp_remote_jid"] = (whatsapp_remote_jid or "")[:255]
        hold = self.env["rapitech.kiosk.seat.hold"].create(hold_vals)
        seats_out = []
        route = trip.route_id
        start_drop_id, end_drop_id = self._route_default_drop_ids(route)
        offer = self._build_route_offer(route, start_drop_id, end_drop_id) if start_drop_id and end_drop_id else None
        journey_lines = (offer or {}).get("lines") or []
        for seat in resolved:
            seats_out.append(
                self._seat_to_front_dict(
                    seat,
                    occupied,
                    self._seat_journey_fare(seat, journey_lines),
                    bus_type,
                )
            )
        for item in seats_out:
            item["status"] = "occupied"
        total_amount = sum(s["price"] for s in seats_out)
        return {
            "hold_id": hold.id,
            "expiration": fields.Datetime.to_string(expiration),
            "expiration_iso": expiration.isoformat(),
            "ttl_seconds": total_seconds,
            "seats": seats_out,
            "total_amount": round(total_amount, 2),
            "currency": self.env.company.currency_id.name,
        }

    @api.model
    def bus_hold_release(self, hold_id):
        """Libera una reserva temporal."""
        hold = self.env["rapitech.kiosk.seat.hold"].browse(int(hold_id))
        if not hold.exists():
            raise ValidationError("[HOLD_NOT_FOUND] La reserva no fue encontrada.")
        hold.unlink()
        return {"success": True}

    @api.model
    def bus_hold_extend(self, hold_id, additional_seconds=None, additional_minutes=None):
        """Renueva la reserva Odoo sumando tiempo a la `expiration` actual.

        Caso de uso (audit ruflo #4, Fase 3): el pagador Yape vía WhatsApp
        a veces tarda en confirmar el OTP por SMS, y el hold original de
        300 s puede caducar justo cuando Mercado Pago iba a aprobar. El
        dispatcher llama a este método para dar 2 minutos extra en vez
        de descartar la reserva y generar un `HOLD_NOT_FOUND` al vender.

        Límites:
          - Si el hold ya expiró → `[HOLD_EXPIRED]` (no se resucita).
          - Extensión mínima 30 s, máxima 300 s — evita abuso si un
            atacante llama el endpoint en bucle.
          - El TTL total (desde creación) no puede superar
            `MAX_HOLD_TTL_SECONDS` para no pisar el límite del diseño.
        """
        self._cleanup_expired_holds()
        hold = self.env["rapitech.kiosk.seat.hold"].browse(int(hold_id))
        if not hold.exists():
            raise ValidationError("[HOLD_NOT_FOUND] La reserva no fue encontrada.")

        if additional_minutes is not None:
            delta_seconds = int(additional_minutes * 60)
        else:
            delta_seconds = int(additional_seconds if additional_seconds is not None else 120)

        MIN_EXTEND_SEC = 30
        MAX_EXTEND_SEC = 300
        if delta_seconds < MIN_EXTEND_SEC or delta_seconds > MAX_EXTEND_SEC:
            raise ValidationError(
                "[HOLD_EXTEND_INVALID] La extensión debe estar entre %d y %d segundos."
                % (MIN_EXTEND_SEC, MAX_EXTEND_SEC)
            )

        now = fields.Datetime.now()
        current_expiration = hold.expiration
        if not current_expiration or current_expiration <= now:
            # Ya expiró: no la resucitamos — el flujo debe crear un hold
            # nuevo (reconfirmando disponibilidad) en vez de heredar uno
            # muerto que pudo haber liberado sus asientos.
            raise ValidationError("[HOLD_EXPIRED] La reserva ya caducó; crea una nueva.")

        new_expiration = current_expiration + timedelta(seconds=delta_seconds)
        total_ttl = int((new_expiration - hold.create_date).total_seconds()) if hold.create_date else delta_seconds
        if total_ttl > MAX_HOLD_TTL_SECONDS:
            raise ValidationError("[HOLD_TTL_EXCEEDED] La reserva supera el TTL máximo (%ds)." % MAX_HOLD_TTL_SECONDS)

        hold.expiration = new_expiration
        ttl_left = int((new_expiration - now).total_seconds())
        return {
            "hold_id": hold.id,
            "expiration": fields.Datetime.to_string(new_expiration),
            "expiration_iso": new_expiration.isoformat(),
            "ttl_seconds_remaining": ttl_left,
            "extended_by_seconds": delta_seconds,
        }

    @api.model
    def bus_sell(
        self,
        hold_id,
        passengers,
        return_hold_id=None,
        return_passengers=None,
        skip_account_payment=False,
    ):
        """Confirma la venta a partir de un hold y los datos de pasajeros.

        Si ``skip_account_payment`` es True (p. ej. cobro ya registrado en pasarela externa como Mercado Pago),
        no crea ``account.payment`` duplicado; igualmente genera líneas de reserva y número de ticket.
        """
        self._cleanup_expired_holds()
        ticket_number = "".join(random.choices(string.ascii_uppercase + string.digits, k=6))
        total_lines, tickets_out, first_route = self._confirm_hold_sale(int(hold_id), passengers, ticket_number)
        if return_hold_id and return_passengers:
            total_return, tickets_return, route_return = self._confirm_hold_sale(
                int(return_hold_id), return_passengers, ticket_number
            )
            total_lines += total_return
            tickets_out += tickets_return
            payment_route = route_return or first_route
        else:
            payment_route = first_route
        for p in passengers:
            self._partner_sync_email_from_kiosk_passenger(p)
        if return_passengers:
            for p in return_passengers:
                self._partner_sync_email_from_kiosk_passenger(p)
        if skip_account_payment:
            payment = self.env["account.payment"]
        else:
            payment = self._create_kiosk_payment(total_lines, ticket_number, payment_route)
        paid = bool(payment) or bool(skip_account_payment)
        return {
            "booking_bundle_id": ticket_number,
            "ticket_number": ticket_number,
            "tickets": tickets_out,
            "total_amount": round(total_lines, 2),
            "payment_status": "paid" if paid else "pending",
            "payment_id": payment.id if payment else None,
            "currency": self.env.company.currency_id.name,
        }

    @api.model
    def _validate_passenger_document(self, passenger):
        """Reglas REQ / document_validation del catálogo (DNI Perú 8 dígitos)."""
        document_type = passenger.get("document_type") or "DNI"
        raw = passenger.get("document_number") or passenger.get("dni") or ""
        document_number = str(raw).strip()
        if document_type == "DNI":
            if not re.fullmatch(r"[0-9]{8}", document_number):
                raise ValidationError("[DOCUMENT_INVALID] El DNI debe tener exactamente 8 dígitos numéricos.")
        elif document_type in ("passport", "Passaporte"):
            if len(document_number) < 4 or len(document_number) > 32:
                raise ValidationError("[DOCUMENT_INVALID] El pasaporte debe tener entre 4 y 32 caracteres.")

    @api.model
    def _confirm_hold_sale(self, hold_identifier, passengers, ticket_number):
        hold = self.env["rapitech.kiosk.seat.hold"].browse(hold_identifier)
        if not hold.exists():
            raise ValidationError("[HOLD_NOT_FOUND] La reserva no fue encontrada o ha expirado.")
        if hold.expiration < fields.Datetime.now():
            hold.unlink()
            raise ValidationError("[HOLD_EXPIRED] La reserva ha expirado.")
        if not passengers or len(passengers) != len(hold.seat_line_ids):
            raise ValidationError("[PASSENGER_COUNT] Debe enviar un pasajero por cada asiento reservado.")
        for passenger in passengers:
            self._validate_passenger_document(passenger)
        trip = hold.trip_id
        route = trip.route_id
        pickup_drop = route.boarding_point.dropping_point[:1]
        drop_drop = route.drop_point.dropping_point[:1]
        pickup_id = pickup_drop.id if pickup_drop else False
        drop_id = drop_drop.id if drop_drop else False
        seat_lines = hold.seat_line_ids.sorted(
            key=lambda line: (line.seat_id.row or 0, line.seat_id.column or "", line.seat_id.name or "")
        )
        line_commands = []
        tickets_out = []
        total_lines = 0.0
        for passenger, seat_line in zip(passengers, seat_lines, strict=False):
            price_line = self._price_for_seat_on_trip(trip, seat_line.seat_id)
            vals = self._prepare_booking_line_vals(
                trip, seat_line.seat_id, passenger, price_line, pickup_id, drop_id, ticket_number
            )
            line_commands.append((0, 0, vals))
            total_lines += price_line
            tickets_out.append(
                {
                    "ticket_number": ticket_number,
                    "seat": seat_line.seat_id.name,
                    "amount": price_line,
                }
            )
        if line_commands:
            trip.write({"trip_booking_line": line_commands})
        route_ref = route
        hold.unlink()
        return total_lines, tickets_out, route_ref

    @api.model
    def _price_for_seat_on_trip(self, trip, seat):
        route = trip.route_id
        start_drop_id, end_drop_id = self._route_default_drop_ids(route)
        offer = self._build_route_offer(route, start_drop_id, end_drop_id) if start_drop_id and end_drop_id else None
        lines = (offer or {}).get("lines") or []
        if lines and seat:
            return self._seat_journey_fare(seat, lines)
        return self._route_trip_price(offer)

    @api.model
    def _prepare_booking_line_vals(self, trip, seat, passenger, price_line, pickup_id, drop_id, ticket_number):
        first_name = passenger.get("first_name") or passenger.get("nombre") or ""
        paternal = passenger.get("paternal_surname") or passenger.get("apellido") or ""
        maternal = passenger.get("maternal_surname") or ""
        document_type = passenger.get("document_type") or "DNI"
        document_number = passenger.get("document_number") or passenger.get("dni") or ""
        wants_inv = passenger.get("wants_invoice")
        if wants_inv is None:
            wants_inv = passenger.get("wantsInvoice")
        inv_vat = passenger.get("invoice_vat") or passenger.get("invoiceVat") or ""
        inv_name = passenger.get("invoice_business_name") or passenger.get("invoiceBusinessName") or ""
        return {
            "seat_id": seat.id,
            "customer": first_name,
            "paternal_surname": paternal,
            "maternal_surname": maternal,
            "document_type": document_type,
            "document_number": document_number,
            "phone": passenger.get("mobile") or passenger.get("phone") or "",
            "email": passenger.get("email") or "",
            "kiosk_wants_invoice": bool(wants_inv),
            "kiosk_invoice_vat": (inv_vat or "").strip()[:32],
            "kiosk_invoice_name": (inv_name or "").strip()[:256],
            "pickup": pickup_id,
            "drop": drop_id,
            "ticket_number": ticket_number,
            "booked": True,
            "price": price_line,
            "status": "confirm",
        }

    @api.model
    def _create_kiosk_payment(self, amount, ticket_number, route):
        """Replica el registro de cobro del wizard cuando hay diario de banco."""
        if amount <= 0 or not route:
            return self.env["account.payment"]
        journal = self.env["account.journal"].search([("type", "=", "bank")], limit=1)
        if not journal:
            _logger.warning("No hay diario de banco; no se registró pago contable.")
            return self.env["account.payment"]
        method_line = journal.inbound_payment_method_line_ids[:1]
        if not method_line:
            _logger.warning("El diario de banco no tiene línea de método de pago entrante.")
            return self.env["account.payment"]
        payment = self.env["account.payment"].create(
            {
                "payment_type": "inbound",
                "partner_type": "customer",
                "partner_id": self.env.company.partner_id.id,
                "passenger": ticket_number,
                "amount": amount,
                "currency_id": self.env.company.currency_id.id,
                "payment_method_line_id": method_line.id,
                "journal_id": journal.id,
                "date": fields.Date.context_today(self),
                "memo": "Bus Ticket Payment - %s" % ticket_number,
                "route_id": route.id,
            }
        )
        payment.action_post()
        return payment

    @api.model
    def bus_ticket_lookup(self, document_type=None, document_number=None, booking_code=None):
        """Consulta de tickets por documento o código de reserva."""
        domain = []
        if booking_code:
            domain = [("ticket_number", "=", booking_code.strip())]
        elif document_type and document_number:
            domain = [
                ("document_type", "=", document_type),
                ("document_number", "=", document_number.strip()),
            ]
        else:
            raise ValidationError("[LOOKUP_NO_CRITERIA] Se requiere código de reserva o tipo y número de documento.")
        lines = self.env["trip.booking.line"].search(domain)
        result = []
        for line in lines:
            trip = line.trip_id
            route = trip.route_id if trip else False
            fleet = route.bus_id.fleet_vehicle_id if route and route.bus_id else False
            status = "confirmed" if line.status == "confirm" else "pending"
            if line.is_cancelled:
                status = "pending"
            seat_t = self._seat_category(line.seat_id) if line.seat_id else "standard"
            if seat_t not in ("standard", "premium"):
                seat_t = "standard"
            result.append(
                {
                    "dni": line.document_number or "",
                    "passengerName": " ".join(
                        filter(None, [line.customer, line.paternal_surname, line.maternal_surname])
                    ).strip(),
                    "origin": trip.start_point.name if trip and trip.start_point else "",
                    "destination": trip.end_point.name if trip and trip.end_point else "",
                    "departureTime": self._float_to_time_str(route.start_time) if route else "",
                    "arrivalTime": self._float_to_time_str(route.end_time) if route else "",
                    "departureDate": fields.Date.to_string(trip.journey_date) if trip else "",
                    "seatNumber": line.seat_id.name if line.seat_id else "",
                    "seatType": seat_t,
                    "busCompany": fleet.name if fleet else "",
                    "busPlate": getattr(fleet, "license_plate", "") or "" if fleet else "",
                    "gate": "",
                    "duration": route.duration if route else "",
                    "status": status,
                }
            )
        return result

    @api.model
    def bus_ticket_print(self, document_type=None, document_number=None):
        """Solicitud de reimpresión de ticket desde el kiosco (mismo criterio que ``bus_ticket_lookup`` por documento)."""
        dt = (document_type or "").strip()
        num = (document_number or "").strip()
        if not dt or not num:
            raise ValidationError("[PRINT_NO_DOC] Se requiere tipo y número de documento.")
        Line = self.env["trip.booking.line"].sudo()
        line = Line.search(
            [("document_type", "=", dt), ("document_number", "=", num)],
            order="id desc",
            limit=1,
        )
        if not line:
            return {"ok": False, "error": "no_ticket"}
        _logger.info(
            "Kiosk ticket print: booking line %s document %s %s",
            line.id,
            dt,
            num,
        )
        return {
            "ok": True,
            "document_type": dt,
            "document_number": num,
            "passenger_name": " ".join(
                filter(None, [line.customer, line.paternal_surname, line.maternal_surname])
            ).strip(),
        }
