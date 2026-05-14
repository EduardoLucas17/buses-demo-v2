import type { Passenger } from '@/src/types';
import type { KioskDocumentConfig } from '@/src/application/kiosk/kioskDocumentStore';
import type { DocumentValidationRulePayload } from '@/src/domain/booking/kioskDtos';

function resolveRule(
  documentType: string,
  validation: KioskDocumentConfig['document_validation']
): DocumentValidationRulePayload | undefined {
  const keys = Object.keys(validation);
  const exact = keys.find(k => k === documentType);
  if (exact) return validation[exact];
  const ci = keys.find(k => k.toLowerCase() === documentType.toLowerCase());
  return ci ? validation[ci] : undefined;
}

export function getDocumentRule(
  documentType: string,
  cfg: KioskDocumentConfig
): DocumentValidationRulePayload | undefined {
  return resolveRule(documentType || 'DNI', cfg.document_validation);
}

/**
 * Defensa contra **ReDoS** (fix H1 del audit ruflo):
 * - Ningún documento legítimo (DNI, RUC, pasaporte, CE) supera los 32 caracteres;
 *   cortamos la entrada antes del regex para que un valor malicioso de 100 KB
 *   no provoque backtracking catastrófico.
 * - Cortamos también el patrón si el backend envía algo anormal.
 * - Cacheamos el regex compilado por patrón — evita recompilar en cada pulsación
 *   del teclado (perf) y reduce la superficie si un patrón tóxico llegase igual.
 */
const MAX_DOCUMENT_NUMBER_CHARS = 32;
const MAX_PATTERN_CHARS = 200;

const compiledRegexCache = new Map<string, RegExp | null>();

function compilePatternSafely(pattern: string): RegExp | null {
  if (pattern.length > MAX_PATTERN_CHARS) return null;
  const cached = compiledRegexCache.get(pattern);
  if (cached !== undefined) return cached;
  try {
    /** Anclamos el patrón: impide que un patrón sin `^`/`$` haga un match
     *  parcial que dispare backtracking en la cola del valor. */
    const anchored = /^[\^$]/.test(pattern) ? pattern : `^(?:${pattern})$`;
    const re = new RegExp(anchored);
    compiledRegexCache.set(pattern, re);
    return re;
  } catch {
    compiledRegexCache.set(pattern, null);
    return null;
  }
}

export function validateDocumentNumber(
  documentType: string,
  value: string,
  cfg: KioskDocumentConfig
): boolean {
  const rule = getDocumentRule(documentType, cfg);
  const v = value.trim();
  if (v.length > MAX_DOCUMENT_NUMBER_CHARS) return false;
  if (!rule) return v.length > 0;
  if (rule.pattern) {
    const re = compilePatternSafely(rule.pattern);
    if (!re) return false;
    return re.test(v);
  }
  if (typeof rule.length === 'number') {
    return v.length === rule.length;
  }
  const min = rule.length_min ?? 1;
  const max = rule.length_max ?? 999;
  return v.length >= min && v.length <= max;
}

/**
 * DNI tecleado a mano (solo hasta 8 dígitos) vs. payload de lector (PDF417 / OCR del reverso del DNIe, etc.).
 */
export function shouldTreatDniInputAsBarcodePayload(raw: string): boolean {
  const t = raw;
  if (!t) return false;
  if (/[^\d]/.test(t)) return true;
  return t.length > 8;
}

/**
 * Corrida de dígitos al **inicio** del payload OCR/PDF417 del reverso: **2 dígitos de prefijo** (p. ej. ``01``,
 * u otro código; no se asume un valor fijo) y a **partir del 3.er dígito** van las **8 cifras del DNI**.
 * El primer ``\\d{8}`` global sería ``01736122`` (incorrecto).
 */
export function extractPeDniFromLeadingDigitRun(raw: string): string | null {
  const t = raw.replace(/^\uFEFF/, '').trimStart();
  let i = 0;
  while (i < t.length && t[i]! >= '0' && t[i]! <= '9') i += 1;
  const run = t.slice(0, i);
  if (run.length >= 10) return run.slice(2, 10);
  if (run.length === 8) return run;

  const digitsOnly = raw.replace(/\D/g, '');
  /** Prefijo de 2 cifras y luego texto/no dígitos: la corrida inicial es solo ``01`` (u otro); el DNI sigue en la cadena global de dígitos. */
  if (run.length === 2 && digitsOnly.length >= 10 && digitsOnly.startsWith(run)) {
    return digitsOnly.slice(2, 10);
  }

  return null;
}

/**
 * Extrae el **número de DNI (8 dígitos)** desde el texto crudo del reverso del DNIe azul (RENIEC): la zona de
 * lectura mecánica / PDF417 suele mezclar apellidos, nombres, DNI, fechas, **código de ficha** (otro bloque de 8
 * dígitos), ubigeo, mesa de votación, etc. No basta con el primer ``\\d{8}`` (podría ser la ficha u otro código).
 *
 * Heurística: puntuar cada bloque de 8 dígitos según etiquetas (DNI, PER, MRZ) y penalizar contexto de ficha/mesa/ubigeo.
 */
export function extractPeruvianDniFromReniecMachineRead(raw: string): string {
  const s = raw.replace(/\r/g, '\n');
  const fromLead = extractPeDniFromLeadingDigitRun(s);
  if (fromLead && /^\d{8}$/.test(fromLead)) {
    return fromLead;
  }

  const digitsOnly = s.replace(/\D/g, '');
  let leadRunLen = 0;
  const ts = s.replace(/^\uFEFF/, '').trimStart();
  while (leadRunLen < ts.length && ts[leadRunLen]! >= '0' && ts[leadRunLen]! <= '9') leadRunLen += 1;

  const matches = [...s.matchAll(/\d{8}/g)];
  if (matches.length === 0) {
    const digits = digitsOnly;
    if (digits.length >= 8) return digits.slice(-8);
    return digits.slice(0, 8);
  }
  if (matches.length === 1) {
    const m0 = matches[0][0];
    const idx = matches[0].index ?? 0;
    if (idx === 0 && leadRunLen === 2 && digitsOnly.length >= 10 && digitsOnly.startsWith(ts.slice(0, 2))) {
      const fromThird = digitsOnly.slice(2, 10);
      if (/^\d{8}$/.test(fromThird)) return fromThird;
    }
    return m0;
  }

  type Scored = { value: string; score: number; index: number };
  const scored: Scored[] = [];

  for (const m of matches) {
    const value = m[0];
    const index = m.index ?? 0;
    const winStart = Math.max(0, index - 32);
    const winEnd = Math.min(s.length, index + 8 + 16);
    const window = s.slice(winStart, winEnd);
    const before = s.slice(winStart, index).toUpperCase();

    let score = 0;
    if (/\bDNI\b|DOCUMENTO|NUM\.?\s*DOC|N[°º]?\s*DOC|NRO\.?\s*DOC|NO\.?\s*DOC/i.test(window)) score += 5;
    if (/I<PER|IDPER|<PER|\bPER\b|RENiec|ICAO/i.test(before + s.slice(index, index + 20))) score += 3;
    if (index < s.length * 0.4) score += 1;
    if (/\bFICHA|COD\.?\s*FIC|MESA\s*ELECT|UBIGEO/i.test(before)) score -= 4;
    if (/\bVOTO|SUFRAGIO|SELLO/i.test(before)) score -= 2;

    scored.push({ value, score, index });
  }

  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  const top = scored[0].score;
  const leaders = scored.filter(x => x.score === top);
  if (leaders.length === 1) return leaders[0].value;

  leaders.sort((a, b) => a.index - b.index);
  return leaders[0].value;
}

export function normalizeScanToDocument(
  documentType: string,
  raw: string,
  cfg: KioskDocumentConfig
): string {
  const dt = (documentType || 'DNI').toLowerCase();
  const rule = getDocumentRule(documentType, cfg);
  const max =
    typeof rule?.length === 'number'
      ? rule.length
      : typeof rule?.length_max === 'number'
        ? rule.length_max
        : dt === 'dni'
          ? 8
          : 32;

  if (dt === 'dni') {
    /** Siempre intentar prefijo (2) + DNI (8) al inicio antes del primer ``\\d{8}`` (falla con ``0173612253`` solo dígitos). */
    const fromLeadingPrefix = extractPeDniFromLeadingDigitRun(raw);
    if (fromLeadingPrefix && /^\d{8}$/.test(fromLeadingPrefix)) {
      return fromLeadingPrefix;
    }

    const eightGroups = raw.match(/\d{8}/g)?.length ?? 0;
    const hasNonDigitNoise = /[^\d\s]/.test(raw);
    const longDigitRun = raw.replace(/\D/g, '').length > 10;
    if (hasNonDigitNoise || longDigitRun || eightGroups > 1) {
      return extractPeruvianDniFromReniecMachineRead(raw);
    }
    const eight = raw.match(/\d{8}/);
    if (eight) return eight[0];
    const digits = raw.replace(/\D/g, '');
    if (digits.length >= 8) return digits.slice(-8);
    return digits.slice(0, 8);
  }

  return normalizeDocumentInput(documentType, raw, cfg).slice(0, max);
}

export function normalizeDocumentInput(
  documentType: string,
  value: string,
  cfg: KioskDocumentConfig
): string {
  const dt = (documentType || 'DNI').toLowerCase();
  const rule = getDocumentRule(documentType, cfg);

  if (dt === 'dni') {
    const max = typeof rule?.length === 'number' ? rule.length : 8;
    return value.replace(/\D/g, '').slice(0, max);
  }

  const max =
    typeof rule?.length_max === 'number'
      ? rule.length_max
      : typeof rule?.length === 'number'
        ? rule.length
        : 32;
  return value.trim().slice(0, max);
}

export function documentKeyboardMode(
  documentType: string,
  cfg: KioskDocumentConfig
): 'numeric' | 'alpha' {
  const dt = (documentType || 'DNI').toLowerCase();
  if (dt === 'dni') return 'numeric';
  const rule = getDocumentRule(documentType, cfg);
  const pat = rule?.pattern ?? '';
  if (typeof pat === 'string' && pat.includes('[0-9]{8}')) return 'numeric';
  return 'alpha';
}

export function documentKeyboardMaxLength(documentType: string, cfg: KioskDocumentConfig): number {
  const rule = getDocumentRule(documentType, cfg);
  if (typeof rule?.length === 'number') return rule.length;
  if (typeof rule?.length_max === 'number') return rule.length_max;
  return 32;
}

export function isPassengerComplete(p: Passenger, cfg: KioskDocumentConfig): boolean {
  const docType = p.documentType ?? 'DNI';
  if (!validateDocumentNumber(docType, p.dni, cfg)) return false;
  if (!p.nombre?.trim() || !p.apellido?.trim()) return false;
  return true;
}

/** Clave estable para comparar si dos pasajeros tienen el mismo documento (mismo tipo + mismo valor normalizado). */
export function passengerDocumentIdentityKey(
  passenger: Pick<Passenger, 'documentType' | 'dni'>
): string {
  const dt = (passenger.documentType ?? 'DNI').toUpperCase();
  const raw = passenger.dni.trim();
  if ((passenger.documentType ?? 'DNI').toLowerCase() === 'dni') {
    return `${dt}:${raw.replace(/\D/g, '')}`;
  }
  return `${dt}:${raw.toUpperCase()}`;
}

/** Asientos (`outboundSeatId`) cuyo documento válido está repetido en otro pasajero. */
export function documentDuplicateSeatIds(
  passengers: Passenger[],
  cfg: KioskDocumentConfig
): Set<string> {
  const groups = new Map<string, string[]>();
  for (const p of passengers) {
    const docType = p.documentType ?? 'DNI';
    const v = p.dni.trim();
    if (!v) continue;
    if (!validateDocumentNumber(docType, p.dni, cfg)) continue;
    const k = passengerDocumentIdentityKey(p);
    const arr = groups.get(k) ?? [];
    arr.push(p.outboundSeatId);
    groups.set(k, arr);
  }
  const dup = new Set<string>();
  for (const ids of groups.values()) {
    if (ids.length > 1) for (const id of ids) dup.add(id);
  }
  return dup;
}

/**
 * Si el valor ya es válido y coincide con otro pasajero (mismo tipo de documento), no debe aplicarse.
 */
export function wouldDuplicateDocument(
  passengerKey: string,
  cleanedDni: string,
  passengers: Passenger[],
  cfg: KioskDocumentConfig
): boolean {
  const me = passengers.find(p => p.outboundSeatId === passengerKey);
  if (!me) return false;
  const docType = me.documentType ?? 'DNI';
  if (!validateDocumentNumber(docType, cleanedDni, cfg)) return false;
  const candidateKey = passengerDocumentIdentityKey({ ...me, dni: cleanedDni });
  for (const p of passengers) {
    if (p.outboundSeatId === passengerKey) continue;
    const od = p.documentType ?? 'DNI';
    if (!validateDocumentNumber(od, p.dni, cfg)) continue;
    if (passengerDocumentIdentityKey(p) === candidateKey) return true;
  }
  return false;
}
